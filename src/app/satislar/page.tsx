"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, FolderOpen, Plus, Save, Trash2 } from "lucide-react";
import { SALE_STAGES } from "@/lib/gaspro-menus";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import { SaleDetailDrawer } from "@/components/modules/SaleDetailDrawer";
import type { Sale } from "@/types/gaspro";

const PAGE_SIZE = 50;

const EMPTY_SALE = {
  customerId: 1,
  saleNo: "",
  saleCode: "PROJE-DAIRE",
  satisIsAdi: "İç Tesisat + Kombi",
  salesperson: "Yönetici",
  anlasmaTarihi: new Date().toISOString().slice(0, 10),
  imalatBaslangic: "",
  imalatBitis: "",
  ustasi: "Hasan Usta Tesisat Ekibi",
  cihazCalisma: "Doğalgaz",
  sozlesmeKocanNo: "",
  aboneNo: "",
  aboneDaireNo: "",
  tavsiyeEden: "",
  odemeSekli: "Peşin + Taksit",
  kabulOdemeSekli: "Peşin" as "Peşin" | "Vadeli",
  pesinat: 0,
  taksitSayisi: 1,
  totalAmount: 50000,
  paidAmount: 0,
  malMaliyeti: 0,
  dahiliGider: 0,
  hariciGider: 0,
  vadeFarki: 0,
  stageCode: 2,
  igdasProjectCode: "",
  meterType: "G4",
  deviceSerialNo: "",
  beklemede: false,
  iptal: false,
  closed: false,
  notes: "",
};

function formatDateTR(val?: string): string {
  if (!val) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return val;
}

function nextSaleNo(saleNos: string[]): string {
  let maxNum = 500;
  for (const code of saleNos) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `STS-2026-${maxNum + 1}`;
}

function SatislarContent() {
  const searchParams = useSearchParams();
  const agacParam = searchParams.get("agac");
  const kapaliParam = searchParams.get("kapali");
  const araParam = searchParams.get("ara") || "";
  const yeniParam = searchParams.get("yeni");

  const { data, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();
  const [stageFilter, setStageFilter] = useState(agacParam || "all");
  const [closedFilter, setClosedFilter] = useState(kapaliParam !== null ? kapaliParam : "0");
  const [search, setSearch] = useState(araParam);
  const [showForm, setShowForm] = useState(yeniParam === "1");
  const [page, setPage] = useState(1);
  const [detailSale, setDetailSale] = useState<Sale | null>(null);
  const [form, setForm] = useState(EMPTY_SALE);

  // Sync URL query params cleanly during render without setState-in-effect
  const urlKey = `${agacParam ?? ""}|${kapaliParam ?? ""}|${araParam}|${yeniParam ?? ""}`;
  const [prevUrlKey, setPrevUrlKey] = useState(urlKey);
  if (prevUrlKey !== urlKey) {
    setPrevUrlKey(urlKey);
    setStageFilter(agacParam || "all");
    setClosedFilter(kapaliParam !== null ? kapaliParam : "0");
    setSearch(araParam);
    setShowForm(yeniParam === "1");
    setPage(1);
  }

  const sales = useMemo(() => data?.sales || [], [data?.sales]);
  const customers = useMemo(() => data?.customers || [], [data?.customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (closedFilter === "0" && s.closed) return false;
      if (closedFilter === "1" && !s.closed) return false;
      if (stageFilter !== "all" && String(s.stageCode) !== stageFilter) return false;
      if (q) {
        return (
          s.customerName.toLowerCase().includes(q) ||
          s.saleNo.toLowerCase().includes(q) ||
          s.deviceSerialNo.toLowerCase().includes(q) ||
          s.igdasProjectCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sales, closedFilter, stageFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedSales = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  );

  useEffect(() => {
    registerHandlers({
      onNew: () => setShowForm(true),
      onCancel: () => setShowForm(false),
      onExportCsv: () => {
        exportRowsToCsv(
          "bogazici-dogalgaz-satislar",
          ["Satış No", "Tarih", "Müşteri", "İş Adımı", "Proje Kodu", "Seri No", "Tutar", "Ödenen", "Kalan"],
          filtered.map((s) => [
            s.saleNo,
            formatDateTR(s.saleDate),
            s.customerName,
            s.stageName,
            s.igdasProjectCode,
            s.deviceSerialNo,
            s.totalAmount,
            s.paidAmount,
            s.totalAmount - s.paidAmount,
          ])
        );
        showToast("Satış listesi Excel (CSV) olarak indirildi.");
      },
    });
    return () => registerHandlers({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered.length]);

  const saveSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const customer = customers.find((c) => c.id === Number(form.customerId)) || customers[0];
    const st = SALE_STAGES.find((x) => x.stageKey === Number(form.stageCode)) || SALE_STAGES[0];
    try {
      const res = await fetch("/api/gaspro/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          saleNo: form.saleNo.trim() || nextSaleNo(sales.map((s) => s.saleNo)),
          customerId: customer?.id || 1,
          customerName: customer?.fullName || "Müşteri",
          phone: customer?.mobile || customer?.phone || "",
          neighborhood: customer?.neighborhood || "",
          saleDate: form.anlasmaTarihi,
          stageName: st.label,
        }),
      });
      if (!res.ok) throw new Error("Satış kaydedilemedi");
      setForm(EMPTY_SALE);
      setShowForm(false);
      await refresh();
      showToast("Yeni satış/proje kartı kaydedildi.");
    } catch {
      showToast("Satış kartı kaydedilirken bir hata oluştu.");
    }
  };

  const updateStage = async (id: number, newStageCode: number) => {
    const st = SALE_STAGES.find((x) => x.stageKey === newStageCode);
    try {
      const res = await fetch("/api/gaspro/sales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, stageCode: newStageCode, stageName: st?.label || "" }),
      });
      if (!res.ok) throw new Error("İş adımı güncellenemedi");
      await refresh();
      showToast(`İş adımı "${st?.label}" olarak güncellendi.`);
    } catch {
      showToast("İş adımı güncellenirken bir hata oluştu.");
    }
  };

  const toggleClose = async (id: number, closed: boolean) => {
    try {
      const res = await fetch("/api/gaspro/sales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, closed: !closed }),
      });
      if (!res.ok) throw new Error("Satış durumu güncellenemedi");
      await refresh();
      showToast(!closed ? "Satış kapatıldı." : "Satış yeniden açıldı.");
    } catch {
      showToast("Satış durumu güncellenirken bir hata oluştu.");
    }
  };

  const deleteSale = (id: number) => {
    confirmDelete("Bu satış / proje kaydını silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/sales?id=${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Satış silinemedi");
        await refresh();
        showToast("Satış kaydı silindi.");
      } catch {
        showToast("Satış kaydı silinirken bir hata oluştu.");
      }
    });
  };

  const netKar =
    form.totalAmount - form.malMaliyeti - form.dahiliGider - form.hariciGider - form.vadeFarki;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-300 bg-white px-3 py-2">
        <div>
          <h1 className="text-sm font-bold text-[#1b3a5c]">Satışlar / Proje &amp; SİDAŞ İş Takibi</h1>
          <p className="text-[11px] text-slate-500">
            Gösterilen: {filtered.length} kayıt • Sözleşme, Usta, Maliyet/Kâr Analizi ve SİDAŞ İş Adımları
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Müşteri / Proje / Seri no..."
            className="h-9 rounded border border-slate-300 px-2.5 text-xs"
          />
          <select
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value);
              setPage(1);
            }}
            aria-label="İş adımı filtresi"
            className="h-9 rounded border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="all">Tüm İş Adımları</option>
            {SALE_STAGES.map((st) => (
              <option key={st.id} value={String(st.stageKey)}>
                {st.label}
              </option>
            ))}
          </select>
          <select
            value={closedFilter}
            onChange={(e) => {
              setClosedFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Satış durumu filtresi"
            className="h-9 rounded border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="0">Aktif Satışlar</option>
            <option value="1">Kapanmış Satışlar</option>
            <option value="all">Tümü</option>
          </select>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="flex h-9 items-center gap-1 rounded bg-sky-600 px-3 text-xs font-medium text-white hover:bg-sky-700"
          >
            <Plus className="h-3.5 w-3.5" /> {showForm ? "Formu Gizle" : "Yeni Satış"}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={saveSale} className="rounded border border-sky-300 bg-white p-3 space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left 8 cols: Sale Form Fields */}
            <div className="lg:col-span-8 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <SRow label="Müşteri">
                <select
                  value={form.customerId}
                  onChange={(e) => setForm({ ...form, customerId: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.fullName}
                    </option>
                  ))}
                </select>
              </SRow>
              <SRow label="Satış No / Kodu">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={form.saleNo}
                    onChange={(e) => setForm({ ...form, saleNo: e.target.value })}
                    placeholder="Otomatik"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    value={form.saleCode}
                    onChange={(e) => setForm({ ...form, saleCode: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SRow>
              <SRow label="Abone No / Daire">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={form.aboneNo}
                    onChange={(e) => setForm({ ...form, aboneNo: e.target.value })}
                    placeholder="Abone No"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    value={form.aboneDaireNo}
                    onChange={(e) => setForm({ ...form, aboneDaireNo: e.target.value })}
                    placeholder="Daire"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SRow>
              <SRow label="Sözleşme Koçan No">
                <input
                  value={form.sozlesmeKocanNo}
                  onChange={(e) => setForm({ ...form, sozlesmeKocanNo: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </SRow>
              <SRow label="Satışı Yapan / Usta">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={form.salesperson}
                    onChange={(e) => setForm({ ...form, salesperson: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    value={form.ustasi}
                    onChange={(e) => setForm({ ...form, ustasi: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SRow>
              <SRow label="Anlaşma Tarihi">
                <input
                  type="date"
                  value={form.anlasmaTarihi}
                  onChange={(e) => setForm({ ...form, anlasmaTarihi: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </SRow>
              <SRow label="İmalat Başlangıç / Bitiş">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="date"
                    value={form.imalatBaslangic}
                    onChange={(e) => setForm({ ...form, imalatBaslangic: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2"
                  />
                  <input
                    type="date"
                    value={form.imalatBitis}
                    onChange={(e) => setForm({ ...form, imalatBitis: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2"
                  />
                </div>
              </SRow>
              <SRow label="Aktif İş Adımı">
                <select
                  value={form.stageCode}
                  onChange={(e) => setForm({ ...form, stageCode: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5"
                >
                  {SALE_STAGES.map((st) => (
                    <option key={st.id} value={st.stageKey}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </SRow>
              <SRow label="SİDAŞ Proje No">
                <input
                  value={form.igdasProjectCode}
                  onChange={(e) => setForm({ ...form, igdasProjectCode: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </SRow>
              <SRow label="Cihaz Seri No / Sayaç">
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    value={form.deviceSerialNo}
                    onChange={(e) => setForm({ ...form, deviceSerialNo: e.target.value })}
                    placeholder="Seri No"
                    className="col-span-2 h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    value={form.meterType}
                    onChange={(e) => setForm({ ...form, meterType: e.target.value })}
                    placeholder="G4"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SRow>
              <SRow label="Ödeme Şekli / Peşinat">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={form.odemeSekli}
                    onChange={(e) => setForm({ ...form, odemeSekli: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    type="number"
                    value={form.paidAmount}
                    onChange={(e) => setForm({ ...form, paidAmount: Number(e.target.value) })}
                    placeholder="Ödenen"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SRow>
              <SRow label="Durum">
                <div className="flex items-center gap-3 pt-1">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={form.beklemede}
                      onChange={(e) => setForm({ ...form, beklemede: e.target.checked })}
                    />{" "}
                    Beklemede
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={form.iptal}
                      onChange={(e) => setForm({ ...form, iptal: e.target.checked })}
                    />{" "}
                    İptal
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={form.closed}
                      onChange={(e) => setForm({ ...form, closed: e.target.checked })}
                    />{" "}
                    Kapandı
                  </label>
                </div>
              </SRow>
            </div>

            {/* Right 4 cols: Live Satış Analizi Box */}
            <div className="lg:col-span-4 rounded border border-slate-300 bg-slate-50 p-2.5 space-y-1.5">
              <div className="font-bold text-[#1b3a5c] border-b border-slate-200 pb-1">Satış Analizi (Canlı)</div>
              <SRow label="KDV Dahil Tutar (₺)">
                <input
                  type="number"
                  value={form.totalAmount}
                  onChange={(e) => setForm({ ...form, totalAmount: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-right font-semibold"
                />
              </SRow>
              <SRow label="Mal Maliyeti (₺)">
                <input
                  type="number"
                  value={form.malMaliyeti}
                  onChange={(e) => setForm({ ...form, malMaliyeti: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-right"
                />
              </SRow>
              <SRow label="Dahili Gider (₺)">
                <input
                  type="number"
                  value={form.dahiliGider}
                  onChange={(e) => setForm({ ...form, dahiliGider: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-right"
                />
              </SRow>
              <SRow label="Harici Gider (₺)">
                <input
                  type="number"
                  value={form.hariciGider}
                  onChange={(e) => setForm({ ...form, hariciGider: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-right"
                />
              </SRow>
              <SRow label="Vade Farkı (₺)">
                <input
                  type="number"
                  value={form.vadeFarki}
                  onChange={(e) => setForm({ ...form, vadeFarki: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-right"
                />
              </SRow>
              <div className="flex justify-between border-t border-slate-300 pt-1.5 font-bold text-emerald-800">
                <span>NET KÂR:</span>
                <span>{netKar.toLocaleString("tr-TR")} ₺</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="h-9 rounded border border-slate-300 px-3.5 hover:bg-slate-50"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="flex h-9 items-center gap-1 rounded bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-700"
            >
              <Save className="h-3.5 w-3.5" /> Satışı Kaydet
            </button>
          </div>
        </form>
      )}

      <div className="rounded border border-slate-300 bg-white overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              {[
                "Satış No",
                "Tarih",
                "Müşteri",
                "Mahalle",
                "Proje Kodu",
                "Seri No",
                "Aktif İş Adımı",
                "Tutar",
                "Kalan",
                "İşlem",
              ].map((h) => (
                <th key={h} className="border-b border-slate-200 px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedSales.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-3 py-6 text-center text-slate-400">
                  Seçili filtrelere uygun satış kaydı bulunamadı.
                </td>
              </tr>
            ) : (
              paginatedSales.map((s) => {
                const remaining = s.totalAmount - s.paidAmount;
                return (
                  <tr key={s.id} className="hover:bg-sky-50/70">
                    <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">{s.saleNo}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">{formatDateTR(s.saleDate)}</td>
                    <td className="px-2.5 py-1.5 font-semibold text-sky-800 whitespace-nowrap">{s.customerName}</td>
                    <td className="px-2.5 py-1.5">{s.neighborhood}</td>
                    <td className="px-2.5 py-1.5 font-mono">{s.igdasProjectCode || "-"}</td>
                    <td className="px-2.5 py-1.5 font-mono">{s.deviceSerialNo || "-"}</td>
                    <td className="px-2.5 py-1.5">
                      <select
                        value={s.stageCode}
                        onChange={(e) => updateStage(s.id, Number(e.target.value))}
                        aria-label={`${s.saleNo} iş adımı`}
                        className="h-8 rounded border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-800"
                      >
                        {SALE_STAGES.map((st) => (
                          <option key={st.id} value={st.stageKey}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2.5 py-1.5 font-semibold whitespace-nowrap">
                      {s.totalAmount.toLocaleString("tr-TR")} ₺
                    </td>
                    <td
                      className={`px-2.5 py-1.5 whitespace-nowrap font-medium ${
                        remaining > 0 ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      {remaining.toLocaleString("tr-TR")} ₺
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailSale(s)}
                          title="Satış Detayı (SİDAŞ, Malzemeler, Ödeme Planı)"
                          aria-label={`${s.saleNo} satış detayını aç`}
                          className="inline-flex items-center gap-1 rounded bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                        >
                          <FolderOpen className="h-3.5 w-3.5" /> Detay
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleClose(s.id, s.closed)}
                          title={s.closed ? "Yeniden Aç" : "Satışı Kapat"}
                          aria-label={s.closed ? `${s.saleNo} satışını yeniden aç` : `${s.saleNo} satışını kapat`}
                          className="rounded p-1 text-emerald-700 hover:bg-emerald-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSale(s.id)}
                          title="Sil"
                          aria-label={`${s.saleNo} satışını sil`}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span>
              Toplam {filtered.length} kayıt • Sayfa {currentPage} / {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
              >
                Önceki
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
              >
                Sonraki
              </button>
            </div>
          </div>
        )}
      </div>

      {detailSale && (
        <SaleDetailDrawer sale={detailSale} onClose={() => setDetailSale(null)} />
      )}
    </div>
  );
}

function SRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-1 sm:gap-2">
      <label className="sm:col-span-5 sm:text-right font-medium text-slate-600">{label}</label>
      <div className="sm:col-span-7">{children}</div>
    </div>
  );
}

export default function SatislarPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-slate-500">Yükleniyor...</div>}>
      <SatislarContent />
    </Suspense>
  );
}
