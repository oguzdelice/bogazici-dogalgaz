"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  FileSpreadsheet,
  Landmark,
  Package,
  Plus,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";

const ACTIVE_SALES_LIMIT = 20;

function formatDateTr(val?: string): string {
  if (!val) return "-";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (!match) return val;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const { data, loading, registerHandlers, showToast } = useGasPro();

  useEffect(() => {
    registerHandlers({
      onExportCsv: () => {
        if (!data) return;
        exportRowsToCsv(
          "bogazici-dogalgaz-aktif-satislar",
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
        showToast("Aktif satışlar Excel (CSV) olarak indirildi.");
      },
    });
    return () => registerHandlers({});
  }, [data, registerHandlers, showToast]);

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-600">
        İş Paneli yükleniyor...
      </div>
    );
  }

  const activeSales = data.sales.filter((s) => !s.closed);
  const displayedActiveSales = activeSales.slice(0, ACTIVE_SALES_LIMIT);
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
  const recentVouchers = (data.accountVouchers || []).slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Welcome Header & Quick Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Hoş Geldiniz, Yönetici</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Aktif satış süreçlerinizi, SİDAŞ iş adımlarınızı, stok durumunuzu ve nakit akışınızı tek ekrandan yönetin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/musteriler?yeni=1"
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-sky-700 transition-colors"
          >
            <Plus className="h-4 w-4" /> Yeni Müşteri
          </Link>
          <Link
            href="/satislar?yeni=1"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-sm font-semibold text-sky-700 hover:bg-sky-100 transition-colors"
          >
            <Plus className="h-4 w-4" /> Yeni Satış
          </Link>
          <Link
            href="/hesaplar?tab=tahsilat"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Receipt className="h-4 w-4 text-emerald-600" /> Tahsilat Fişi
          </Link>
          <Link
            href="/stoklar?tab=fisler"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Package className="h-4 w-4 text-amber-600" /> Stok Fişi
          </Link>
        </div>
      </div>

      {/* 4 Modern KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Toplam Müşteri"
          value={String(data.customers.length)}
          sub="Kayıtlı müşteri kartı"
          href="/musteriler"
          icon={<Users className="h-6 w-6 text-sky-600" />}
          iconBg="bg-sky-50"
        />
        <KpiCard
          title="Aktif Satış / SİDAŞ"
          value={String(activeSales.length)}
          sub="Devam eden proje & iş adımı"
          href="/satislar"
          icon={<Briefcase className="h-6 w-6 text-indigo-600" />}
          iconBg="bg-indigo-50"
        />
        <KpiCard
          title="Stok Kartları"
          value={String(data.stocks.length)}
          sub={criticalStocks > 0 ? `${criticalStocks} ürün kritik seviyede` : "Tüm stoklar yeterli"}
          href="/stoklar"
          icon={<Package className="h-6 w-6 text-amber-600" />}
          iconBg="bg-amber-50"
        />
        <KpiCard
          title="Kasa + Banka Bakiyesi"
          value={`${cashBalance.toLocaleString("tr-TR")} ₺`}
          sub="Güncel likit bakiye"
          href="/hesaplar"
          icon={<Wallet className="h-6 w-6 text-emerald-600" />}
          iconBg="bg-emerald-50"
        />
      </div>

      {/* Main 2-Column Content Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 8 Cols: Active Sales Table */}
        <div className="xl:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Aktif Satış &amp; Proje Listesi ({activeSales.length})
              </h2>
              <p className="text-xs text-slate-600">
                Devam eden doğalgaz tesisat ve cihaz satışları
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  exportRowsToCsv(
                    "bogazici-dogalgaz-aktif-satislar",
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
                  showToast("Aktif satışlar Excel (CSV) olarak indirildi.");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Excel
              </button>
              <Link
                href="/satislar?kapali=0"
                className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
              >
                Tümünü Gör <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Satış No</th>
                  <th className="px-4 py-3">Müşteri</th>
                  <th className="px-4 py-3">Proje Kodu</th>
                  <th className="px-4 py-3">Aktif İş Adımı</th>
                  <th className="px-4 py-3 text-right">Tutar</th>
                  <th className="px-4 py-3 text-right">Kalan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedActiveSales.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-600">
                      Henüz aktif satış kaydı bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  displayedActiveSales.map((s) => {
                    const kalan = s.totalAmount - s.paidAmount;
                    const targetHref = `/satislar?ara=${encodeURIComponent(s.saleNo)}`;
                    return (
                      <tr
                        key={s.id}
                        tabIndex={0}
                        role="link"
                        aria-label={`${s.saleNo} — ${s.customerName} satış detayına git`}
                        onClick={() => router.push(targetHref)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            router.push(targetHref);
                          }
                        }}
                        className="cursor-pointer hover:bg-sky-50/50 focus:outline-none focus-visible:bg-sky-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                          <div>{s.saleNo}</div>
                          <div className="font-sans font-normal text-slate-600">
                            {formatDateTr(s.saleDate)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{s.customerName}</div>
                          <div className="text-xs text-slate-600">{s.neighborhood || "-"}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {s.igdasProjectCode || "-"}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 ring-1 ring-sky-200/70">
                            {s.stageName}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-800 whitespace-nowrap">
                          {s.totalAmount.toLocaleString("tr-TR")} ₺
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold whitespace-nowrap ${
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

          {activeSales.length > ACTIVE_SALES_LIMIT && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
              <span>
                İlk <strong>{ACTIVE_SALES_LIMIT}</strong> aktif satış gösteriliyor (toplam{" "}
                <strong>{activeSales.length}</strong> kayıt).
              </span>
              <Link
                href="/satislar?kapali=0"
                className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-800 hover:underline"
              >
                Tümünü Gör <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Right 4 Cols: Financial Summary & Recent Vouchers */}
        <div className="xl:col-span-4 space-y-6">
          {/* Finance Overview Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Finans &amp; Cari Özet</h2>
              <Landmark className="h-5 w-5 text-sky-600" />
            </div>
            <div className="space-y-2.5 text-sm">
              <FinanceRow label="Nakit Kasa" value={kasaTotal} color="text-emerald-700" />
              <FinanceRow label="Banka Hesapları" value={bankaTotal} color="text-sky-700" />
              <FinanceRow label="Müşteri Alacakları" value={musteriAlacak} color="text-indigo-700" />
              <FinanceRow label="Tedarikçi / Usta Borçları" value={tedarikciBorc} color="text-rose-700" />
            </div>
            <Link
              href="/hesaplar"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              Hesap Planı &amp; Mizan <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Recent Account Vouchers */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Son Muhasebe Fişleri</h2>
              <TrendingUp className="h-5 w-5 text-emerald-600" />
            </div>
            {recentVouchers.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-600">
                Henüz muhasebe fişi bulunmuyor.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentVouchers.map((v) => (
                  <div key={v.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-semibold text-slate-800">
                        {v.musteriAdi || v.firmaAdi || v.fisTuru}
                      </div>
                      <div className="text-xs text-slate-600">
                        {v.fisTuru} • {formatDateTr(v.fisTarihi)}
                      </div>
                    </div>
                    <div className="shrink-0 font-bold text-emerald-700">
                      {v.toplamTutar.toLocaleString("tr-TR")} ₺
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom 2-Column Grid: Orders & Campaigns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Sipariş İşlemleri */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-base font-bold text-slate-900">
              Sipariş İşlemleri ({data.orders.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Sipariş No</th>
                  <th className="px-4 py-2.5">Firma</th>
                  <th className="px-4 py-2.5">İş Tanımı</th>
                  <th className="px-4 py-2.5">Termin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.orders.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-600">
                      Kayıtlı sipariş bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  data.orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {o.orderNo}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-800">{o.company}</td>
                      <td className="px-4 py-2.5 text-slate-600">{o.jobDesc}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTr(o.dueDate)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Aktif Kampanyalar */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-base font-bold text-slate-900">
              Aktif Kampanyalar ({data.campaigns.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Kod</th>
                  <th className="px-4 py-2.5">Kampanya Adı</th>
                  <th className="px-4 py-2.5">Geçerlilik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.campaigns.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-sm text-slate-600">
                      Aktif kampanya bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  data.campaigns.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {c.saleCode}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-800">{c.name}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTr(c.validUntil)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  href,
  icon,
  iconBg,
}: {
  title: string;
  value: string;
  sub: string;
  href: string;
  icon: React.ReactNode;
  iconBg: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-sky-300 hover:shadow-md transition-all"
    >
      <div>
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          {title}
        </div>
        <div className="mt-1.5 text-2xl font-bold text-slate-900">{value}</div>
        <div className="mt-1 text-xs font-medium text-slate-600">{sub}</div>
      </div>
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${iconBg}`}>
        {icon}
      </div>
    </Link>
  );
}

function FinanceRow({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
      <span className="font-medium text-slate-700">{label}</span>
      <span className={`font-bold ${color}`}>{value.toLocaleString("tr-TR")} ₺</span>
    </div>
  );
}
