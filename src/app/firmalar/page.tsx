"use client";

import React, { useMemo, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { useGasPro } from "@/components/GasProContext";

const PAGE_SIZE = 50;

const EMPTY_COMPANY = {
  aktif: true,
  kod: "",
  unvan: "",
  firmaTipi: "Tedarikçi",
  yetkili: "",
  telefon: "",
  cepTel: "",
  vergiDairesi: "",
  vergiNo: "",
  adres: "",
  aciklama: "",
};

function nextCompanyCode(codes: string[]): string {
  let maxNum = 0;
  for (const code of codes) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `FRM-${String(maxNum + 1).padStart(3, "0")}`;
}

export default function FirmalarPage() {
  const { data, refresh, showToast, confirmDelete } = useGasPro();
  const companies = useMemo(() => data?.companies || [], [data?.companies]);
  const [form, setForm] = useState(EMPTY_COMPANY);
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(companies.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedCompanies = useMemo(
    () => companies.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [companies, currentPage]
  );

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/gaspro/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          kod: form.kod.trim() || nextCompanyCode(companies.map((c) => c.kod)),
        }),
      });
      if (!res.ok) throw new Error("Firma kaydedilemedi");
      setForm(EMPTY_COMPANY);
      await refresh();
      showToast("Firma / Usta kartı kaydedildi.");
    } catch {
      showToast("Firma / Usta kartı kaydedilirken bir hata oluştu.");
    }
  };

  const deleteCompany = (id: number) => {
    confirmDelete("Bu firma / usta kaydını silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/companies?id=${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Firma silinemedi");
        await refresh();
        showToast("Firma kaydı silindi.");
      } catch {
        showToast("Firma kaydı silinirken bir hata oluştu.");
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="rounded border border-slate-300 bg-white px-3 py-2">
        <h1 className="text-sm font-bold text-[#1b3a5c]">Firma / Usta Tanım Formu &amp; Listesi</h1>
        <p className="text-[11px] text-slate-500">Toplam {companies.length} firma / usta kaydı</p>
      </div>

      <form onSubmit={saveCompany} className="rounded border border-sky-300 bg-white p-3 space-y-2.5 text-xs">
        <div className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
          <FRow label="Firma Kodu">
            <input
              value={form.kod}
              onChange={(e) => setForm({ ...form, kod: e.target.value })}
              placeholder="Otomatik"
              className="h-9 w-full rounded border border-slate-300 px-2.5"
            />
          </FRow>
          <FRow label="Firma Tipi">
            <select
              value={form.firmaTipi}
              onChange={(e) => setForm({ ...form, firmaTipi: e.target.value })}
              className="h-9 w-full rounded border border-slate-300 bg-white px-2.5"
            >
              <option>Tedarikçi</option>
              <option>Usta / Taşeron</option>
              <option>Alt Bayi</option>
              <option>Resmi Kurum / SİDAŞ</option>
            </select>
          </FRow>
          <FRow label="Firma Ünvanı *">
            <input
              required
              value={form.unvan}
              onChange={(e) => setForm({ ...form, unvan: e.target.value })}
              className="h-9 w-full rounded border border-slate-300 px-2.5"
            />
          </FRow>
          <FRow label="Yetkili Adı Soyadı">
            <input
              value={form.yetkili}
              onChange={(e) => setForm({ ...form, yetkili: e.target.value })}
              className="h-9 w-full rounded border border-slate-300 px-2.5"
            />
          </FRow>
          <FRow label="Telefon / Cep Tel">
            <div className="grid grid-cols-2 gap-1.5">
              <input
                value={form.telefon}
                onChange={(e) => setForm({ ...form, telefon: e.target.value })}
                placeholder="Telefon"
                className="h-9 w-full rounded border border-slate-300 px-2.5"
              />
              <input
                value={form.cepTel}
                onChange={(e) => setForm({ ...form, cepTel: e.target.value })}
                placeholder="Cep Tel"
                className="h-9 w-full rounded border border-slate-300 px-2.5"
              />
            </div>
          </FRow>
          <FRow label="Vergi Dairesi / No">
            <div className="grid grid-cols-2 gap-1.5">
              <input
                value={form.vergiDairesi}
                onChange={(e) => setForm({ ...form, vergiDairesi: e.target.value })}
                placeholder="Vergi Dairesi"
                className="h-9 w-full rounded border border-slate-300 px-2.5"
              />
              <input
                value={form.vergiNo}
                onChange={(e) => setForm({ ...form, vergiNo: e.target.value })}
                placeholder="Vergi No"
                className="h-9 w-full rounded border border-slate-300 px-2.5"
              />
            </div>
          </FRow>
          <FRow label="Adres">
            <input
              value={form.adres}
              onChange={(e) => setForm({ ...form, adres: e.target.value })}
              className="h-9 w-full rounded border border-slate-300 px-2.5"
            />
          </FRow>
          <FRow label="Açıklama">
            <input
              value={form.aciklama}
              onChange={(e) => setForm({ ...form, aciklama: e.target.value })}
              className="h-9 w-full rounded border border-slate-300 px-2.5"
            />
          </FRow>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="flex h-9 items-center gap-1 rounded bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-700"
          >
            <Save className="h-3.5 w-3.5" /> Firmayı Kaydet
          </button>
        </div>
      </form>

      <div className="rounded border border-slate-300 bg-white overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              {["Kod", "Ünvan", "Tip", "Yetkili", "Cep Tel", "Vergi Dairesi", "Vergi No", "Adres", "İşlemler"].map((h) => (
                <th key={h} className="border-b border-slate-200 px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedCompanies.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-slate-400">
                  Henüz firma veya usta kaydı bulunmamaktadır.
                </td>
              </tr>
            ) : (
              paginatedCompanies.map((c) => (
                <tr key={c.id} className="hover:bg-sky-50/70">
                  <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">{c.kod}</td>
                  <td className="px-2.5 py-1.5 font-semibold text-sky-800">{c.unvan}</td>
                  <td className="px-2.5 py-1.5 whitespace-nowrap">{c.firmaTipi}</td>
                  <td className="px-2.5 py-1.5">{c.yetkili || "-"}</td>
                  <td className="px-2.5 py-1.5 whitespace-nowrap">{c.cepTel || c.telefon || "-"}</td>
                  <td className="px-2.5 py-1.5">{c.vergiDairesi || "-"}</td>
                  <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">{c.vergiNo || "-"}</td>
                  <td className="px-2.5 py-1.5">{c.adres || "-"}</td>
                  <td className="px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => deleteCompany(c.id)}
                      aria-label={`${c.unvan} kaydını sil`}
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
        {companies.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span>
              Toplam {companies.length} kayıt • Sayfa {currentPage} / {totalPages}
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
    </div>
  );
}

function FRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-1 sm:gap-2">
      <label className="sm:col-span-4 sm:text-right font-medium text-slate-600">{label}</label>
      <div className="sm:col-span-8">{children}</div>
    </div>
  );
}
