"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import type { AccountVoucher } from "@/types/gaspro";

const PAGE_SIZE = 50;

function formatDateTR(val?: string | null): string {
  if (!val) return "-";
  const trimmed = val.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return trimmed;
}

function formatCurrencyTR(val: number): string {
  return `${Math.round(val || 0).toLocaleString("tr-TR")} ₺`;
}

function isCashInflow(v: AccountVoucher): boolean {
  const t = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
  return t.includes("tahsilat") || t.includes("gelir");
}

function isCashOutflow(v: AccountVoucher): boolean {
  const t = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
  return t.includes("ödeme") || t.includes("odeme") || t.includes("gider") || t.includes("hakediş");
}

function getVoucherAccountKind(v: AccountVoucher): "Kasa" | "Banka" {
  const inflow = isCashInflow(v);
  const liquidCode = inflow ? v.borcluHesapKodu : v.alacakliHesapKodu;
  if (liquidCode === "102.01") return "Banka";
  if (liquidCode === "100.01") return "Kasa";
  const odeme = (v.odemeCinsi || "").trim().toLocaleLowerCase("tr-TR");
  if (odeme === "peşin" || odeme === "nakit" || !odeme) return "Kasa";
  return "Banka";
}

function resolveDirectionParam(yon: string | null): "Tümü" | "Giriş" | "Çıkış" {
  const norm = (yon || "").trim().toLocaleLowerCase("tr-TR");
  if (norm === "giris" || norm === "giriş") return "Giriş";
  if (norm === "cikis" || norm === "çıkış") return "Çıkış";
  return "Tümü";
}

function KasaContent() {
  const searchParams = useSearchParams();
  const araParam = searchParams.get("ara") || "";
  const yonParam = searchParams.get("yon");

  const { data, loading, registerHandlers, showToast } = useGasPro();
  const [directionFilter, setDirectionFilter] = useState<"Tümü" | "Giriş" | "Çıkış">(() =>
    resolveDirectionParam(yonParam)
  );
  const [accountFilter, setAccountFilter] = useState<"Tümü" | "Kasa" | "Banka">("Tümü");
  const [search, setSearch] = useState(araParam);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  const urlKey = `${araParam}|${yonParam ?? ""}`;
  const [prevUrlKey, setPrevUrlKey] = useState(urlKey);
  if (prevUrlKey !== urlKey) {
    setPrevUrlKey(urlKey);
    setSearch(araParam);
    setDirectionFilter(resolveDirectionParam(yonParam));
    setPage(1);
  }

  const accounts = useMemo(() => data?.accounts || [], [data?.accounts]);
  const vouchers = useMemo(() => data?.accountVouchers || [], [data?.accountVouchers]);
  const customers = useMemo(() => data?.customers || [], [data?.customers]);
  const companies = useMemo(() => data?.companies || [], [data?.companies]);

  // 4 Ana Kasa Kartı: Nakit Kasa, Banka (tek banka), Müşteri Alacakları, Cari Firma Borçları
  const summary = useMemo(() => {
    let nakitKasa = 0;
    let kasaGiris = 0;
    let kasaCikis = 0;
    let banka = 0;
    let bankaGiris = 0;
    let bankaCikis = 0;
    let musteriAlacak = 0;
    let cariFirmaBorc = 0;

    for (const a of accounts) {
      const deb = a.debit || 0;
      const cred = a.credit || 0;
      const net = deb - cred;
      if (a.type === "Kasa") {
        nakitKasa += net;
        kasaGiris += deb;
        kasaCikis += cred;
      } else if (a.type === "Banka") {
        banka += net;
        bankaGiris += deb;
        bankaCikis += cred;
      } else if (a.type === "Müşteri") {
        musteriAlacak += net;
      } else if (a.type === "Firma/Usta") {
        cariFirmaBorc += cred - deb;
      }
    }

    return {
      nakitKasa,
      kasaGiris,
      kasaCikis,
      banka,
      bankaGiris,
      bankaCikis,
      musteriAlacak,
      cariFirmaBorc,
    };
  }, [accounts]);

  // Sadece kasaya girişler ve çıkışlar (borçlandırma/alacaklandırma/ciro/çek girişi hariç)
  const cashMovements = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return vouchers
      .filter((v) => {
        const inflow = isCashInflow(v);
        const outflow = isCashOutflow(v);
        if (!inflow && !outflow) return false;
        if (directionFilter === "Giriş" && !inflow) return false;
        if (directionFilter === "Çıkış" && !outflow) return false;
        if (accountFilter !== "Tümü" && getVoucherAccountKind(v) !== accountFilter) return false;
        const d = (v.fisTarihi || "").slice(0, 10);
        if (startDate && d && d < startDate) return false;
        if (endDate && d && d > endDate) return false;
        if (!q) return true;
        return [v.fisNo, v.fisTuru, v.musteriAdi, v.firmaAdi, v.aciklama, v.odemeCinsi]
          .filter(Boolean)
          .some((f) => String(f).toLocaleLowerCase("tr-TR").includes(q));
      })
      .sort((a, b) => (b.fisTarihi || "").localeCompare(a.fisTarihi || "") || b.id - a.id);
  }, [vouchers, directionFilter, accountFilter, search, startDate, endDate]);

  const movementTotals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const v of cashMovements) {
      const amt = v.toplamTutar || v.tutar || 0;
      if (isCashInflow(v)) totalIn += amt;
      else if (isCashOutflow(v)) totalOut += amt;
    }
    return { totalIn, totalOut, net: totalIn - totalOut };
  }, [cashMovements]);

  const totalPages = Math.max(1, Math.ceil(cashMovements.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedMovements = useMemo(
    () => cashMovements.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [cashMovements, safePage]
  );

  const exportCashCsv = () => {
    exportRowsToCsv(
      "bogazici-dogalgaz-kasa-hareketleri",
      ["Tarih", "Fiş No", "Yön", "İşlem Türü", "Müşteri / Firma", "Ödeme Yöntemi", "Açıklama", "Tutar (₺)"],
      cashMovements.map((v) => [
        formatDateTR(v.fisTarihi),
        v.fisNo,
        isCashInflow(v) ? "Giriş" : "Çıkış",
        v.fisTuru,
        v.musteriAdi || v.firmaAdi || "-",
        v.odemeCinsi || "Peşin",
        v.aciklama || "",
        v.toplamTutar || v.tutar || 0,
      ])
    );
    showToast("Kasa hareketleri Excel (CSV) olarak indirildi.");
  };

  useEffect(() => {
    registerHandlers({ onExportCsv: exportCashCsv });
    return () => registerHandlers({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cashMovements.length]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">
        Kasa verileri yükleniyor...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 rounded-lg border border-slate-200 border-l-4 border-l-[#0f294a] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Kasa</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Nakit kasa, banka, müşteri alacakları, cari firma borçları ve kasaya giriş/çıkış hareketleri
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/hesaplar?yeni=tahsilat"
            className="inline-flex h-9 items-center rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
          >
            + Tahsilat Al
          </Link>
          <Link
            href="/hesaplar?yeni=odeme"
            className="inline-flex h-9 items-center rounded-md bg-rose-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-800"
          >
            - Ödeme / Gider
          </Link>
          <Link
            href="/hesaplar"
            className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Ön Muhasebe&apos;ye Git
          </Link>
        </div>
      </div>

      {/* 4 Core Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 border-t-4 border-t-emerald-600 bg-white p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Nakit Kasa
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrencyTR(summary.nakitKasa)}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="whitespace-nowrap">
              Giriş: <strong className="text-emerald-700">{formatCurrencyTR(summary.kasaGiris)}</strong>
            </span>
            <span className="whitespace-nowrap">
              Çıkış: <strong className="text-rose-700">{formatCurrencyTR(summary.kasaCikis)}</strong>
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 border-t-4 border-t-[#0f294a] bg-white p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Banka
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrencyTR(summary.banka)}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="whitespace-nowrap">
              Giriş: <strong className="text-emerald-700">{formatCurrencyTR(summary.bankaGiris)}</strong>
            </span>
            <span className="whitespace-nowrap">
              Çıkış: <strong className="text-rose-700">{formatCurrencyTR(summary.bankaCikis)}</strong>
            </span>
          </div>
        </div>

        <Link
          href="/raporlar?tur=musteri-acik"
          className="block rounded-lg border border-slate-200 border-t-4 border-t-amber-600 bg-white p-4 transition-colors hover:border-amber-400 hover:bg-slate-50/50"
        >
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Müşteri Alacakları
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrencyTR(summary.musteriAlacak)}
          </div>
          <p className="mt-2 text-xs font-medium text-amber-700">
            Müşteri açık hesapları gör →
          </p>
        </Link>

        <Link
          href="/raporlar?tur=firma-acik"
          className="block rounded-lg border border-slate-200 border-t-4 border-t-rose-600 bg-white p-4 transition-colors hover:border-rose-400 hover:bg-slate-50/50"
        >
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Cari Firma Borçları
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrencyTR(summary.cariFirmaBorc)}
          </div>
          <p className="mt-2 text-xs font-medium text-rose-700">
            Firma / usta açık hesapları gör →
          </p>
        </Link>
      </div>

      {/* Kasaya Girişler ve Çıkışlar Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 sm:px-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Kasaya Girişler ve Çıkışlar ({cashMovements.length})
            </h2>
            <p className="text-xs text-slate-500">
              Seçili aralıkta Giriş:{" "}
              <strong className="text-emerald-700">{formatCurrencyTR(movementTotals.totalIn)}</strong> •
              Çıkış:{" "}
              <strong className="text-rose-700">{formatCurrencyTR(movementTotals.totalOut)}</strong> •
              Net:{" "}
              <strong className={movementTotals.net >= 0 ? "text-emerald-700" : "text-rose-700"}>
                {formatCurrencyTR(movementTotals.net)}
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={exportCashCsv}
            className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Excel (CSV)
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50/50 px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-1.5">
            {(["Tümü", "Giriş", "Çıkış"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => {
                  setDirectionFilter(dir);
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  directionFilter === dir
                    ? dir === "Giriş"
                      ? "bg-emerald-600 text-white"
                      : dir === "Çıkış"
                        ? "bg-rose-600 text-white"
                        : "bg-slate-800 text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {dir === "Giriş" ? "Girişler (+)" : dir === "Çıkış" ? "Çıkışlar (-)" : "Tümü"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {(["Tümü", "Kasa", "Banka"] as const).map((acc) => (
              <button
                key={acc}
                type="button"
                onClick={() => {
                  setAccountFilter(acc);
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  accountFilter === acc
                    ? acc === "Kasa"
                      ? "bg-emerald-700 text-white"
                      : acc === "Banka"
                        ? "bg-[#0f294a] text-white"
                        : "bg-slate-700 text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {acc === "Kasa"
                  ? "Kasa (100.01)"
                  : acc === "Banka"
                    ? "Banka (102.01)"
                    : "Kasa + Banka"}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Müşteri, firma, fiş no veya açıklama ara..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Başlangıç tarihi"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
            />
            <span className="text-xs text-slate-400">—</span>
            <input
              type="date"
              aria-label="Bitiş tarihi"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100/80 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <th className="px-5 py-3">Tarih</th>
                <th className="px-4 py-3">Fiş No</th>
                <th className="px-4 py-3">Yön / Tür</th>
                <th className="px-4 py-3">Müşteri / Firma</th>
                <th className="px-4 py-3">Açıklama</th>
                <th className="px-5 py-3 text-right">Tutar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedMovements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Seçili kriterlere uygun kasa hareketi bulunamadı.
                  </td>
                </tr>
              ) : (
                pagedMovements.map((v) => {
                  const inflow = isCashInflow(v);
                  const amt = v.toplamTutar || v.tutar || 0;
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 text-slate-600">
                        <span className="whitespace-nowrap">{formatDateTR(v.fisTarihi)}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                        <span className="whitespace-nowrap">{v.fisNo}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex whitespace-nowrap items-center rounded px-2 py-0.5 text-xs font-semibold ${
                            inflow
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : "bg-rose-50 text-rose-800 border border-rose-200"
                          }`}
                        >
                          {inflow ? "+" : "-"} {v.fisTuru}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {(() => {
                          const mNorm = (v.musteriAdi || "").trim().toLocaleLowerCase("tr-TR");
                          const cust = mNorm
                            ? customers.find(
                                (c) => (c.fullName || "").trim().toLocaleLowerCase("tr-TR") === mNorm
                              )
                            : undefined;
                          if (cust) {
                            return (
                              <Link
                                href={`/musteriler?id=${cust.id}`}
                                className="hover:text-emerald-700 hover:underline"
                              >
                                {v.musteriAdi}
                              </Link>
                            );
                          }
                          const fNorm = (v.firmaAdi || "").trim().toLocaleLowerCase("tr-TR");
                          const comp = fNorm
                            ? companies.find(
                                (co) => (co.unvan || "").trim().toLocaleLowerCase("tr-TR") === fNorm
                              )
                            : undefined;
                          if (comp) {
                            return (
                              <Link
                                href={`/firmalar?id=${comp.id}`}
                                className="hover:text-violet-700 hover:underline"
                              >
                                {v.firmaAdi}
                              </Link>
                            );
                          }
                          return v.musteriAdi || v.firmaAdi || "-";
                        })()}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">
                        {v.satisNo && (
                          <Link
                            href={`/satislar?ara=${encodeURIComponent(v.satisNo)}`}
                            className="mr-1.5 font-mono font-semibold text-blue-600 hover:underline"
                          >
                            #{v.satisNo}
                          </Link>
                        )}
                        {(v.aciklama || "").replace(/\s*\[(?:CİRO:[^\]]*|TAHSİL EDİLDİ)\]/gi, "").trim() || (!v.satisNo ? "-" : "")}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-bold whitespace-nowrap ${
                          inflow ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {inflow ? "+" : "-"}
                        {formatCurrencyTR(amt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
            <span>
              Sayfa {safePage} / {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
              >
                Önceki
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
              >
                Sonraki
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function KasaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center text-sm text-slate-500">
          Kasa verileri yükleniyor...
        </div>
      }
    >
      <KasaContent />
    </Suspense>
  );
}
