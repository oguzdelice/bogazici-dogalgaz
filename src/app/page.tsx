"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SALE_STAGES } from "@/lib/gaspro-menus";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import type { AccountVoucher, Sale } from "@/types/gaspro";

const RECENT_ACTIVE_SALES_LIMIT = 12;

function formatDateTr(val?: string): string {
  if (!val) return "-";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (!match) return val;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function getEffectiveStageCode(s: Sale): number | null {
  if (s.closed || s.iptal || s.stageName === "Tamamlandı") return null;
  return s.stageCode;
}

function classifyVoucherKind(fisTuru?: string): "income" | "debit" | "expense" {
  const lower = (fisTuru || "").toLocaleLowerCase("tr-TR");
  if (lower.includes("borçlandır") || lower.includes("borclandir") || lower.includes("ciro")) {
    return "debit";
  }
  if (
    lower.includes("tahsilat") ||
    lower.includes("gelir") ||
    lower.includes("çek girişi") ||
    lower.includes("senet girişi")
  ) {
    return "income";
  }
  return "expense";
}

export default function DashboardPage() {
  const router = useRouter();
  const { data, currentUser, loading, registerHandlers, showToast } = useGasPro();

  useEffect(() => {
    registerHandlers({
      onExportCsv: () => {
        if (!data) return;
        exportRowsToCsv(
          "bogazici-dogalgaz-aktif-isler",
          ["Satış No", "Tarih", "Müşteri", "Mahalle", "İş Adımı", "Proje Kodu", "Tutar", "Kalan"],
          data.sales
            .filter((s) => !s.closed)
            .map((s) => [
              s.saleNo,
              formatDateTr(s.saleDate),
              s.customerName,
              s.neighborhood,
              s.stageName,
              s.igdasProjectCode,
              s.totalAmount,
              s.totalAmount - s.paidAmount,
            ])
        );
        showToast("Aktif işler Excel (CSV) olarak indirildi.");
      },
    });
    return () => registerHandlers({});
  }, [data, registerHandlers, showToast]);

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm font-medium text-slate-500">
        Yönetim özeti yükleniyor...
      </div>
    );
  }

  const activeSales = data.sales
    .filter((s) => !s.closed && !s.iptal)
    .sort((a, b) => {
      const dateCmp = (b.saleDate || "").localeCompare(a.saleDate || "");
      return dateCmp !== 0 ? dateCmp : b.id - a.id;
    });
  const displayedActiveSales = activeSales.slice(0, RECENT_ACTIVE_SALES_LIMIT);

  const liveStageCounts: Record<number, number> = {};
  for (const s of activeSales) {
    const code = getEffectiveStageCode(s);
    if (code !== null) {
      liveStageCounts[code] = (liveStageCounts[code] || 0) + 1;
    }
  }

  const kasaTotal = data.accounts
    .filter((a) => a.type === "Kasa")
    .reduce((sum, a) => sum + (a.debit - a.credit), 0);
  const bankaTotal = data.accounts
    .filter((a) => a.type === "Banka")
    .reduce((sum, a) => sum + (a.debit - a.credit), 0);
  const musteriAlacak = data.accounts
    .filter((a) => a.type === "Müşteri")
    .reduce((sum, a) => sum + Math.max(0, a.debit - a.credit), 0);
  const tedarikciBorc = data.accounts
    .filter((a) => a.type === "Firma/Usta")
    .reduce((sum, a) => sum + Math.max(0, a.credit - a.debit), 0);
  const recentVouchers = [...(data.accountVouchers || [])]
    .sort((a, b) => (b.fisTarihi || "").localeCompare(a.fisTarihi || "") || b.id - a.id)
    .slice(0, 5);

  const resolveVoucherHref = (v: AccountVoucher): string => {
    const mNorm = (v.musteriAdi || "").trim().toLocaleLowerCase("tr-TR");
    if (mNorm) {
      const cust = data.customers.find(
        (c) => (c.fullName || "").trim().toLocaleLowerCase("tr-TR") === mNorm
      );
      if (cust) return `/musteriler?id=${cust.id}`;
    }
    const fNorm = (v.firmaAdi || "").trim().toLocaleLowerCase("tr-TR");
    if (fNorm) {
      const comp = data.companies.find(
        (co) => (co.unvan || "").trim().toLocaleLowerCase("tr-TR") === fNorm
      );
      if (comp) return `/firmalar?id=${comp.id}`;
    }
    return "/hesaplar";
  };

  const displayName = currentUser?.fullName || currentUser?.username || "Yönetici";

  return (
    <div className="space-y-6">
      {/* Welcome Banner + 3 Quick Action Buttons */}
      <div className="flex flex-col gap-5 rounded-md border border-slate-300 border-l-4 border-l-[#0f294a] bg-white p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0f294a] sm:text-2xl">
            Hoş Geldiniz, {displayName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Aktif doğalgaz işlerinizi, SİDAŞ aşamalarınızı, kasa bakiyenizi ve stok durumunuzu tek ekrandan takip edin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/satislar?yeni=1"
            className="inline-flex h-10 items-center whitespace-nowrap rounded-md bg-[#0f294a] px-4 text-sm font-semibold text-white hover:bg-[#1e3a5f] transition-colors"
          >
            Yeni İş Başlat
          </Link>
          <Link
            href="/hesaplar?yeni=tahsilat"
            className="inline-flex h-10 items-center whitespace-nowrap rounded-md bg-[#1e3a5f] px-4 text-sm font-semibold text-white hover:bg-[#0f294a] transition-colors"
          >
            Tahsilat Al
          </Link>
          <Link
            href="/musteriler?yeni=1"
            className="inline-flex h-10 items-center rounded-md border border-slate-300 bg-slate-50 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
          >
            Yeni Müşteri
          </Link>
        </div>
      </div>

      {/* 6 SİDAŞ / İş Aşaması Counter Cards */}
      <section aria-label="SİDAŞ iş aşamaları">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            SİDAŞ &amp; İş Aşamaları
          </h2>
          <Link
            href="/satislar?durum=aktif"
            className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-[#0f294a] hover:bg-slate-50 transition-colors"
          >
            Tüm işleri gör
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {SALE_STAGES.map((stage) => {
            const count = liveStageCounts[stage.stageKey] ?? 0;
            return (
              <Link
                key={stage.id}
                href={`/satislar?agac=${stage.stageKey}`}
                className="group flex flex-col justify-between rounded-md border border-slate-300 border-l-4 border-l-[#1e3a5f] bg-white p-4 hover:border-[#0f294a] hover:bg-slate-50 transition-colors"
              >
                <div>
                  <span
                    suppressHydrationWarning
                    className={`inline-flex min-w-[2.25rem] items-center justify-center rounded border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xl font-bold tracking-tight ${
                      count > 0 ? "text-[#0f294a]" : "text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                </div>
                <div className="mt-3 text-xs font-semibold leading-snug text-slate-700 group-hover:text-slate-900">
                  {stage.label}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Main 2-Column Content: Recent Active Jobs (12) + Cash & Cari Summary */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 8 Cols: Recent Active Jobs */}
        <div className="xl:col-span-8 rounded-md border border-slate-300 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Son Aktif İşler ({activeSales.length})
              </h2>
              <p className="text-xs text-slate-500">
                En güncel {RECENT_ACTIVE_SALES_LIMIT} aktif satış ve tesisat kaydı
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  exportRowsToCsv(
                    "bogazici-dogalgaz-aktif-isler",
                    ["Satış No", "Tarih", "Müşteri", "Proje Kodu", "İş Adımı", "Tutar", "Kalan"],
                    activeSales.map((s) => [
                      s.saleNo,
                      formatDateTr(s.saleDate),
                      s.customerName,
                      s.igdasProjectCode,
                      s.stageName,
                      s.totalAmount,
                      s.totalAmount - s.paidAmount,
                    ])
                  );
                  showToast("Aktif işler Excel (CSV) olarak indirildi.");
                }}
                className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Excel
              </button>
              <Link
                href="/satislar?durum=aktif"
                className="inline-flex items-center rounded-md bg-[#0f294a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e3a5f] transition-colors"
              >
                Tümünü Gör
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 border-b border-slate-300 text-xs font-bold uppercase tracking-wide text-slate-700">
                <tr>
                  <th className="px-5 py-3">İş No / Tarih</th>
                  <th className="px-4 py-3">Müşteri</th>
                  <th className="px-4 py-3">Aşama</th>
                  <th className="px-4 py-3 text-right">Tutar</th>
                  <th className="px-5 py-3 text-right">Kalan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {displayedActiveSales.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-sm text-slate-500">
                      Henüz aktif iş kaydı bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  displayedActiveSales.map((s) => {
                    const kalan = Math.max(0, s.totalAmount - s.paidAmount);
                    const targetHref = `/satislar?id=${s.id}&ara=${encodeURIComponent(s.saleNo)}`;
                    return (
                      <tr
                        key={s.id}
                        tabIndex={0}
                        role="link"
                        aria-label={`${s.saleNo} — ${s.customerName} iş detayına git`}
                        onClick={() => router.push(targetHref)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            router.push(targetHref);
                          }
                        }}
                        className="cursor-pointer hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0f294a] transition-colors"
                      >
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-slate-800">
                            {s.saleNo}
                          </div>
                          <div className="text-xs text-slate-500">{formatDateTr(s.saleDate)}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">{s.customerName}</div>
                          <div className="text-xs text-slate-500">
                            {s.neighborhood || s.igdasProjectCode || "-"}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-block rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-800">
                            {s.stageName}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-800 whitespace-nowrap">
                          {s.totalAmount.toLocaleString("tr-TR")} ₺
                        </td>
                        <td
                          className={`px-5 py-3.5 text-right font-bold whitespace-nowrap ${
                            kalan > 0 ? "text-rose-700" : "text-emerald-700"
                          }`}
                        >
                          {kalan.toLocaleString("tr-TR")} ₺
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {activeSales.length > RECENT_ACTIVE_SALES_LIMIT && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 bg-slate-50 px-5 py-3 text-xs text-slate-600">
              <span>
                En güncel <strong>{RECENT_ACTIVE_SALES_LIMIT}</strong> aktif iş gösteriliyor (toplam{" "}
                <strong>{activeSales.length}</strong> kayıt).
              </span>
              <Link
                href="/satislar?durum=aktif"
                className="font-semibold text-[#0f294a] hover:underline"
              >
                Tümünü Gör
              </Link>
            </div>
          )}
        </div>

        {/* Right 4 Cols: Kasa & Cari Summary + Recent Vouchers */}
        <div className="xl:col-span-4 space-y-6">
          <div className="rounded-md border border-slate-300 border-t-4 border-t-[#0f294a] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Kasa &amp; Cari Özeti</h2>
            </div>
            <div className="space-y-2 text-sm">
              <FinanceRow
                label="Nakit Kasa"
                value={kasaTotal}
                href="/kasa"
                color="text-emerald-700"
              />
              <FinanceRow
                label="Banka Hesapları"
                value={bankaTotal}
                href="/kasa"
                color="text-[#0f294a]"
              />
              <FinanceRow
                label="Müşteri Alacakları"
                value={musteriAlacak}
                href="/raporlar?tur=musteri-acik"
                color="text-[#1e3a5f]"
              />
              <FinanceRow
                label="Tedarikçi / Usta Borçları"
                value={tedarikciBorc}
                href="/raporlar?tur=firma-acik"
                color="text-rose-700"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/kasa"
                className="flex items-center justify-center rounded-md border border-slate-300 bg-slate-50 py-2 text-xs font-semibold text-[#0f294a] hover:bg-slate-100 transition-colors"
              >
                Kasa &amp; Banka
              </Link>
              <Link
                href="/hesaplar"
                className="flex items-center justify-center rounded-md border border-slate-300 bg-slate-50 py-2 text-xs font-semibold text-[#0f294a] hover:bg-slate-100 transition-colors"
              >
                Ön Muhasebe
              </Link>
            </div>
          </div>

          <div className="rounded-md border border-slate-300 border-t-4 border-t-[#1e3a5f] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">Son Finans Hareketleri</h2>
              <Link
                href="/hesaplar"
                className="text-xs font-semibold text-[#0f294a] hover:underline"
              >
                Tümünü Gör
              </Link>
            </div>
            {recentVouchers.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-500">
                Henüz finans hareketi bulunmuyor.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {recentVouchers.map((v) => {
                  const kind = classifyVoucherKind(v.fisTuru);
                  const amt = v.toplamTutar || v.tutar || 0;
                  const amtColor =
                    kind === "income"
                      ? "text-emerald-700"
                      : kind === "debit"
                        ? "text-amber-700"
                        : "text-rose-700";
                  const prefix = kind === "income" ? "+" : kind === "expense" ? "-" : "";
                  return (
                    <Link
                      key={v.id}
                      href={resolveVoucherHref(v)}
                      className="-mx-2 flex items-center justify-between rounded-md px-2 py-2.5 text-sm transition-colors hover:bg-slate-50"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="truncate font-semibold text-slate-800">
                          {v.musteriAdi || v.firmaAdi || v.fisTuru}
                        </div>
                        <div className="text-xs text-slate-500">
                          {v.fisTuru} • {formatDateTr(v.fisTarihi)}
                        </div>
                      </div>
                      <div className={`shrink-0 font-bold whitespace-nowrap ${amtColor}`}>
                        {prefix}
                        {amt.toLocaleString("tr-TR")} ₺
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function FinanceRow({
  label,
  value,
  href,
  color,
}: {
  label: string;
  value: number;
  href: string;
  color: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-md border border-slate-300 bg-slate-50 px-3.5 py-2.5 transition-colors hover:bg-slate-100"
    >
      <span className="font-medium text-slate-700">{label}</span>
      <span className={`font-bold whitespace-nowrap ${color}`}>
        {value.toLocaleString("tr-TR")} ₺
      </span>
    </Link>
  );
}
