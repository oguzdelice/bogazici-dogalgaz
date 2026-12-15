"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Flame,
  Landmark,
  Plus,
  Receipt,
  TrendingUp,
  UserPlus,
  Wallet,
} from "lucide-react";
import { SALE_STAGES } from "@/lib/gaspro-menus";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import type { AccountVoucher, Sale } from "@/types/gaspro";

const RECENT_ACTIVE_SALES_LIMIT = 12;

const STAGE_ACCENTS = [
  {
    card: "border-l-indigo-500 hover:border-indigo-300 hover:bg-indigo-50/40",
    badge: "bg-indigo-100 text-indigo-700 ring-1 ring-indigo-200/80",
    dot: "bg-indigo-500",
    arrow: "group-hover:text-indigo-600",
  },
  {
    card: "border-l-sky-500 hover:border-sky-300 hover:bg-sky-50/40",
    badge: "bg-sky-100 text-sky-700 ring-1 ring-sky-200/80",
    dot: "bg-sky-500",
    arrow: "group-hover:text-sky-600",
  },
  {
    card: "border-l-violet-500 hover:border-violet-300 hover:bg-violet-50/40",
    badge: "bg-violet-100 text-violet-700 ring-1 ring-violet-200/80",
    dot: "bg-violet-500",
    arrow: "group-hover:text-violet-600",
  },
  {
    card: "border-l-emerald-500 hover:border-emerald-300 hover:bg-emerald-50/40",
    badge: "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200/80",
    dot: "bg-emerald-500",
    arrow: "group-hover:text-emerald-600",
  },
  {
    card: "border-l-amber-500 hover:border-amber-300 hover:bg-amber-50/40",
    badge: "bg-amber-100 text-amber-800 ring-1 ring-amber-200/80",
    dot: "bg-amber-500",
    arrow: "group-hover:text-amber-600",
  },
  {
    card: "border-l-teal-500 hover:border-teal-300 hover:bg-teal-50/40",
    badge: "bg-teal-100 text-teal-700 ring-1 ring-teal-200/80",
    dot: "bg-teal-500",
    arrow: "group-hover:text-teal-600",
  },
] as const;

function formatDateTr(val?: string): string {
  if (!val) return "-";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (!match) return val;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function getEffectiveStageCode(s: Sale): number | null {
  if (s.stageName === "Tamamlandı") return null;
  const stList = s.steps || [];
  if (stList.length > 0) {
    const firstIncomplete = stList.find((row) => !row.tamamlandi);
    return firstIncomplete ? firstIncomplete.id : null;
  }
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
  const cashBalance = kasaTotal + bankaTotal;
  const criticalStocks = data.stocks.filter((s) => s.quantity <= s.criticalQty).length;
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
      <div className="flex flex-col gap-5 rounded-2xl bg-gradient-to-r from-[#16325c] via-[#1d4ed8] to-[#0284c7] p-5 sm:p-6 text-white shadow-md lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Hoş Geldiniz, {displayName}
          </h1>
          <p className="mt-1 text-sm text-sky-100/90">
            Aktif doğalgaz işlerinizi, SİDAŞ aşamalarınızı, kasa bakiyenizi ve stok durumunuzu tek ekrandan takip edin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/satislar?yeni=1"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-[#16325c] shadow-sm hover:bg-sky-50 transition-colors"
          >
            <Plus className="h-4 w-4 text-blue-600" />
            <span>Yeni İş Başlat</span>
          </Link>
          <Link
            href="/hesaplar?yeni=tahsilat"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-white shadow-sm ring-1 ring-emerald-300/40 hover:bg-emerald-400 transition-colors"
          >
            <Receipt className="h-4 w-4" />
            <span>Tahsilat Al</span>
          </Link>
          <Link
            href="/musteriler?yeni=1"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-amber-300/50 bg-white/15 px-5 text-sm font-semibold text-white backdrop-blur-xs shadow-sm hover:bg-white/25 transition-colors"
          >
            <UserPlus className="h-4 w-4 text-amber-300" />
            <span>Yeni Müşteri</span>
          </Link>
        </div>
      </div>

      {/* 4 Large KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Aktif İşler"
          value={String(activeSales.length)}
          sub="Devam eden proje ve satış"
          href="/satislar?durum=aktif"
          icon={<Briefcase className="h-6 w-6 text-white" />}
          accent="blue"
        />
        <KpiCard
          title="Kasa & Banka"
          value={`${cashBalance.toLocaleString("tr-TR")} ₺`}
          sub="Güncel nakit ve banka toplamı"
          href="/kasa"
          icon={<Wallet className="h-6 w-6 text-white" />}
          accent="emerald"
        />
        <KpiCard
          title="Müşteri Alacakları"
          value={`${musteriAlacak.toLocaleString("tr-TR")} ₺`}
          sub="Açık müşteri bakiyeleri"
          href="/raporlar?tur=musteri-acik"
          icon={<CreditCard className="h-6 w-6 text-white" />}
          accent="amber"
        />
        <KpiCard
          title="Kritik Stok"
          value={`${criticalStocks} ürün`}
          sub={
            criticalStocks > 0
              ? `${data.stocks.length} stok kartı içinde kritik`
              : `${data.stocks.length} stok kartı yeterli`
          }
          href="/stoklar"
          icon={
            criticalStocks > 0 ? (
              <AlertTriangle className="h-6 w-6 text-white" />
            ) : (
              <CheckCircle2 className="h-6 w-6 text-white" />
            )
          }
          accent="rose"
        />
      </div>

      {/* 6 SİDAŞ / İş Aşaması Counter Cards */}
      <section aria-label="SİDAŞ iş aşamaları">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-600 text-white shadow-2xs">
              <Flame className="h-3.5 w-3.5" />
            </span>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
              SİDAŞ &amp; İş Aşamaları
            </h2>
          </div>
          <Link
            href="/satislar?durum=aktif"
            className="inline-flex items-center gap-1 rounded-lg bg-white/80 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200/80 hover:bg-blue-50 transition-colors"
          >
            Tüm işleri gör <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {SALE_STAGES.map((stage, idx) => {
            const count = liveStageCounts[stage.stageKey] ?? 0;
            const accent = STAGE_ACCENTS[idx % STAGE_ACCENTS.length];
            return (
              <Link
                key={stage.id}
                href={`/satislar?agac=${stage.stageKey}`}
                className={`group flex flex-col justify-between rounded-2xl border border-slate-200/80 border-l-4 bg-white p-4 shadow-xs hover:shadow-md transition-all ${accent.card}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    suppressHydrationWarning
                    className={`inline-flex min-w-[2.25rem] items-center justify-center rounded-xl px-2.5 py-1 text-xl font-bold tracking-tight ${
                      count > 0 ? accent.badge : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                  <ArrowRight
                    className={`h-4 w-4 text-slate-300 group-hover:translate-x-0.5 transition-all ${accent.arrow}`}
                  />
                </div>
                <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold leading-snug text-slate-700 group-hover:text-slate-900">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${accent.dot}`} />
                  <span>{stage.label}</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Main 2-Column Content: Recent Active Jobs (12) + Cash & Cari Summary */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 8 Cols: Recent Active Jobs */}
        <div className="xl:col-span-8 rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                Excel
              </button>
              <Link
                href="/satislar?durum=aktif"
                className="inline-flex items-center gap-1 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
              >
                Tümünü Gör <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-blue-50/60 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-5 py-3">İş No / Tarih</th>
                  <th className="px-4 py-3">Müşteri</th>
                  <th className="px-4 py-3">Aşama</th>
                  <th className="px-4 py-3 text-right">Tutar</th>
                  <th className="px-5 py-3 text-right">Kalan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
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
                        className="cursor-pointer hover:bg-blue-50/40 focus:outline-none focus-visible:bg-blue-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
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
                          <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 ring-1 ring-blue-200/70">
                            {s.stageName}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-800 whitespace-nowrap">
                          {s.totalAmount.toLocaleString("tr-TR")} ₺
                        </td>
                        <td
                          className={`px-5 py-3.5 text-right font-bold whitespace-nowrap ${
                            kalan > 0 ? "text-rose-600" : "text-emerald-600"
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-xs text-slate-600">
              <span>
                En güncel <strong>{RECENT_ACTIVE_SALES_LIMIT}</strong> aktif iş gösteriliyor (toplam{" "}
                <strong>{activeSales.length}</strong> kayıt).
              </span>
              <Link
                href="/satislar?durum=aktif"
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
              >
                Tümünü Gör <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Right 4 Cols: Kasa & Cari Summary + Recent Vouchers */}
        <div className="xl:col-span-4 space-y-6">
          <div className="rounded-2xl border border-slate-200/80 border-t-4 border-t-teal-500 bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Kasa &amp; Cari Özeti</h2>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-blue-600 text-white shadow-xs">
                <Landmark className="h-5 w-5" />
              </span>
            </div>
            <div className="space-y-2.5 text-sm">
              <FinanceRow
                label="Nakit Kasa"
                value={kasaTotal}
                href="/kasa"
                color="text-emerald-700"
                rowBg="bg-emerald-50/80 border-emerald-200/70 hover:border-emerald-300 hover:bg-emerald-100/60"
              />
              <FinanceRow
                label="Banka Hesapları"
                value={bankaTotal}
                href="/kasa"
                color="text-sky-700"
                rowBg="bg-sky-50/80 border-sky-200/70 hover:border-sky-300 hover:bg-sky-100/60"
              />
              <FinanceRow
                label="Müşteri Alacakları"
                value={musteriAlacak}
                href="/raporlar?tur=musteri-acik"
                color="text-indigo-700"
                rowBg="bg-indigo-50/80 border-indigo-200/70 hover:border-indigo-300 hover:bg-indigo-100/60"
              />
              <FinanceRow
                label="Tedarikçi / Usta Borçları"
                value={tedarikciBorc}
                href="/raporlar?tur=firma-acik"
                color="text-rose-700"
                rowBg="bg-rose-50/80 border-rose-200/70 hover:border-rose-300 hover:bg-rose-100/60"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/kasa"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/80 transition-colors"
              >
                Kasa &amp; Banka <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/hesaplar"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/70 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100/80 transition-colors"
              >
                Ön Muhasebe <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 border-t-4 border-t-emerald-500 bg-white p-5 sm:p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">Son Finans Hareketleri</h2>
              <div className="flex items-center gap-2">
                <Link
                  href="/hesaplar"
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Tümünü Gör →
                </Link>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
                  <TrendingUp className="h-4 w-4" />
                </span>
              </div>
            </div>
            {recentVouchers.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-500">
                Henüz finans hareketi bulunmuyor.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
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
                      className="-mx-2 flex items-center justify-between rounded-xl px-2 py-2.5 text-sm transition-colors hover:bg-slate-50"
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

const KPI_ACCENTS = {
  blue: {
    card: "border-t-blue-500 border-slate-200/80 bg-gradient-to-br from-white via-white to-blue-50/70 hover:border-blue-300",
    iconBox: "bg-gradient-to-br from-blue-500 to-blue-700 shadow-sm shadow-blue-200",
    title: "text-blue-700",
  },
  emerald: {
    card: "border-t-emerald-500 border-slate-200/80 bg-gradient-to-br from-white via-white to-emerald-50/70 hover:border-emerald-300",
    iconBox: "bg-gradient-to-br from-emerald-500 to-teal-600 shadow-sm shadow-emerald-200",
    title: "text-emerald-700",
  },
  amber: {
    card: "border-t-amber-500 border-slate-200/80 bg-gradient-to-br from-white via-white to-amber-50/70 hover:border-amber-300",
    iconBox: "bg-gradient-to-br from-amber-500 to-orange-500 shadow-sm shadow-amber-200",
    title: "text-amber-700",
  },
  rose: {
    card: "border-t-rose-500 border-slate-200/80 bg-gradient-to-br from-white via-white to-rose-50/70 hover:border-rose-300",
    iconBox: "bg-gradient-to-br from-rose-500 to-red-600 shadow-sm shadow-rose-200",
    title: "text-rose-700",
  },
} as const;

function KpiCard({
  title,
  value,
  sub,
  href,
  icon,
  accent,
}: {
  title: string;
  value: string;
  sub: string;
  href: string;
  icon: React.ReactNode;
  accent: keyof typeof KPI_ACCENTS;
}) {
  const styles = KPI_ACCENTS[accent];
  return (
    <Link
      href={href}
      className={`flex items-center justify-between rounded-2xl border border-t-4 p-5 shadow-xs hover:shadow-md transition-all ${styles.card}`}
    >
      <div className="min-w-0 pr-3">
        <div className={`text-xs font-bold uppercase tracking-wide ${styles.title}`}>
          {title}
        </div>
        <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 truncate">
          {value}
        </div>
        <div className="mt-1 text-xs font-medium text-slate-500 truncate">{sub}</div>
      </div>
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${styles.iconBox}`}>
        {icon}
      </div>
    </Link>
  );
}

function FinanceRow({
  label,
  value,
  href,
  color,
  rowBg,
}: {
  label: string;
  value: number;
  href: string;
  color: string;
  rowBg: string;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition-colors ${rowBg}`}
    >
      <span className="font-medium text-slate-700">{label}</span>
      <span className={`font-bold whitespace-nowrap ${color}`}>
        {value.toLocaleString("tr-TR")} ₺
      </span>
    </Link>
  );
}
