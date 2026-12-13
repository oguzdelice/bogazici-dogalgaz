"use client";

import React, { useEffect, useState } from "react";
import { Calculator, Plus, Save, Trash2, X } from "lucide-react";
import { SALE_STAGES } from "@/lib/gaspro-menus";
import { useGasPro } from "@/components/GasProContext";
import type { Sale, SaleMaterialRow, SalePaymentRow, SaleStepRow } from "@/types/gaspro";

function formatDateTR(val?: string | null): string {
  if (!val) return "-";
  const trimmed = val.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return trimmed;
}

function defaultSteps(sale: Sale): SaleStepRow[] {
  if (sale.steps && sale.steps.length > 0) return sale.steps;
  return SALE_STAGES.map((st, idx) => ({
    id: idx + 1,
    isTanimi: st.label,
    sorumluBolum: idx === 0 || idx === 5 ? "Muhasebe" : idx === 1 ? "Depo" : "Proje / SİDAŞ",
    isiYapan: sale.ustasi || sale.salesperson || "Yönetici",
    tarih: st.stageKey === sale.stageCode ? sale.saleDate : "",
    terminTarihi: "",
    tamamlandi: false,
  }));
}

export function SaleDetailDrawer({
  sale,
  onClose,
}: {
  sale: Sale;
  onClose: () => void;
}) {
  const { data, refresh, showToast, confirmDelete } = useGasPro();
  const [tab, setTab] = useState<"prosedur" | "malzemeler" | "odemeler">("prosedur");
  const [saving, setSaving] = useState(false);

  // 1. Prosedür / SİDAŞ İş Adımları
  const [steps, setSteps] = useState<SaleStepRow[]>(() => defaultSteps(sale));

  // 2. Malzemeler & Fatura
  const [faturaNo, setFaturaNo] = useState(sale.faturaNo || "");
  const [faturaTarihi, setFaturaTarihi] = useState(sale.faturaTarihi || "");
  const [fiiliSevkTarihi, setFiiliSevkTarihi] = useState(sale.fiiliSevkTarihi || "");
  const [materials, setMaterials] = useState<SaleMaterialRow[]>(sale.materials || []);
  const [newMat, setNewMat] = useState(() => ({
    stokKodu: "",
    adi: "",
    ozellikleri: "",
    miktar: 1,
    sevkTarihi: new Date().toISOString().slice(0, 10),
    seriNo: "",
    konumu: "Mutfak",
    tutari: 0,
  }));

  // 3. Ödeme Planı / Taksitlendirme
  const [payments, setPayments] = useState<SalePaymentRow[]>(sale.payments || []);
  const [pesinatTarihi, setPesinatTarihi] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [ilkVade, setIlkVade] = useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [taksitSayisi, setTaksitSayisi] = useState(sale.taksitSayisi || 6);
  const [pesinatTutar, setPesinatTutar] = useState(sale.paidAmount || 0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const stocks = data?.stocks || [];

  const matSubtotal = materials.reduce((s, m) => s + m.miktar * m.tutari, 0);
  const matKdv = matSubtotal * 0.2;
  const matGrand = matSubtotal + matKdv;
  const payTotal = payments.reduce((s, p) => s + p.tutar, 0);

  const selectStockForMat = (code: string) => {
    const found = stocks.find((s) => s.code === code);
    if (!found) {
      setNewMat((p) => ({ ...p, stokKodu: code }));
      return;
    }
    setNewMat((p) => ({
      ...p,
      stokKodu: found.code,
      adi: found.name,
      ozellikleri: found.ozellik || found.group1 || "",
      tutari: found.unitPrice,
    }));
  };

  const addMaterial = () => {
    if (!newMat.adi.trim()) {
      showToast("Malzeme adı girin.");
      return;
    }
    setMaterials((prev) => [...prev, { ...newMat, id: Date.now() }]);
    setNewMat({
      stokKodu: "",
      adi: "",
      ozellikleri: "",
      miktar: 1,
      sevkTarihi: new Date().toISOString().slice(0, 10),
      seriNo: "",
      konumu: "Mutfak",
      tutari: 0,
    });
  };

  const generateInstallments = () => {
    const rows: SalePaymentRow[] = [];
    const baseTotal = sale.totalAmount > 0 ? sale.totalAmount : matGrand;
    const nowId = Date.now();
    if (pesinatTutar > 0) {
      rows.push({
        id: nowId,
        vade: pesinatTarihi,
        tutar: Math.round(pesinatTutar),
        belgeNo: "PEŞİNAT",
        aciklama: "Sözleşme peşinatı",
        cins: "Nakit",
      });
    }
    const remaining = Math.max(0, baseTotal - pesinatTutar);
    const count = Math.max(1, taksitSayisi);
    const perInst = Math.round(remaining / count);
    const startDt = new Date(ilkVade || nowId);
    for (let i = 0; i < count; i++) {
      const d = new Date(startDt);
      d.setMonth(d.getMonth() + i);
      rows.push({
        id: nowId + i + 1,
        vade: d.toISOString().slice(0, 10),
        tutar: perInst,
        belgeNo: `TKS-${i + 1}`,
        aciklama: `${i + 1}. Taksit`,
        cins: "Senet",
      });
    }
    setPayments(rows);
    showToast(`${rows.length} satırlık ödeme planı oluşturuldu.`);
  };

  const saveAllDetails = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/gaspro/sales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: sale.id,
          faturaNo,
          faturaTarihi,
          fiiliSevkTarihi,
          steps,
          materials,
          payments,
          deviceSerialNo:
            materials.find((m) => m.seriNo.trim() !== "")?.seriNo || sale.deviceSerialNo,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Satış detayları kaydedilemedi.");
      }
      await refresh();
      showToast(`${sale.saleNo} satış detayları kaydedildi.`);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Satış detayları kaydedilirken hata oluştu."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-detail-drawer-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-sky-50 px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="sale-detail-drawer-title"
              className="text-base font-bold text-slate-900"
            >
              Satış / Proje Detay Kartı — {sale.saleNo} ({sale.customerName})
            </h2>
            <div className="text-xs text-slate-500">
              Tutar: <strong>{sale.totalAmount.toLocaleString("tr-TR")} ₺</strong> • Ödenen:{" "}
              <strong>{sale.paidAmount.toLocaleString("tr-TR")} ₺</strong> • Kalan:{" "}
              <strong className="text-rose-700">
                {(sale.totalAmount - sale.paidAmount).toLocaleString("tr-TR")} ₺
              </strong>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={saveAllDetails}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" /> {saving ? "Kaydediliyor..." : "Detayları Kaydet"}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Detay kartını kapat"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 3 Sub-Tabs */}
        <div className="flex overflow-x-auto border-b border-slate-200 bg-slate-50 px-5 pt-2 gap-2 text-sm font-semibold">
          {(
            [
              ["prosedur", "1. Prosedür / SİDAŞ İş Adımları"],
              ["malzemeler", `2. Malzemeler & Fatura (${materials.length})`],
              ["odemeler", `3. Ödeme Planı / Taksitler (${payments.length})`],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`whitespace-nowrap rounded-t-xl px-4 py-2 transition-colors ${
                tab === k
                  ? "border border-b-0 border-slate-200 bg-white text-sky-700"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
          {/* TAB 1: PROSEDÜR / SİDAŞ İŞ ADIMLARI */}
          {tab === "prosedur" && (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">İş Tanımı</th>
                    <th className="px-3 py-2.5">Sorumlu Bölüm</th>
                    <th className="px-3 py-2.5">İşi Yapan</th>
                    <th className="px-3 py-2.5">Tarih</th>
                    <th className="px-3 py-2.5">Termin Tarihi</th>
                    <th className="px-3 py-2.5 text-center">Tamamlandı</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {steps.map((st, i) => (
                    <tr key={st.id} className={st.tamamlandi ? "bg-emerald-50/40" : ""}>
                      <td className="px-3 py-2 font-semibold text-slate-800">{st.isTanimi}</td>
                      <td className="px-3 py-2">
                        <input
                          aria-label={`${st.isTanimi} sorumlu bölüm`}
                          value={st.sorumluBolum}
                          onChange={(e) => {
                            const next = [...steps];
                            next[i] = { ...st, sorumluBolum: e.target.value };
                            setSteps(next);
                          }}
                          className="h-8 w-32 rounded-lg border border-slate-200 px-2 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          aria-label={`${st.isTanimi} işi yapan`}
                          value={st.isiYapan}
                          onChange={(e) => {
                            const next = [...steps];
                            next[i] = { ...st, isiYapan: e.target.value };
                            setSteps(next);
                          }}
                          className="h-8 w-32 rounded-lg border border-slate-200 px-2 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="date"
                          aria-label={`${st.isTanimi} tarihi`}
                          value={st.tarih}
                          onChange={(e) => {
                            const next = [...steps];
                            next[i] = { ...st, tarih: e.target.value };
                            setSteps(next);
                          }}
                          className="h-8 rounded-lg border border-slate-200 px-2 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="date"
                          aria-label={`${st.isTanimi} termin tarihi`}
                          value={st.terminTarihi}
                          onChange={(e) => {
                            const next = [...steps];
                            next[i] = { ...st, terminTarihi: e.target.value };
                            setSteps(next);
                          }}
                          className="h-8 rounded-lg border border-slate-200 px-2 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${st.isTanimi} tamamlandı`}
                          checked={st.tamamlandi}
                          onChange={(e) => {
                            const next = [...steps];
                            next[i] = {
                              ...st,
                              tamamlandi: e.target.checked,
                              tarih:
                                e.target.checked && !st.tarih
                                  ? new Date().toISOString().slice(0, 10)
                                  : st.tarih,
                            };
                            setSteps(next);
                          }}
                          className="h-4 w-4 accent-emerald-600"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 2: MALZEMELER & FATURA */}
          {tab === "malzemeler" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Fatura No</label>
                  <input value={faturaNo} onChange={(e) => setFaturaNo(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Fatura Tarihi</label>
                  <input type="date" value={faturaTarihi} onChange={(e) => setFaturaTarihi(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Fiili Sevk Tarihi</label>
                  <input type="date" value={fiiliSevkTarihi} onChange={(e) => setFiiliSevkTarihi(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5" />
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-500">
                    <tr>
                      <th className="px-2.5 py-2">Stok Kodu</th>
                      <th className="px-2.5 py-2">Adı</th>
                      <th className="px-2.5 py-2">Miktar</th>
                      <th className="px-2.5 py-2">Sevk Tarihi</th>
                      <th className="px-2.5 py-2">Seri No</th>
                      <th className="px-2.5 py-2">Konumu</th>
                      <th className="px-2.5 py-2 text-right">Birim / Tutar (₺)</th>
                      <th className="px-2.5 py-2">Sil</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {materials.map((m) => (
                      <tr key={m.id}>
                        <td className="px-2.5 py-2 font-mono">{m.stokKodu}</td>
                        <td className="px-2.5 py-2 font-semibold">{m.adi}</td>
                        <td className="px-2.5 py-2">{m.miktar}</td>
                        <td className="px-2.5 py-2">{formatDateTR(m.sevkTarihi)}</td>
                        <td className="px-2.5 py-2 font-mono">{m.seriNo || "-"}</td>
                        <td className="px-2.5 py-2">{m.konumu}</td>
                        <td className="px-2.5 py-2 text-right font-bold">
                          {(m.miktar * m.tutari).toLocaleString("tr-TR")}
                        </td>
                        <td className="px-2.5 py-2">
                          <button
                            type="button"
                            aria-label={`${m.adi} malzemesini sil`}
                            onClick={() =>
                              confirmDelete("Bu malzeme satırını silmek istiyor musunuz?", () =>
                                setMaterials((prev) => prev.filter((x) => x.id !== m.id))
                              )
                            }
                            className="text-rose-600 hover:bg-rose-50 rounded p-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-sky-50/40">
                      <td className="p-1.5">
                        <select
                          aria-label="Stok seçimi"
                          value={newMat.stokKodu}
                          onChange={(e) => selectStockForMat(e.target.value)}
                          className="h-8 w-28 rounded border border-slate-300 bg-white px-1"
                        >
                          <option value="">Stok seç...</option>
                          {stocks.slice(0, 120).map((s) => (
                            <option key={s.id} value={s.code}>
                              {s.code}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1.5">
                        <input aria-label="Malzeme adı" value={newMat.adi} onChange={(e) => setNewMat({ ...newMat, adi: e.target.value })} placeholder="Malzeme adı" className="h-8 w-full rounded border border-slate-300 bg-white px-2" />
                      </td>
                      <td className="p-1.5">
                        <input aria-label="Miktar" type="number" value={newMat.miktar} onChange={(e) => setNewMat({ ...newMat, miktar: Number(e.target.value) })} className="h-8 w-14 rounded border border-slate-300 bg-white px-1.5" />
                      </td>
                      <td className="p-1.5">
                        <input aria-label="Sevk tarihi" type="date" value={newMat.sevkTarihi} onChange={(e) => setNewMat({ ...newMat, sevkTarihi: e.target.value })} className="h-8 rounded border border-slate-300 bg-white px-1" />
                      </td>
                      <td className="p-1.5">
                        <input aria-label="Seri No" value={newMat.seriNo} onChange={(e) => setNewMat({ ...newMat, seriNo: e.target.value })} placeholder="Seri No" className="h-8 w-24 rounded border border-slate-300 bg-white px-1.5" />
                      </td>
                      <td className="p-1.5">
                        <input aria-label="Konumu" value={newMat.konumu} onChange={(e) => setNewMat({ ...newMat, konumu: e.target.value })} className="h-8 w-20 rounded border border-slate-300 bg-white px-1.5" />
                      </td>
                      <td className="p-1.5">
                        <input aria-label="Birim tutar" type="number" value={newMat.tutari} onChange={(e) => setNewMat({ ...newMat, tutari: Number(e.target.value) })} className="h-8 w-24 rounded border border-slate-300 bg-white px-1.5 text-right" />
                      </td>
                      <td className="p-1.5">
                        <button type="button" onClick={addMaterial} className="inline-flex items-center gap-0.5 rounded bg-sky-600 px-2.5 py-1.5 font-semibold text-white">
                          <Plus className="h-3.5 w-3.5" /> Ekle
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap justify-end gap-6 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-800">
                <span>Toplam Satış Bedeli: {Math.round(matSubtotal).toLocaleString("tr-TR")} ₺</span>
                <span>KDV (%20): {Math.round(matKdv).toLocaleString("tr-TR")} ₺</span>
                <span className="text-sky-800">TOPLAM: {Math.round(matGrand).toLocaleString("tr-TR")} ₺</span>
              </div>
            </div>
          )}

          {/* TAB 3: ÖDEME PLANI / TAKSİTLENDİRME */}
          {tab === "odemeler" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-5 items-end">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Peşinat (₺)</label>
                  <input type="number" value={pesinatTutar} onChange={(e) => setPesinatTutar(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Peşinat Tarihi</label>
                  <input type="date" value={pesinatTarihi} onChange={(e) => setPesinatTarihi(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">İlk Vade Tarihi</label>
                  <input type="date" value={ilkVade} onChange={(e) => setIlkVade(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Taksit Sayısı</label>
                  <input type="number" min={1} max={36} value={taksitSayisi} onChange={(e) => setTaksitSayisi(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5" />
                </div>
                <button
                  type="button"
                  onClick={generateInstallments}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Calculator className="h-4 w-4" /> Taksitleri Oluştur
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Vade</th>
                      <th className="px-3 py-2">Cins</th>
                      <th className="px-3 py-2">Belge No</th>
                      <th className="px-3 py-2">Belge Açıklaması</th>
                      <th className="px-3 py-2 text-right">Tutar (₺)</th>
                      <th className="px-3 py-2">Sil</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                          Henüz taksit satırı yok. Yukarıdan &ldquo;Taksitleri Oluştur&rdquo; butonuna tıklayın.
                        </td>
                      </tr>
                    ) : (
                      payments.map((p, idx) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2">
                            <input
                              type="date"
                              aria-label={`${p.belgeNo || idx + 1} vade tarihi`}
                              value={p.vade}
                              onChange={(e) => {
                                const next = [...payments];
                                next[idx] = { ...p, vade: e.target.value };
                                setPayments(next);
                              }}
                              className="h-7 rounded border border-slate-200 px-1.5"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              aria-label={`${p.belgeNo || idx + 1} ödeme cinsi`}
                              value={p.cins}
                              onChange={(e) => {
                                const next = [...payments];
                                next[idx] = { ...p, cins: e.target.value };
                                setPayments(next);
                              }}
                              className="h-7 rounded border border-slate-200 px-1.5"
                            >
                              <option>Nakit</option>
                              <option>Senet</option>
                              <option>Kredi Kartı</option>
                              <option>Çek</option>
                              <option>Havale / EFT</option>
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              aria-label="Belge no"
                              value={p.belgeNo}
                              onChange={(e) => {
                                const next = [...payments];
                                next[idx] = { ...p, belgeNo: e.target.value };
                                setPayments(next);
                              }}
                              className="h-7 w-24 rounded border border-slate-200 px-1.5"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              aria-label="Belge açıklaması"
                              value={p.aciklama}
                              onChange={(e) => {
                                const next = [...payments];
                                next[idx] = { ...p, aciklama: e.target.value };
                                setPayments(next);
                              }}
                              className="h-7 w-full rounded border border-slate-200 px-1.5"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              aria-label="Ödeme tutarı"
                              value={p.tutar}
                              onChange={(e) => {
                                const next = [...payments];
                                next[idx] = { ...p, tutar: Number(e.target.value) };
                                setPayments(next);
                              }}
                              className="h-7 w-24 rounded border border-slate-200 px-1.5 text-right font-bold"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              aria-label={`${p.belgeNo || "Ödeme"} satırını sil`}
                              onClick={() =>
                                confirmDelete("Bu ödeme satırını silmek istiyor musunuz?", () =>
                                  setPayments((prev) => prev.filter((x) => x.id !== p.id))
                                )
                              }
                              className="text-rose-600 hover:bg-rose-50 rounded p-1"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-sky-900">
                Toplam Ödeme Planı: {Math.round(payTotal).toLocaleString("tr-TR")} ₺
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
