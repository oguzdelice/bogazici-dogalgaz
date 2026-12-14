"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  CreditCard,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useGasPro } from "@/components/GasProContext";
import type { CompanyRecord } from "@/types/gaspro";

const PAGE_SIZE = 50;

type CompanyFilter = "all" | "usta" | "satici" | "diger";

const EMPTY_FORM = {
  id: null as number | null,
  kod: "",
  unvan: "",
  firmaTipi: "Usta",
  yetkili: "",
  telefon: "",
  cepTel: "",
  vergiDairesi: "",
  vergiNo: "",
  adres: "",
  aciklama: "",
};

const PAYMENT_METHODS = ["Peşin", "Havale / EFT", "Kredi Kartı", "Senet"];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function classifyCompanyType(firmaTipi: string): "usta" | "satici" | "diger" {
  const lower = (firmaTipi || "").toLocaleLowerCase("tr-TR");
  if (lower.includes("usta") || lower.includes("taşeron") || lower.includes("taseron")) {
    return "usta";
  }
  if (
    lower.includes("tedarik") ||
    lower.includes("malzeme") ||
    lower.includes("satıcı") ||
    lower.includes("satici")
  ) {
    return "satici";
  }
  return "diger";
}

function getTypeBadgeStyle(firmaTipi: string): string {
  const cat = classifyCompanyType(firmaTipi);
  if (cat === "usta") return "border-amber-300 bg-amber-100/80 text-amber-900";
  if (cat === "satici") return "border-sky-300 bg-sky-100/80 text-sky-900";
  return "border-violet-300 bg-violet-100/80 text-violet-900";
}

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

function nextVoucherNo(fisNos: string[]): string {
  let maxNum = 0;
  for (const code of fisNos) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const year = new Date().getFullYear();
  return `FIS-${year}-${String(maxNum + 1).padStart(3, "0")}`;
}

function FirmalarContent() {
  const searchParams = useSearchParams();
  const araParam = searchParams.get("ara") || "";

  const { data, refresh, showToast, confirmDelete } = useGasPro();
  const companies = useMemo(() => data?.companies || [], [data?.companies]);
  const vouchers = useMemo(() => data?.accountVouchers || [], [data?.accountVouchers]);

  const [query, setQuery] = useState(araParam);
  const [typeFilter, setTypeFilter] = useState<CompanyFilter>("all");
  const [page, setPage] = useState(1);

  // Sync URL ?ara= without setState-in-effect
  const [prevAra, setPrevAra] = useState(araParam);
  if (prevAra !== araParam) {
    setPrevAra(araParam);
    setQuery(araParam);
    setPage(1);
  }

  // Create / Edit Modal
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingCompany, setSavingCompany] = useState(false);

  // Quick Payment Modal
  const [payTarget, setPayTarget] = useState<CompanyRecord | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Peşin");
  const [payDate, setPayDate] = useState(todayIso());
  const [payNote, setPayNote] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  // Close modals on Escape
  useEffect(() => {
    if (!companyModalOpen && !payTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (payTarget) setPayTarget(null);
        else if (companyModalOpen) setCompanyModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [companyModalOpen, payTarget]);

  const filteredCompanies = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    return companies.filter((c) => {
      if (typeFilter !== "all" && classifyCompanyType(c.firmaTipi) !== typeFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [c.kod, c.unvan, c.firmaTipi, c.yetkili, c.telefon, c.cepTel, c.adres]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [companies, query, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCompanies.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedCompanies = useMemo(
    () =>
      filteredCompanies.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filteredCompanies, currentPage]
  );

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setCompanyModalOpen(true);
  };

  const openEditModal = (c: CompanyRecord) => {
    setForm({
      id: c.id,
      kod: c.kod || "",
      unvan: c.unvan || "",
      firmaTipi: c.firmaTipi || "Usta",
      yetkili: c.yetkili || "",
      telefon: c.telefon || "",
      cepTel: c.cepTel || "",
      vergiDairesi: c.vergiDairesi || "",
      vergiNo: c.vergiNo || "",
      adres: c.adres || "",
      aciklama: c.aciklama || "",
    });
    setCompanyModalOpen(true);
  };

  const openPayModal = (c: CompanyRecord) => {
    setPayTarget(c);
    setPayAmount("");
    setPayMethod("Peşin");
    setPayDate(todayIso());
    setPayNote(
      classifyCompanyType(c.firmaTipi) === "usta"
        ? `${c.unvan} usta hakediş ödemesi`
        : `${c.unvan} firma ödemesi`
    );
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.unvan.trim()) {
      showToast("Ünvan alanı zorunludur.");
      return;
    }

    setSavingCompany(true);
    try {
      const isEdit = form.id !== null;
      const payload = {
        ...(isEdit ? { id: form.id } : { aktif: true }),
        kod: form.kod.trim() || nextCompanyCode(companies.map((c) => c.kod)),
        unvan: form.unvan.trim(),
        firmaTipi: form.firmaTipi,
        yetkili: form.yetkili.trim(),
        telefon: form.telefon.trim(),
        cepTel: form.cepTel.trim(),
        vergiDairesi: form.vergiDairesi.trim(),
        vergiNo: form.vergiNo.trim(),
        adres: form.adres.trim(),
        aciklama: form.aciklama.trim(),
      };

      const res = await fetch("/api/gaspro/companies", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Kayıt başarısız");

      setCompanyModalOpen(false);
      setForm(EMPTY_FORM);
      await refresh();
      showToast(isEdit ? "Usta / Firma bilgileri güncellendi." : "Yeni Usta / Firma eklendi.");
    } catch {
      showToast("Kayıt sırasında bir hata oluştu.");
    } finally {
      setSavingCompany(false);
    }
  };

  const handleDeleteCompany = (c: CompanyRecord) => {
    confirmDelete(`"${c.unvan}" kaydını silmek istediğinize emin misiniz?`, async () => {
      try {
        const res = await fetch(`/api/gaspro/companies?id=${c.id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Silinemedi");
        await refresh();
        showToast("Usta / Firma kaydı silindi.");
      } catch {
        showToast("Kayıt silinirken bir hata oluştu.");
      }
    });
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const numericAmount = Number(payAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast("Lütfen geçerli bir ödeme tutarı giriniz.");
      return;
    }

    setSavingPayment(true);
    try {
      const isUsta = classifyCompanyType(payTarget.firmaTipi) === "usta";
      const isCash = payMethod === "Peşin";
      const res = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: isUsta ? "Usta Hakedişi Ödemesi" : "Ödeme Fişi",
          fisNo: nextVoucherNo(vouchers.map((v) => v.fisNo)),
          fisTarihi: payDate || todayIso(),
          borcluHesapKodu: "320.01",
          borcluHesapAdi: payTarget.unvan,
          alacakliHesapKodu: isCash ? "100.01" : "102.01",
          alacakliHesapAdi: isCash ? "Merkez TL Kasası" : "Banka Hesabı",
          firmaAdi: payTarget.unvan,
          musteriAdi: "",
          odemeCinsi: payMethod,
          tutar: numericAmount,
          kdvTutari: 0,
          toplamTutar: numericAmount,
          aciklama: payNote.trim(),
        }),
      });
      if (!res.ok) throw new Error("Ödeme kaydedilemedi");
      setPayTarget(null);
      await refresh();
      showToast(`${payTarget.unvan} için ödeme kaydedildi.`);
    } catch {
      showToast("Ödeme kaydedilirken bir hata oluştu.");
    } finally {
      setSavingPayment(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-violet-100 border-l-4 border-l-violet-600 bg-gradient-to-r from-violet-50/80 to-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-sm">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Ustalar &amp; Firmalar
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Toplam <strong className="text-violet-700">{companies.length}</strong> kayıt •{" "}
              <strong className="text-violet-700">{filteredCompanies.length}</strong> gösteriliyor
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-violet-700"
        >
          <Plus className="h-4 w-4" />+ Yeni Usta / Firma
        </button>
      </div>

      {/* Main Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        {/* Search & Type Filter Bar */}
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Ünvan, yetkili, telefon veya adres ara..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: "all",
                  label: "Tümü",
                  activeCls: "border-violet-600 bg-violet-600 text-white shadow-xs",
                  idleCls: "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100",
                },
                {
                  id: "usta",
                  label: "Usta",
                  activeCls: "border-amber-500 bg-amber-500 text-white shadow-xs",
                  idleCls: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
                },
                {
                  id: "satici",
                  label: "Malzeme Satıcısı",
                  activeCls: "border-sky-600 bg-sky-600 text-white shadow-xs",
                  idleCls: "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100",
                },
                {
                  id: "diger",
                  label: "Diğer",
                  activeCls: "border-fuchsia-600 bg-fuchsia-600 text-white shadow-xs",
                  idleCls: "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800 hover:bg-fuchsia-100",
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTypeFilter(tab.id as CompanyFilter);
                  setPage(1);
                }}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  typeFilter === tab.id ? tab.activeCls : tab.idleCls
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-100/90 text-left text-xs font-semibold text-slate-600">
                <th className="px-5 py-3">Ünvan</th>
                <th className="px-4 py-3 whitespace-nowrap">Tip</th>
                <th className="px-4 py-3 whitespace-nowrap">Yetkili</th>
                <th className="px-4 py-3 whitespace-nowrap">Telefon</th>
                <th className="px-4 py-3">Adres</th>
                <th className="px-5 py-3 text-right whitespace-nowrap">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedCompanies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                    Kriterlere uygun usta veya firma bulunamadı.
                  </td>
                </tr>
              ) : (
                paginatedCompanies.map((c) => {
                  const phone = c.cepTel || c.telefon || "-";
                  return (
                    <tr key={c.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">{c.unvan}</div>
                        {c.kod && <div className="text-xs font-mono text-slate-400">{c.kod}</div>}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getTypeBadgeStyle(
                            c.firmaTipi
                          )}`}
                        >
                          {c.firmaTipi || "Diğer"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                        {c.yetkili || "-"}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                        {phone !== "-" ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {phone}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 max-w-xs truncate" title={c.adres}>
                        {c.adres || "-"}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPayModal(c)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Ödeme Yap
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            aria-label={`${c.unvan} kaydını düzenle`}
                            title="Düzenle"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-600"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCompany(c)}
                            aria-label={`${c.unvan} kaydını sil`}
                            title="Sil"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredCompanies.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-200/80 bg-slate-50/70 px-5 py-3 text-sm text-slate-600 sm:px-6">
            <span>
              Toplam <strong>{filteredCompanies.length}</strong> kayıt • Sayfa {currentPage} /{" "}
              {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Önceki
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Sonraki
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CREATE / EDIT COMPANY MODAL */}
      {companyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setCompanyModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {form.id !== null ? "Usta / Firma Düzenle" : "Yeni Usta / Firma"}
                </h2>
                <p className="text-xs text-slate-500">
                  Temel iletişim ve tip bilgilerini girin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompanyModalOpen(false)}
                aria-label="Modalı kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCompany} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Ünvan / Ad Soyad *
                </label>
                <input
                  required
                  value={form.unvan}
                  onChange={(e) => setForm((prev) => ({ ...prev, unvan: e.target.value }))}
                  placeholder="Örn: Ahmet Yılmaz Tesisat veya ABC Isı Ltd."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Tip</label>
                  <select
                    value={form.firmaTipi}
                    onChange={(e) => setForm((prev) => ({ ...prev, firmaTipi: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                  >
                    <option value="Usta">Usta</option>
                    <option value="Malzeme Satıcısı">Malzeme Satıcısı</option>
                    <option value="Alt Bayi">Alt Bayi</option>
                    <option value="Diğer">Diğer</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Yetkili
                  </label>
                  <input
                    value={form.yetkili}
                    onChange={(e) => setForm((prev) => ({ ...prev, yetkili: e.target.value }))}
                    placeholder="İlgili kişi"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Cep Telefonu
                  </label>
                  <input
                    value={form.cepTel}
                    onChange={(e) => setForm((prev) => ({ ...prev, cepTel: e.target.value }))}
                    placeholder="05XX XXX XX XX"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Sabit Telefon
                  </label>
                  <input
                    value={form.telefon}
                    onChange={(e) => setForm((prev) => ({ ...prev, telefon: e.target.value }))}
                    placeholder="0346 XXX XX XX"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Adres</label>
                <input
                  value={form.adres}
                  onChange={(e) => setForm((prev) => ({ ...prev, adres: e.target.value }))}
                  placeholder="Mahalle, cadde veya işyeri adresi"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Not / Açıklama
                </label>
                <input
                  value={form.aciklama}
                  onChange={(e) => setForm((prev) => ({ ...prev, aciklama: e.target.value }))}
                  placeholder="Opsiyonel not..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCompanyModalOpen(false)}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={savingCompany}
                  className="h-10 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
                >
                  {savingCompany ? "Kaydediliyor..." : form.id !== null ? "Güncelle" : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK PAYMENT MODAL */}
      {payTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setPayTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Ödeme Yap</h2>
                <p className="text-xs text-slate-500">{payTarget.unvan}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                aria-label="Ödeme modalını kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Ödeme Yöntemi
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tarih
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Tutar (₺) *
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="any"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="0,00"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Açıklama
                </label>
                <input
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Ödeme açıklaması..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPayTarget(null)}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={savingPayment}
                  className="h-10 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  {savingPayment ? "Kaydediliyor..." : "Ödemeyi Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FirmalarPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Ustalar ve firmalar yükleniyor...
        </div>
      }
    >
      <FirmalarContent />
    </Suspense>
  );
}
