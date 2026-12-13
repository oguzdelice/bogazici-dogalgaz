"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { useGasPro } from "@/components/GasProContext";

const CATALOG_TITLES: Record<string, string> = {
  // Genel Kataloglar
  firma_tipleri: "Firma Tipleri",
  odeme_cinsleri: "Ödeme Cinsleri",
  bankalar: "Banka Tanımları",
  program_parametreleri: "Program Parametreleri",
  // Müşteri Katalogları
  musteri_kaynaklari: "Müşteri Kaynakları",
  egitim_durumlari: "Eğitim Durumları",
  risk_tipleri: "Risk Tipleri",
  adres_tipleri: "Adres Tipleri",
  ek_alan_etiketleri: "Ek Alan Etiketleri",
  // Prosedür / Satış Katalogları
  satis_kodlari: "Satış Kodları",
  is_adimlari: "İş Adımları",
  tekrar_nedenleri: "İş Adımları Tekrar Nedenleri",
  cihaz_calisma: "Cihaz Çalışma Şekilleri",
  kontrol_baslik: "Kontrol Listesi Başlık",
  kontrol_detay: "Kontrol Listesi Detay",
  // SİDAŞ Bilgi Katalogları (URL tip= anahtarları korunur)
  igdas_proje_kodlari: "SİDAŞ Proje Kodları",
  igdas_kutu_tipleri: "SİDAŞ Servis Kutu Tipleri",
  igdas_basinclari: "SİDAŞ Servis Kutu Basınçları",
  igdas_sayac_tipleri: "SİDAŞ Sayaç Tipleri",
  igdas_kullanim: "SİDAŞ Kullanım Tipleri",
  igdas_tuketim: "SİDAŞ Tüketim",
  // Stok / Sipariş Katalogları
  depolar: "Depo Tanımları",
  ureticiler: "Üretici Tanımları",
  stok_tipleri: "Stok Tipleri",
  stok_gruplari_1: "Stok Grupları-1",
  stok_gruplari_2: "Stok Grupları-2",
  stok_gruplari_3: "Stok Grupları-3",
  stok_birimleri: "Stok Birimleri",
  siparis_tipleri: "Sipariş Tipleri",
  // Kullanıcı / Bölüm Katalogları
  bolumler: "Bölümler",
  kullanicilar: "Kullanıcılar",
  kullanici_tipleri: "Kullanıcı Tipleri",
  // Vade Farkı Katalogları
  vade_cinsleri: "Vade Farkı Cinsleri",
  vade_oranlari: "Vade Farkı Oranları",
  // Maliyet Katalogları
  maliyet_gruplari: "Maliyet Grupları",
  maliyet_kalemleri: "Maliyet Kalemleri",
};

function KataloglarContent() {
  const searchParams = useSearchParams();
  const activeKey = searchParams.get("tip") || "musteri_kaynaklari";
  const { data, refresh, showToast, confirmDelete } = useGasPro();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const items = useMemo(
    () => (data?.catalogs || []).filter((c) => c.catalogKey === activeKey),
    [data?.catalogs, activeKey]
  );

  const title =
    CATALOG_TITLES[activeKey] ||
    activeKey
      .split("_")
      .map((w) => w.charAt(0).toLocaleUpperCase("tr-TR") + w.slice(1))
      .join(" ");

  const addCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const res = await fetch("/api/gaspro/catalogs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          catalogKey: activeKey,
          name: name.trim(),
          description: description.trim(),
          active: true,
        }),
      });
      if (!res.ok) throw new Error("Katalog kaydı eklenemedi");
      setName("");
      setDescription("");
      await refresh();
      showToast(`"${title}" kataloğuna yeni kayıt eklendi.`);
    } catch {
      showToast("Katalog kaydı eklenirken bir hata oluştu.");
    }
  };

  const deleteCatalog = (id: number) => {
    confirmDelete("Bu katalog tanımını silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/catalogs?id=${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Katalog kaydı silinemedi");
        await refresh();
        showToast("Katalog kaydı silindi.");
      } catch {
        showToast("Katalog kaydı silinirken bir hata oluştu.");
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="rounded border border-slate-300 bg-white px-3 py-2">
        <h1 className="text-sm font-bold text-[#1b3a5c]">Katalog Yönetimi — {title}</h1>
        <p className="text-[11px] text-slate-500">Toplam {items.length} tanım</p>
      </div>

      <form onSubmit={addCatalog} className="flex flex-wrap items-end gap-2 rounded border border-slate-300 bg-white p-3 text-xs">
        <div className="flex-1 min-w-[200px]">
          <label className="mb-0.5 block font-medium text-slate-600">Tanım Adı *</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Yeni katalog değeri..."
            className="h-9 w-full rounded border border-slate-300 px-2.5"
          />
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="mb-0.5 block font-medium text-slate-600">Açıklama</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Opsiyonel açıklama..."
            className="h-9 w-full rounded border border-slate-300 px-2.5"
          />
        </div>
        <button
          type="submit"
          className="flex h-9 items-center gap-1 rounded bg-sky-600 px-3.5 font-medium text-white hover:bg-sky-700"
        >
          <Plus className="h-3.5 w-3.5" /> Ekle
        </button>
      </form>

      <div className="rounded border border-slate-300 bg-white overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="border-b border-slate-200 px-2.5 py-2 text-left font-semibold">ID</th>
              <th className="border-b border-slate-200 px-2.5 py-2 text-left font-semibold">Tanım</th>
              <th className="border-b border-slate-200 px-2.5 py-2 text-left font-semibold">Açıklama</th>
              <th className="border-b border-slate-200 px-2.5 py-2 text-left font-semibold">İşlemler</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                  Bu katalogda henüz kayıt yok. Yukarıdan yeni tanım ekleyebilirsiniz.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-sky-50/70">
                  <td className="px-2.5 py-1.5 font-mono text-slate-500">#{item.id}</td>
                  <td className="px-2.5 py-1.5 font-semibold text-slate-800">{item.name}</td>
                  <td className="px-2.5 py-1.5 text-slate-600">{item.description || "-"}</td>
                  <td className="px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => deleteCatalog(item.id)}
                      aria-label={`${item.name} tanımını sil`}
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
      </div>
    </div>
  );
}

export default function KataloglarPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-slate-500">Yükleniyor...</div>}>
      <KataloglarContent />
    </Suspense>
  );
}
