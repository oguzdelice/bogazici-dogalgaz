"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Save, Trash2 } from "lucide-react";
import { useGasPro } from "@/components/GasProContext";
import type { StockVoucherLine } from "@/types/gaspro";

const PAGE_SIZE = 50;

const EMPTY_STOCK = {
  aktif: true,
  code: "",
  name: "",
  ozellik: "",
  unit: "ADET",
  stokTipi: "Ticari Mal",
  group1: "Kombiler",
  group2: "",
  group3: "",
  barkod: "",
  orjinalBarkod: "",
  orjinalKodu: "",
  orjinalAdi: "",
  manufacturer: "",
  maxIndirimOrani: 10,
  bayiIndirimOrani: 15,
  kdvOrani: 20,
  asgariTeklifSayisi: 1,
  teklifteFiyatsiz: false,
  serialTracked: true,
  altSatisAc: false,
  sonAlisFiyati: 0,
  ortalamaAlisFiyati: 0,
  depoFiyati: 0,
  altBayiFiyati: 0,
  unitPrice: 0,
  garantiSuresi: "24 Ay",
  ranza: "",
  raf: "",
  quantity: 0,
  criticalQty: 5,
  currency: "TRY",
  aciklama: "",
};

const EMPTY_VOUCHER = {
  fisTipi: "Stok GİRİŞ Fişi" as
    | "Stok GİRİŞ Fişi"
    | "Stok ÇIKIŞ Fişi"
    | "Karşı Depoya TRANSFER Fişi"
    | "Karşı Depodan TRANSFER Fişi"
    | "İade Giriş Fişi",
  depo: "Merkez Depo",
  karsiDepo: "",
  tarih: new Date().toISOString().slice(0, 10),
  siparisNo: "",
  firmaAdi: "",
  musteriAdi: "",
  projeNo: "",
  irsaliyeNo: "",
  irsaliyeTarihi: "",
  faturaNo: "",
  faturaTarihi: "",
  vadeGun: 30,
  kdvHesapla: true,
  cariIsle: true,
  ustasi: "",
  sevkAdresi: "",
  aciklama: "",
  tutar: 0,
  iskonto: 0,
};

function formatDateTR(val?: string): string {
  if (!val) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return val;
}

function nextStockCode(codes: string[]): string {
  let maxNum = 100;
  for (const code of codes) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `STK-${maxNum + 1}`;
}

function StoklarContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const fisParam = searchParams.get("fis");

  const { data, refresh, showToast, confirmDelete } = useGasPro();
  const [activeTab, setActiveTab] = useState<"kartlar" | "fisler">(
    tabParam === "fisler" ? "fisler" : "kartlar"
  );
  const [showStockForm, setShowStockForm] = useState(false);
  const [stockForm, setStockForm] = useState(EMPTY_STOCK);
  const [voucherForm, setVoucherForm] = useState(EMPTY_VOUCHER);
  const [voucherLines, setVoucherLines] = useState<StockVoucherLine[]>([]);
  const [stockPage, setStockPage] = useState(1);
  const [voucherPage, setVoucherPage] = useState(1);
  const [newLine, setNewLine] = useState({
    stokKodu: "",
    stokAdi: "",
    seriNo: "",
    miktar: 1,
    birimFiyat: 0,
    iskontoOrani: 0,
    kdvOrani: 20,
  });

  // Sync URL query params cleanly during render without setState-in-effect
  const urlKey = `${tabParam ?? ""}|${fisParam ?? ""}`;
  const [prevUrlKey, setPrevUrlKey] = useState(urlKey);
  if (prevUrlKey !== urlKey) {
    setPrevUrlKey(urlKey);
    setActiveTab(tabParam === "fisler" ? "fisler" : "kartlar");
    if (fisParam) {
      setVoucherForm((prev) => ({
        ...prev,
        fisTipi: fisParam as typeof EMPTY_VOUCHER.fisTipi,
      }));
    }
  }

  const stocks = useMemo(() => data?.stocks || [], [data?.stocks]);
  const vouchers = useMemo(() => data?.stockVouchers || [], [data?.stockVouchers]);

  const stockTotalPages = Math.max(1, Math.ceil(stocks.length / PAGE_SIZE));
  const currentStockPage = Math.min(stockPage, stockTotalPages);
  const paginatedStocks = useMemo(
    () => stocks.slice((currentStockPage - 1) * PAGE_SIZE, currentStockPage * PAGE_SIZE),
    [stocks, currentStockPage]
  );

  const voucherTotalPages = Math.max(1, Math.ceil(vouchers.length / PAGE_SIZE));
  const currentVoucherPage = Math.min(voucherPage, voucherTotalPages);
  const paginatedVouchers = useMemo(
    () => vouchers.slice((currentVoucherPage - 1) * PAGE_SIZE, currentVoucherPage * PAGE_SIZE),
    [vouchers, currentVoucherPage]
  );

  const linesSubtotal = voucherLines.reduce((s, l) => s + l.tutar, 0);
  const linesKdv = voucherLines.reduce((s, l) => s + l.kdvTutari, 0);
  const effectiveTutar = voucherLines.length > 0 ? linesSubtotal : voucherForm.tutar;
  const kdvCalc =
    voucherLines.length > 0
      ? voucherForm.kdvHesapla
        ? linesKdv
        : 0
      : voucherForm.kdvHesapla
      ? Math.max(0, voucherForm.tutar - voucherForm.iskonto) * 0.2
      : 0;
  const grandTotal = Math.max(0, effectiveTutar - voucherForm.iskonto) + kdvCalc;

  const pickStockLine = (code: string) => {
    const st = stocks.find((s) => s.code === code);
    if (!st) {
      setNewLine((p) => ({ ...p, stokKodu: code }));
      return;
    }
    setNewLine((p) => ({
      ...p,
      stokKodu: st.code,
      stokAdi: st.name,
      birimFiyat: st.unitPrice,
      kdvOrani: st.kdvOrani || 20,
    }));
  };

  const addVoucherLine = () => {
    if (!newLine.stokAdi.trim()) {
      showToast("Stok seçin veya adını girin.");
      return;
    }
    const raw = newLine.miktar * newLine.birimFiyat;
    const tutar = raw * (1 - newLine.iskontoOrani / 100);
    const kdvTutari = tutar * (newLine.kdvOrani / 100);
    setVoucherLines((prev) => [
      ...prev,
      {
        ...newLine,
        id: Date.now(),
        tutar: Math.round(tutar),
        kdvTutari: Math.round(kdvTutari),
        toplamTutar: Math.round(tutar + kdvTutari),
      },
    ]);
    setNewLine({
      stokKodu: "",
      stokAdi: "",
      seriNo: "",
      miktar: 1,
      birimFiyat: 0,
      iskontoOrani: 0,
      kdvOrani: 20,
    });
  };

  const saveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/gaspro/stocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...stockForm,
          code: stockForm.code.trim() || nextStockCode(stocks.map((s) => s.code)),
        }),
      });
      if (!res.ok) throw new Error("Stok kaydedilemedi");
      setStockForm(EMPTY_STOCK);
      setShowStockForm(false);
      await refresh();
      showToast("Stok kartı kaydedildi.");
    } catch {
      showToast("Stok kartı kaydedilirken bir hata oluştu.");
    }
  };

  const saveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/gaspro/stockVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...voucherForm,
          tutar: Math.round(effectiveTutar),
          kdv: Math.round(kdvCalc),
          genelToplam: Math.round(grandTotal),
          lines: voucherLines,
        }),
      });
      if (!res.ok) throw new Error("Stok fişi kaydedilemedi");
      setVoucherForm(EMPTY_VOUCHER);
      setVoucherLines([]);
      await refresh();
      showToast("Stok fişi kaydedildi.");
    } catch {
      showToast("Stok fişi kaydedilirken bir hata oluştu.");
    }
  };

  const deleteStock = (id: number) => {
    confirmDelete("Bu stok kartını silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/stocks?id=${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Stok silinemedi");
        await refresh();
        showToast("Stok kartı silindi.");
      } catch {
        showToast("Stok kartı silinirken bir hata oluştu.");
      }
    });
  };

  const deleteVoucher = (id: number) => {
    confirmDelete("Bu stok fişini silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/stockVouchers?id=${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Stok fişi silinemedi");
        await refresh();
        showToast("Stok fişi silindi.");
      } catch {
        showToast("Stok fişi silinirken bir hata oluştu.");
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="rounded border border-slate-300 bg-white px-3 py-2">
        <h1 className="text-sm font-bold text-[#1b3a5c]">Stok Kartları &amp; Fiş Yönetimi</h1>
        <p className="text-[11px] text-slate-500">
          {stocks.length} stok kartı • {vouchers.length} stok fişi
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-300 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("kartlar")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "kartlar" ? "bg-sky-600 text-white shadow-xs" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Stok Kartları ({stocks.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("fisler")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "fisler" ? "bg-sky-600 text-white shadow-xs" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Stok Fişleri ({vouchers.length})
          </button>
        </div>
        {activeTab === "kartlar" && (
          <button
            type="button"
            onClick={() => setShowStockForm((v) => !v)}
            className="flex h-9 items-center gap-1 rounded bg-sky-600 px-3 text-xs font-medium text-white hover:bg-sky-700"
          >
            <Plus className="h-3.5 w-3.5" /> {showStockForm ? "Formu Gizle" : "Yeni Stok Kartı"}
          </button>
        )}
      </div>

      {activeTab === "kartlar" && (
        <>
          {showStockForm && (
            <form onSubmit={saveStock} className="rounded border border-sky-300 bg-white p-3 space-y-2.5 text-xs">
              <div className="font-bold text-[#1b3a5c]">Yeni Stok Kartı</div>
              <div className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
                <SR label="Stok Kodu / Adı *">
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      value={stockForm.code}
                      onChange={(e) => setStockForm({ ...stockForm, code: e.target.value })}
                      placeholder="Kod"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      required
                      value={stockForm.name}
                      onChange={(e) => setStockForm({ ...stockForm, name: e.target.value })}
                      placeholder="Stok Adı"
                      className="col-span-2 h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
                <SR label="Birimi / Özellikler">
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      value={stockForm.unit}
                      onChange={(e) => setStockForm({ ...stockForm, unit: e.target.value })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      value={stockForm.ozellik}
                      onChange={(e) => setStockForm({ ...stockForm, ozellik: e.target.value })}
                      placeholder="Özellikler"
                      className="col-span-2 h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
                <SR label="Stok Tipi / Üretici">
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={stockForm.stokTipi}
                      onChange={(e) => setStockForm({ ...stockForm, stokTipi: e.target.value })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      value={stockForm.manufacturer}
                      onChange={(e) => setStockForm({ ...stockForm, manufacturer: e.target.value })}
                      placeholder="Üretici"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
                <SR label="Gruplandırma (1 / 2 / 3)">
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      value={stockForm.group1}
                      onChange={(e) => setStockForm({ ...stockForm, group1: e.target.value })}
                      placeholder="Grup 1"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      value={stockForm.group2}
                      onChange={(e) => setStockForm({ ...stockForm, group2: e.target.value })}
                      placeholder="Grup 2"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      value={stockForm.group3}
                      onChange={(e) => setStockForm({ ...stockForm, group3: e.target.value })}
                      placeholder="Grup 3"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
                <SR label="Barkod / Orijinal Barkod">
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={stockForm.barkod}
                      onChange={(e) => setStockForm({ ...stockForm, barkod: e.target.value })}
                      placeholder="Barkod"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      value={stockForm.orjinalBarkod}
                      onChange={(e) => setStockForm({ ...stockForm, orjinalBarkod: e.target.value })}
                      placeholder="Orijinal Barkod"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
                <SR label="KDV % / Maks. İnd. % / Bayi %">
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="number"
                      value={stockForm.kdvOrani}
                      onChange={(e) => setStockForm({ ...stockForm, kdvOrani: Number(e.target.value) })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      type="number"
                      value={stockForm.maxIndirimOrani}
                      onChange={(e) => setStockForm({ ...stockForm, maxIndirimOrani: Number(e.target.value) })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      type="number"
                      value={stockForm.bayiIndirimOrani}
                      onChange={(e) => setStockForm({ ...stockForm, bayiIndirimOrani: Number(e.target.value) })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
                <SR label="Son Alış / Ortalama Alış (₺)">
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      value={stockForm.sonAlisFiyati}
                      onChange={(e) => setStockForm({ ...stockForm, sonAlisFiyati: Number(e.target.value) })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      type="number"
                      value={stockForm.ortalamaAlisFiyati}
                      onChange={(e) => setStockForm({ ...stockForm, ortalamaAlisFiyati: Number(e.target.value) })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
                <SR label="Liste / Depo / Alt Bayi Fiyatı">
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="number"
                      value={stockForm.unitPrice}
                      onChange={(e) => setStockForm({ ...stockForm, unitPrice: Number(e.target.value) })}
                      placeholder="Liste"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      type="number"
                      value={stockForm.depoFiyati}
                      onChange={(e) => setStockForm({ ...stockForm, depoFiyati: Number(e.target.value) })}
                      placeholder="Depo"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      type="number"
                      value={stockForm.altBayiFiyati}
                      onChange={(e) => setStockForm({ ...stockForm, altBayiFiyati: Number(e.target.value) })}
                      placeholder="Alt Bayi"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
                <SR label="Mevcut Miktar / Kritik / Garanti">
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="number"
                      value={stockForm.quantity}
                      onChange={(e) => setStockForm({ ...stockForm, quantity: Number(e.target.value) })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      type="number"
                      value={stockForm.criticalQty}
                      onChange={(e) => setStockForm({ ...stockForm, criticalQty: Number(e.target.value) })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      value={stockForm.garantiSuresi}
                      onChange={(e) => setStockForm({ ...stockForm, garantiSuresi: e.target.value })}
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
                <SR label="Ranza / Raf">
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={stockForm.ranza}
                      onChange={(e) => setStockForm({ ...stockForm, ranza: e.target.value })}
                      placeholder="Ranza"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                    <input
                      value={stockForm.raf}
                      onChange={(e) => setStockForm({ ...stockForm, raf: e.target.value })}
                      placeholder="Raf"
                      className="h-9 w-full rounded border border-slate-300 px-2.5"
                    />
                  </div>
                </SR>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="flex items-center gap-1.5 font-medium">
                  <input
                    type="checkbox"
                    checked={stockForm.serialTracked}
                    onChange={(e) => setStockForm({ ...stockForm, serialTracked: e.target.checked })}
                  />{" "}
                  Seri No Zorunlu
                </label>
                <label className="flex items-center gap-1.5 font-medium">
                  <input
                    type="checkbox"
                    checked={stockForm.altSatisAc}
                    onChange={(e) => setStockForm({ ...stockForm, altSatisAc: e.target.checked })}
                  />{" "}
                  Alt Bayide Müşteri Açılacak
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowStockForm(false)}
                  className="h-9 rounded border border-slate-300 px-3.5 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  className="flex h-9 items-center gap-1 rounded bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-700"
                >
                  <Save className="h-3.5 w-3.5" /> Kaydet
                </button>
              </div>
            </form>
          )}

          <div className="rounded border border-slate-300 bg-white overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  {["Kod", "Stok Adı", "Grup", "Üretici", "Birim", "Seri No", "Miktar", "Liste Fiyatı", "İşlemler"].map((h) => (
                    <th key={h} className="border-b border-slate-200 px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedStocks.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-6 text-center text-slate-400">
                      Henüz stok kartı bulunmamaktadır.
                    </td>
                  </tr>
                ) : (
                  paginatedStocks.map((s) => (
                    <tr key={s.id} className="hover:bg-sky-50/70">
                      <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">{s.code}</td>
                      <td className="px-2.5 py-1.5 font-semibold text-slate-800">{s.name}</td>
                      <td className="px-2.5 py-1.5">{s.group1}</td>
                      <td className="px-2.5 py-1.5">{s.manufacturer || "-"}</td>
                      <td className="px-2.5 py-1.5">{s.unit}</td>
                      <td className="px-2.5 py-1.5">{s.serialTracked ? "Zorunlu" : "Hayır"}</td>
                      <td className={`px-2.5 py-1.5 font-bold ${s.quantity <= s.criticalQty ? "text-rose-600" : "text-emerald-700"}`}>
                        {s.quantity}
                      </td>
                      <td className="px-2.5 py-1.5 font-semibold whitespace-nowrap">
                        {s.unitPrice.toLocaleString("tr-TR")} ₺
                      </td>
                      <td className="px-2.5 py-1.5">
                        <button
                          type="button"
                          onClick={() => deleteStock(s.id)}
                          aria-label={`${s.name} stok kartını sil`}
                          title="Sil"
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {stocks.length > PAGE_SIZE && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span>
                  Toplam {stocks.length} kayıt • Sayfa {currentStockPage} / {stockTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentStockPage <= 1}
                    onClick={() => setStockPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
                  >
                    Önceki
                  </button>
                  <button
                    type="button"
                    disabled={currentStockPage >= stockTotalPages}
                    onClick={() => setStockPage((p) => Math.min(stockTotalPages, p + 1))}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
                  >
                    Sonraki
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === "fisler" && (
        <>
          <form onSubmit={saveVoucher} className="rounded border border-sky-300 bg-white p-3 space-y-2.5 text-xs">
            <div className="font-bold text-[#1b3a5c]">Stok Fişi</div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
              <SR label="Fiş Tipi">
                <select
                  value={voucherForm.fisTipi}
                  onChange={(e) => setVoucherForm({ ...voucherForm, fisTipi: e.target.value as typeof EMPTY_VOUCHER.fisTipi })}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5"
                >
                  <option>Stok GİRİŞ Fişi</option>
                  <option>Stok ÇIKIŞ Fişi</option>
                  <option>Karşı Depoya TRANSFER Fişi</option>
                  <option>Karşı Depodan TRANSFER Fişi</option>
                  <option>İade Giriş Fişi</option>
                </select>
              </SR>
              <SR label="Depo / Karşı Depo">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={voucherForm.depo}
                    onChange={(e) => setVoucherForm({ ...voucherForm, depo: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    value={voucherForm.karsiDepo}
                    onChange={(e) => setVoucherForm({ ...voucherForm, karsiDepo: e.target.value })}
                    placeholder="Karşı Depo"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SR>
              <SR label="Tarih / Vade (Gün)">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="date"
                    value={voucherForm.tarih}
                    onChange={(e) => setVoucherForm({ ...voucherForm, tarih: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    type="number"
                    value={voucherForm.vadeGun}
                    onChange={(e) => setVoucherForm({ ...voucherForm, vadeGun: Number(e.target.value) })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SR>
              <SR label="Firma / Müşteri">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={voucherForm.firmaAdi}
                    onChange={(e) => setVoucherForm({ ...voucherForm, firmaAdi: e.target.value })}
                    placeholder="Firma"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    value={voucherForm.musteriAdi}
                    onChange={(e) => setVoucherForm({ ...voucherForm, musteriAdi: e.target.value })}
                    placeholder="Müşteri"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SR>
              <SR label="İrsaliye No / Tarihi">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={voucherForm.irsaliyeNo}
                    onChange={(e) => setVoucherForm({ ...voucherForm, irsaliyeNo: e.target.value })}
                    placeholder="İrsaliye No"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    type="date"
                    value={voucherForm.irsaliyeTarihi}
                    onChange={(e) => setVoucherForm({ ...voucherForm, irsaliyeTarihi: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SR>
              <SR label="Fatura No / Tarihi">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={voucherForm.faturaNo}
                    onChange={(e) => setVoucherForm({ ...voucherForm, faturaNo: e.target.value })}
                    placeholder="Fatura No"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    type="date"
                    value={voucherForm.faturaTarihi}
                    onChange={(e) => setVoucherForm({ ...voucherForm, faturaTarihi: e.target.value })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SR>
              <SR label="Satış No / Ustası">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={voucherForm.projeNo}
                    onChange={(e) => setVoucherForm({ ...voucherForm, projeNo: e.target.value })}
                    placeholder="Satış No"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    value={voucherForm.ustasi}
                    onChange={(e) => setVoucherForm({ ...voucherForm, ustasi: e.target.value })}
                    placeholder="Ustası"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SR>
              <SR label="Tutar / İskonto (₺)">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    value={voucherForm.tutar}
                    onChange={(e) => setVoucherForm({ ...voucherForm, tutar: Number(e.target.value) })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                  <input
                    type="number"
                    value={voucherForm.iskonto}
                    onChange={(e) => setVoucherForm({ ...voucherForm, iskonto: Number(e.target.value) })}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </SR>
              <SR label="Sevk Adresi">
                <input
                  value={voucherForm.sevkAdresi}
                  onChange={(e) => setVoucherForm({ ...voucherForm, sevkAdresi: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </SR>
              <SR label="Açıklama">
                <input
                  value={voucherForm.aciklama}
                  onChange={(e) => setVoucherForm({ ...voucherForm, aciklama: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </SR>
            </div>

            {/* Stok Fişi Detay Kalem Satırları */}
            <div className="rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-2 py-1.5 text-left">Stok Kodu</th>
                    <th className="px-2 py-1.5 text-left">Stok Adı</th>
                    <th className="px-2 py-1.5 text-left">Seri No</th>
                    <th className="px-2 py-1.5 text-left">Miktar</th>
                    <th className="px-2 py-1.5 text-left">Birim Fiyat</th>
                    <th className="px-2 py-1.5 text-left">İsk. %</th>
                    <th className="px-2 py-1.5 text-left">KDV %</th>
                    <th className="px-2 py-1.5 text-right">Toplam (₺)</th>
                    <th className="px-2 py-1.5">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {voucherLines.map((l) => (
                    <tr key={l.id}>
                      <td className="px-2 py-1 font-mono">{l.stokKodu}</td>
                      <td className="px-2 py-1 font-semibold">{l.stokAdi}</td>
                      <td className="px-2 py-1 font-mono">{l.seriNo || "-"}</td>
                      <td className="px-2 py-1">{l.miktar}</td>
                      <td className="px-2 py-1">{l.birimFiyat.toLocaleString("tr-TR")} ₺</td>
                      <td className="px-2 py-1">%{l.iskontoOrani}</td>
                      <td className="px-2 py-1">%{l.kdvOrani}</td>
                      <td className="px-2 py-1 text-right font-bold">{l.toplamTutar.toLocaleString("tr-TR")}</td>
                      <td className="px-2 py-1">
                        <button
                          type="button"
                          onClick={() =>
                            confirmDelete("Bu fiş satırını silmek istiyor musunuz?", () =>
                              setVoucherLines((prev) => prev.filter((x) => x.id !== l.id))
                            )
                          }
                          aria-label={`${l.stokAdi} satırını sil`}
                          title="Satırı sil"
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-sky-50/40">
                    <td className="p-1">
                      <select
                        value={newLine.stokKodu}
                        onChange={(e) => pickStockLine(e.target.value)}
                        aria-label="Stok kodu seçin"
                        className="h-9 w-28 rounded border border-slate-300 bg-white px-1.5"
                      >
                        <option value="">Stok seç...</option>
                        {stocks.slice(0, 150).map((s) => (
                          <option key={s.id} value={s.code}>
                            {s.code}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1">
                      <input
                        value={newLine.stokAdi}
                        onChange={(e) => setNewLine({ ...newLine, stokAdi: e.target.value })}
                        placeholder="Stok adı"
                        className="h-9 w-full rounded border border-slate-300 bg-white px-2"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        value={newLine.seriNo}
                        onChange={(e) => setNewLine({ ...newLine, seriNo: e.target.value })}
                        placeholder="Seri No"
                        className="h-9 w-24 rounded border border-slate-300 bg-white px-2"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        value={newLine.miktar}
                        onChange={(e) => setNewLine({ ...newLine, miktar: Number(e.target.value) })}
                        className="h-9 w-16 rounded border border-slate-300 bg-white px-1.5"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        value={newLine.birimFiyat}
                        onChange={(e) => setNewLine({ ...newLine, birimFiyat: Number(e.target.value) })}
                        className="h-9 w-24 rounded border border-slate-300 bg-white px-1.5"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        value={newLine.iskontoOrani}
                        onChange={(e) => setNewLine({ ...newLine, iskontoOrani: Number(e.target.value) })}
                        className="h-9 w-14 rounded border border-slate-300 bg-white px-1.5"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        value={newLine.kdvOrani}
                        onChange={(e) => setNewLine({ ...newLine, kdvOrani: Number(e.target.value) })}
                        className="h-9 w-14 rounded border border-slate-300 bg-white px-1.5"
                      />
                    </td>
                    <td className="p-1 text-right font-semibold text-slate-500">Otomatik</td>
                    <td className="p-1">
                      <button
                        type="button"
                        onClick={addVoucherLine}
                        className="h-9 rounded bg-sky-600 px-2.5 text-white font-semibold hover:bg-sky-700"
                      >
                        + Ekle
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1.5 font-medium">
                  <input
                    type="checkbox"
                    checked={voucherForm.kdvHesapla}
                    onChange={(e) => setVoucherForm({ ...voucherForm, kdvHesapla: e.target.checked })}
                  />{" "}
                  KDV Hesapla
                </label>
                <label className="flex items-center gap-1.5 font-medium">
                  <input
                    type="checkbox"
                    checked={voucherForm.cariIsle}
                    onChange={(e) => setVoucherForm({ ...voucherForm, cariIsle: e.target.checked })}
                  />{" "}
                  Cari Hesaba İşle
                </label>
                <span className="font-bold text-sky-900">
                  Genel Toplam: {Math.round(grandTotal).toLocaleString("tr-TR")} ₺
                </span>
              </div>
              <button
                type="submit"
                className="flex h-9 items-center gap-1 rounded bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-700"
              >
                <Save className="h-3.5 w-3.5" /> Fişi Kaydet
              </button>
            </div>
          </form>

          <div className="rounded border border-slate-300 bg-white overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  {["ID", "Fiş Tipi", "Tarih", "Depo", "Firma/Müşteri", "İrsaliye/Fatura", "Açıklama", "Genel Toplam", "İşlemler"].map((h) => (
                    <th key={h} className="border-b border-slate-200 px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedVouchers.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-6 text-center text-slate-400">
                      Henüz stok fişi kaydı bulunmamaktadır.
                    </td>
                  </tr>
                ) : (
                  paginatedVouchers.map((v) => (
                    <tr key={v.id} className="hover:bg-sky-50/70">
                      <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">#{v.id}</td>
                      <td className="px-2.5 py-1.5 font-semibold text-sky-900 whitespace-nowrap">{v.fisTipi}</td>
                      <td className="px-2.5 py-1.5 whitespace-nowrap">{formatDateTR(v.tarih)}</td>
                      <td className="px-2.5 py-1.5">{v.depo}</td>
                      <td className="px-2.5 py-1.5">{v.firmaAdi || v.musteriAdi || "-"}</td>
                      <td className="px-2.5 py-1.5 font-mono">{v.faturaNo || v.irsaliyeNo || "-"}</td>
                      <td className="px-2.5 py-1.5">{v.aciklama || "-"}</td>
                      <td className="px-2.5 py-1.5 font-bold whitespace-nowrap">
                        {v.genelToplam.toLocaleString("tr-TR")} ₺
                      </td>
                      <td className="px-2.5 py-1.5">
                        <button
                          type="button"
                          onClick={() => deleteVoucher(v.id)}
                          aria-label={`#${v.id} stok fişini sil`}
                          title="Sil"
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {vouchers.length > PAGE_SIZE && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span>
                  Toplam {vouchers.length} kayıt • Sayfa {currentVoucherPage} / {voucherTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentVoucherPage <= 1}
                    onClick={() => setVoucherPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
                  >
                    Önceki
                  </button>
                  <button
                    type="button"
                    disabled={currentVoucherPage >= voucherTotalPages}
                    onClick={() => setVoucherPage((p) => Math.min(voucherTotalPages, p + 1))}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
                  >
                    Sonraki
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function SR({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-1 sm:gap-2">
      <label className="sm:col-span-4 sm:text-right font-medium text-slate-600">{label}</label>
      <div className="sm:col-span-8">{children}</div>
    </div>
  );
}

export default function StoklarPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-slate-500">Yükleniyor...</div>}>
      <StoklarContent />
    </Suspense>
  );
}
