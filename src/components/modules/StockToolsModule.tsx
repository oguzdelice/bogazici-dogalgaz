"use client";

import React, { useMemo, useState } from "react";
import { Link2, Lock, PackageCheck, Percent, RefreshCw, Save, Search, Trash2 } from "lucide-react";
import { useGasPro } from "@/components/GasProContext";

function formatDateTR(val?: string | null): string {
  if (!val) return "-";
  const trimmed = val.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return trimmed;
}

export function StockToolsModule({ slug, title }: { slug: string; title: string }) {
  const { data, refresh, showToast, confirmDelete } = useGasPro();
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  // Sipariş form
  const [warehouse, setWarehouse] = useState("Merkez Depo");
  const [company, setCompany] = useState("");
  const [jobDesc, setJobDesc] = useState("");
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Seri No search
  const [serialQuery, setSerialQuery] = useState("");

  // Toplu fiyat
  const [percentChange, setPercentChange] = useState("10");
  const [groupFilter, setGroupFilter] = useState("all");

  // Kayıt kilitleme local edits
  const [lockEdits, setLockEdits] = useState<{ muhasebeLockDate?: string; stokLockDate?: string }>({});

  // Bağlantı hesapları local edits: stockGroup -> accountCode
  const [accountLinkEdits, setAccountLinkEdits] = useState<Record<string, string>>({});

  // Stok sayım local edits: stockId -> countedQty
  const [countEdits, setCountEdits] = useState<Record<number, number>>({});

  const stocks = useMemo(() => data?.stocks || [], [data?.stocks]);
  const orders = data?.orders || [];
  const sales = data?.sales || [];
  const accounts = useMemo(() => data?.accounts || [], [data?.accounts]);
  const stockVouchers = useMemo(() => data?.stockVouchers || [], [data?.stockVouchers]);
  const catalogs = useMemo(() => data?.catalogs || [], [data?.catalogs]);

  // Hydrate lock dates from catalogs
  const savedLockCatalog = useMemo(
    () => catalogs.find((c) => c.catalogKey === "kayit_kilitleme" && c.name === "lock_dates"),
    [catalogs]
  );
  const parsedLocks = useMemo(() => {
    if (!savedLockCatalog) return { muhasebeLockDate: "2026-12-01", stokLockDate: "2026-12-01" };
    try {
      const parsed = JSON.parse(savedLockCatalog.description) as {
        muhasebeLockDate?: string;
        stokLockDate?: string;
      };
      return {
        muhasebeLockDate: parsed.muhasebeLockDate || "2026-12-01",
        stokLockDate: parsed.stokLockDate || "2026-12-01",
      };
    } catch {
      return { muhasebeLockDate: "2026-12-01", stokLockDate: "2026-12-01" };
    }
  }, [savedLockCatalog]);

  const muhasebeLockDate = lockEdits.muhasebeLockDate ?? parsedLocks.muhasebeLockDate;
  const stokLockDate = lockEdits.stokLockDate ?? parsedLocks.stokLockDate;

  // Hydrate account links from catalogs
  const savedAccountLinks = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of catalogs) {
      if (c.catalogKey === "baglanti_hesaplari") {
        map[c.name] = c.description;
      }
    }
    return map;
  }, [catalogs]);

  // Hydrate latest stock averages run log
  const avgLogCatalog = useMemo(
    () => catalogs.find((c) => c.catalogKey === "stok_ortalamalari_log" && c.name === "last_run"),
    [catalogs]
  );

  // Hydrate stock count snapshot
  const countCatalog = useMemo(
    () => catalogs.find((c) => c.catalogKey === "stok_sayim_listesi" && c.name === "last_count"),
    [catalogs]
  );
  const savedCountData = useMemo(() => {
    if (!countCatalog) return { date: "", counts: {} as Record<string, number> };
    try {
      const parsed = JSON.parse(countCatalog.description) as {
        date?: string;
        counts?: Record<string, number>;
      };
      return { date: parsed.date || "", counts: parsed.counts || {} };
    } catch {
      return { date: "", counts: {} as Record<string, number> };
    }
  }, [countCatalog]);

  const saveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/gaspro/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warehouse,
          orderNo: `SIP-2026-${String(orders.length + 45).padStart(3, "0")}`,
          orderDate: todayIso,
          company,
          procedure: "Stok Siparişi",
          jobDesc,
          dept: "Satın Alma",
          owner: "Yönetici",
          startDate: todayIso,
          dueDate,
          duration: "7 Gün",
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Sipariş kaydedilemedi.");
      }
      setCompany("");
      setJobDesc("");
      await refresh();
      showToast("Yeni sipariş kaydedildi.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Sipariş kaydedilirken hata oluştu.");
    } finally {
      setBusy(false);
    }
  };

  const deleteOrder = (id: number) => {
    confirmDelete("Bu sipariş kaydını silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/orders?id=${id}`, { method: "DELETE" });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Sipariş silinemedi.");
        }
        await refresh();
        showToast("Sipariş silindi.");
      } catch (error) {
        showToast(error instanceof Error ? error.message : "Sipariş silinirken hata oluştu.");
      }
    });
  };

  // 1. SİPARİŞ FORMU & LİSTESİ
  if (slug === "siparis-formu" || slug === "siparis-fis-listesi") {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h1 className="text-lg font-bold text-slate-900">{title}</h1>
          <form onSubmit={saveOrder} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Depo</label>
              <input value={warehouse} onChange={(e) => setWarehouse(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Tedarikçi Firma *</label>
              <input required value={company} onChange={(e) => setCompany(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Termin Tarihi</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Sipariş Açıklaması *</label>
              <input required value={jobDesc} onChange={(e) => setJobDesc(e.target.value)} placeholder="Örn: 10 Adet Kombi" className="h-9 w-full rounded-lg border border-slate-200 px-3" />
            </div>
            <div className="sm:col-span-4 flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" /> {busy ? "Kaydediliyor..." : "Siparişi Kaydet"}
              </button>
            </div>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Sipariş No</th>
                <th className="px-4 py-3 whitespace-nowrap">Tarih</th>
                <th className="px-4 py-3 whitespace-nowrap">Depo</th>
                <th className="px-4 py-3 whitespace-nowrap">Firma</th>
                <th className="px-4 py-3 whitespace-nowrap">İş Tanımı</th>
                <th className="px-4 py-3 whitespace-nowrap">Termin</th>
                <th className="px-4 py-3 whitespace-nowrap">Sil</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    Kayıtlı sipariş yok. Yukarıdan yeni sipariş ekleyebilirsiniz.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-sky-50/50">
                    <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{o.orderNo}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTR(o.orderDate)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{o.warehouse}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">{o.company}</td>
                    <td className="px-4 py-2.5">{o.jobDesc}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTR(o.dueDate)}</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        aria-label={`${o.orderNo} siparişini sil`}
                        onClick={() => deleteOrder(o.id)}
                        className="text-rose-600 hover:bg-rose-50 p-1 rounded"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 2. SERİ NO SORGULAMA & FİRMA SERİ NO
  if (slug === "seri-no-sorgulama" || slug === "firma-seri-no") {
    const q = serialQuery.trim().toLowerCase();
    const matchedSales = sales.filter(
      (s) =>
        !q ||
        (s.deviceSerialNo || "").toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.saleNo.toLowerCase().includes(q) ||
        (s.ustasi || "").toLowerCase().includes(q)
    );
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h1 className="text-lg font-bold text-slate-900">{title}</h1>
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              aria-label="Seri no arama"
              value={serialQuery}
              onChange={(e) => setSerialQuery(e.target.value)}
              placeholder="Cihaz seri no, satış no veya müşteri adı girin..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Satış No</th>
                <th className="px-4 py-3 whitespace-nowrap">Tarih</th>
                <th className="px-4 py-3 whitespace-nowrap">Müşteri</th>
                <th className="px-4 py-3 whitespace-nowrap">Cihaz Seri No</th>
                <th className="px-4 py-3 whitespace-nowrap">Usta / Firma</th>
                <th className="px-4 py-3 whitespace-nowrap">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matchedSales.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    Arama kriterine uygun seri numarası kaydı bulunamadı.
                  </td>
                </tr>
              ) : (
                matchedSales.slice(0, 60).map((s) => (
                  <tr key={s.id} className="hover:bg-sky-50/50">
                    <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{s.saleNo}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTR(s.saleDate)}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">{s.customerName}</td>
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap">{s.deviceSerialNo || "-"}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{s.ustasi || "-"}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{s.stageName}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 3. TOPLU FİYAT GİRİŞİ
  if (slug === "toplu-fiyat-girisi") {
    const groups = Array.from(new Set(stocks.map((s) => s.group1))).filter(Boolean);
    const list = groupFilter === "all" ? stocks : stocks.filter((s) => s.group1 === groupFilter);

    const applyBulkPercent = async () => {
      const pct = Number(percentChange);
      if (!Number.isFinite(pct) || pct === 0) {
        showToast("Lütfen sıfırdan farklı geçerli bir yüzde oranı girin.");
        return;
      }
      if (list.length === 0) {
        showToast("Güncellenecek stok kartı bulunamadı.");
        return;
      }
      setBusy(true);
      try {
        const factor = 1 + pct / 100;
        const bulkUpdates = list.map((item) => ({
          id: item.id,
          unitPrice: Math.max(0, Math.round(item.unitPrice * factor)),
        }));

        const res = await fetch("/api/gaspro/stocks", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bulkUpdates }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Toplu fiyat güncellemesi başarısız oldu.");
        }
        const json = (await res.json().catch(() => ({}))) as { count?: number };
        const updatedCount = json.count ?? bulkUpdates.length;
        await refresh();
        showToast(`${updatedCount} stok kartının fiyatı %${pct} oranında güncellendi.`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "Toplu fiyat güncellemesi sırasında hata oluştu."
        );
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-slate-900">Toplu Fiyat Girişi</h1>
              <p className="text-xs text-slate-500">
                Stok grubuna göre yüzdesel toplu fiyat artışı veya indirimi uygulayın ({list.length} stok eşleşti)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Stok grubu filtresi"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 px-3 text-sm"
              >
                <option value="all">Tüm Gruplar ({stocks.length})</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1">
                <Percent className="h-4 w-4 text-slate-400" />
                <input
                  type="number"
                  aria-label="Yüzde değişim oranı"
                  value={percentChange}
                  onChange={(e) => setPercentChange(e.target.value)}
                  className="h-9 w-20 rounded-xl border border-slate-200 px-2.5 text-sm font-bold"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={applyBulkPercent}
                className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                {busy ? "Uygulanıyor..." : `Oranı Uygula (${list.length})`}
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Stok Kodu</th>
                <th className="px-4 py-3 whitespace-nowrap">Stok Adı</th>
                <th className="px-4 py-3 whitespace-nowrap">Grup</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Mevcut Liste Fiyatı (₺)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                    Seçili grupta stok kartı bulunamadı.
                  </td>
                </tr>
              ) : (
                list.slice(0, 100).map((s) => (
                  <tr key={s.id} className="hover:bg-sky-50/50">
                    <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{s.code}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{s.name}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{s.group1}</td>
                    <td className="px-4 py-2.5 text-right font-bold whitespace-nowrap">
                      {s.unitPrice.toLocaleString("tr-TR")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 4. KAYIT KİLİTLEME
  if (slug === "kayit-kilitleme") {
    const saveLockDates = async () => {
      setBusy(true);
      try {
        const description = JSON.stringify({ muhasebeLockDate, stokLockDate });
        const res = await fetch("/api/gaspro/catalogs", {
          method: savedLockCatalog ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            savedLockCatalog
              ? { id: savedLockCatalog.id, name: "lock_dates", description, active: true }
              : { catalogKey: "kayit_kilitleme", name: "lock_dates", description, active: true }
          ),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Kilitleme tarihleri kaydedilemedi.");
        }
        setLockEdits({});
        await refresh();
        showToast(
          `Kilitleme tarihleri kaydedildi (Muhasebe: ${formatDateTR(muhasebeLockDate)}, Stok: ${formatDateTR(stokLockDate)}).`
        );
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "Kilitleme tarihleri kaydedilirken hata oluştu."
        );
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Lock className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900">{title}</h1>
              <p className="text-xs text-slate-500">
                Seçilen tarih öncesindeki muhasebe ve stok kayıtlarının değiştirilmesini engelleyin
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-2xl">
            <div>
              <label htmlFor="muhasebe-lock" className="mb-1 block text-xs font-semibold text-slate-600">
                Muhasebe Kayıt Kilitleme Tarihi ({formatDateTR(muhasebeLockDate)})
              </label>
              <input
                id="muhasebe-lock"
                type="date"
                value={muhasebeLockDate}
                onChange={(e) => setLockEdits((p) => ({ ...p, muhasebeLockDate: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-3"
              />
            </div>
            <div>
              <label htmlFor="stok-lock" className="mb-1 block text-xs font-semibold text-slate-600">
                Stok Kayıt Kilitleme Tarihi ({formatDateTR(stokLockDate)})
              </label>
              <input
                id="stok-lock"
                type="date"
                value={stokLockDate}
                onChange={(e) => setLockEdits((p) => ({ ...p, stokLockDate: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-3"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="button"
                disabled={busy}
                onClick={saveLockDates}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" /> {busy ? "Kaydediliyor..." : "Kilitleme Tarihlerini Kaydet"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 5. BAĞLANTI HESAPLARI (Stok Grubu <-> Muhasebe Hesabı Eşleştirme Özeti)
  if (slug === "baglanti-hesaplari") {
    const groupSummaryMap = new Map<string, { count: number; totalQty: number; totalValue: number }>();
    for (const s of stocks) {
      const grp = s.group1 || "Genel Stok";
      const cur = groupSummaryMap.get(grp) || { count: 0, totalQty: 0, totalValue: 0 };
      cur.count += 1;
      cur.totalQty += s.quantity || 0;
      cur.totalValue += s.unitPrice * Math.max(1, s.quantity || 0);
      groupSummaryMap.set(grp, cur);
    }
    const groupRows = Array.from(groupSummaryMap.entries()).sort((a, b) => b[1].totalValue - a[1].totalValue);
    const selectableAccounts = accounts.filter((a) =>
      ["Gelir", "Gider", "Firma/Usta", "Kasa", "Banka"].includes(a.type)
    );
    const fallbackAccountCode = selectableAccounts[0]?.code || accounts[0]?.code || "";

    const saveAccountLinks = async () => {
      setBusy(true);
      try {
        const existingByGroup = new Map(
          catalogs.filter((c) => c.catalogKey === "baglanti_hesaplari").map((c) => [c.name, c])
        );
        for (const [grp] of groupRows) {
          const linkedCode = accountLinkEdits[grp] ?? savedAccountLinks[grp] ?? fallbackAccountCode;
          const existing = existingByGroup.get(grp);
          const res = await fetch("/api/gaspro/catalogs", {
            method: existing ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              existing
                ? { id: existing.id, name: grp, description: linkedCode, active: true }
                : { catalogKey: "baglanti_hesaplari", name: grp, description: linkedCode, active: true }
            ),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `${grp} bağlantı hesabı kaydedilemedi.`);
          }
        }
        setAccountLinkEdits({});
        await refresh();
        showToast(`${groupRows.length} stok grubunun muhasebe bağlantı hesapları kaydedildi.`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "Bağlantı hesapları kaydedilirken hata oluştu."
        );
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Link2 className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-lg font-bold text-slate-900">{title}</h1>
                <p className="text-xs text-slate-500">
                  Stok gruplarının muhasebe hesap planı ile otomatik entegrasyon eşleştirmeleri
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={saveAccountLinks}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" /> {busy ? "Kaydediliyor..." : "Bağlantıları Kaydet"}
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">Stok Grubu</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Kart Adedi</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Toplam Miktar</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Grup Değeri (₺)</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Bağlı Muhasebe Hesabı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groupRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                      Eşleştirilecek stok grubu bulunamadı.
                    </td>
                  </tr>
                ) : (
                  groupRows.map(([grp, info]) => {
                    const selectedCode =
                      accountLinkEdits[grp] ?? savedAccountLinks[grp] ?? fallbackAccountCode;
                    return (
                      <tr key={grp} className="hover:bg-sky-50/50">
                        <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">{grp}</td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">{info.count}</td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">{info.totalQty}</td>
                        <td className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                          {Math.round(info.totalValue).toLocaleString("tr-TR")}
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            aria-label={`${grp} bağlı muhasebe hesabı`}
                            value={selectedCode}
                            onChange={(e) =>
                              setAccountLinkEdits((prev) => ({ ...prev, [grp]: e.target.value }))
                            }
                            className="h-9 min-w-[220px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                          >
                            {selectableAccounts.length === 0 ? (
                              <option value="">Hesap bulunamadı</option>
                            ) : (
                              selectableAccounts.map((acc) => (
                                <option key={acc.id} value={acc.code}>
                                  {acc.code} — {acc.name} ({acc.type})
                                </option>
                              ))
                            )}
                          </select>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // 6. STOK ORTALAMALARINI YENİDEN HESAPLA
  if (slug === "stok-ortalamalari") {
    const recalculateAverages = async () => {
      setBusy(true);
      try {
        // Compute weighted average from stock vouchers if available
        const voucherStats = new Map<string, { totalCost: number; totalQty: number }>();
        for (const v of stockVouchers) {
          if (!v.fisTipi.toLowerCase().includes("giriş")) continue;
          for (const line of v.lines || []) {
            if (!line.stokKodu || line.birimFiyat <= 0) continue;
            const cur = voucherStats.get(line.stokKodu) || { totalCost: 0, totalQty: 0 };
            cur.totalCost += line.birimFiyat * Math.max(1, line.miktar);
            cur.totalQty += Math.max(1, line.miktar);
            voucherStats.set(line.stokKodu, cur);
          }
        }

        const bulkUpdates = stocks.map((s) => {
          const vs = voucherStats.get(s.code);
          const avg =
            vs && vs.totalQty > 0
              ? Math.round(vs.totalCost / vs.totalQty)
              : s.sonAlisFiyati && s.sonAlisFiyati > 0
                ? Math.round(s.sonAlisFiyati)
                : Math.round(s.unitPrice * 0.72);
          return { id: s.id, ortalamaAlisFiyati: avg };
        });

        const res = await fetch("/api/gaspro/stocks", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bulkUpdates }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Stok ortalamaları güncellenemedi.");
        }

        const logDesc = JSON.stringify({ date: todayIso, count: bulkUpdates.length });
        const logRes = await fetch("/api/gaspro/catalogs", {
          method: avgLogCatalog ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            avgLogCatalog
              ? { id: avgLogCatalog.id, name: "last_run", description: logDesc, active: true }
              : { catalogKey: "stok_ortalamalari_log", name: "last_run", description: logDesc, active: true }
          ),
        });
        if (!logRes.ok) {
          throw new Error("Hesaplama kaydı yazılamadı.");
        }

        await refresh();
        showToast(`${bulkUpdates.length} stok kartının ortalama alış fiyatı yeniden hesaplandı.`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "Stok ortalamaları hesaplanırken hata oluştu."
        );
      } finally {
        setBusy(false);
      }
    };

    let lastRunLabel = "";
    if (avgLogCatalog) {
      try {
        const parsed = JSON.parse(avgLogCatalog.description) as { date?: string; count?: number };
        lastRunLabel = `Son hesaplama: ${formatDateTR(parsed.date)} (${parsed.count ?? 0} kart)`;
      } catch {
        lastRunLabel = "";
      }
    }

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <RefreshCw className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-lg font-bold text-slate-900">{title}</h1>
                <p className="text-xs text-slate-500">
                  Toplam <strong>{stocks.length}</strong> stok kartı için ağırlıklı ortalama alış fiyatı hesaplaması
                  {lastRunLabel ? ` • ${lastRunLabel}` : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={recalculateAverages}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              <RefreshCw className="h-4 w-4" /> {busy ? "Hesaplanıyor..." : "Ortalamaları Yeniden Hesapla"}
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">Kod</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Stok Adı</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Grup</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Son Alış (₺)</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Ortalama Alış (₺)</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Liste Fiyatı (₺)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stocks.slice(0, 60).map((s) => (
                  <tr key={s.id} className="hover:bg-sky-50/50">
                    <td className="px-4 py-2 font-mono text-xs whitespace-nowrap">{s.code}</td>
                    <td className="px-4 py-2 font-medium text-slate-800">{s.name}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{s.group1}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      {(s.sonAlisFiyati || 0).toLocaleString("tr-TR")}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold text-sky-700 whitespace-nowrap">
                      {(s.ortalamaAlisFiyati || 0).toLocaleString("tr-TR")}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold whitespace-nowrap">
                      {s.unitPrice.toLocaleString("tr-TR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // 7. STOK SAYIM LİSTESİ (default remaining stock tool)
  const visibleCountStocks = stocks.slice(0, 60);
  const saveStockCount = async () => {
    setBusy(true);
    try {
      const mergedCounts: Record<string, number> = { ...savedCountData.counts };
      for (const [idStr, qty] of Object.entries(countEdits)) {
        mergedCounts[idStr] = qty;
      }
      const description = JSON.stringify({ date: todayIso, counts: mergedCounts });
      const res = await fetch("/api/gaspro/catalogs", {
        method: countCatalog ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          countCatalog
            ? { id: countCatalog.id, name: "last_count", description, active: true }
            : { catalogKey: "stok_sayim_listesi", name: "last_count", description, active: true }
        ),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Stok sayım listesi kaydedilemedi.");
      }
      setCountEdits({});
      await refresh();
      showToast(`${formatDateTR(todayIso)} tarihli stok sayım listesi kaydedildi.`);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Stok sayım listesi kaydedilirken hata oluştu."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <PackageCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900">{title}</h1>
              <p className="text-xs text-slate-500">
                Depo fiziki sayım miktarlarını girin ve sistem bakiyesiyle karşılaştırın
                {savedCountData.date ? ` • Son sayım: ${formatDateTR(savedCountData.date)}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={saveStockCount}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" /> {busy ? "Kaydediliyor..." : "Sayım Listesini Kaydet"}
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-2.5 whitespace-nowrap">Kod</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Stok Adı</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Grup</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">Sistem Miktarı</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">Sayım Miktarı</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">Fark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleCountStocks.map((s) => {
                const counted =
                  countEdits[s.id] ?? savedCountData.counts[String(s.id)] ?? s.quantity;
                const diff = counted - s.quantity;
                return (
                  <tr key={s.id} className="hover:bg-sky-50/50">
                    <td className="px-4 py-2 font-mono text-xs whitespace-nowrap">{s.code}</td>
                    <td className="px-4 py-2 font-medium text-slate-800">{s.name}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{s.group1}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">{s.quantity}</td>
                    <td className="px-4 py-2 text-right">
                      <input
                        type="number"
                        aria-label={`${s.name} sayım miktarı`}
                        value={counted}
                        onChange={(e) =>
                          setCountEdits((prev) => ({ ...prev, [s.id]: Number(e.target.value) }))
                        }
                        className="h-8 w-20 rounded-lg border border-slate-200 px-2 text-right text-sm"
                      />
                    </td>
                    <td
                      className={`px-4 py-2 text-right font-semibold whitespace-nowrap ${
                        diff === 0
                          ? "text-slate-500"
                          : diff > 0
                            ? "text-emerald-700"
                            : "text-rose-700"
                      }`}
                    >
                      {diff > 0 ? `+${diff}` : diff}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
