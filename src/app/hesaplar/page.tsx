"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileSpreadsheet, FileText, Plus, Save, Trash2, X } from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import type { AccountItem } from "@/types/gaspro";

const PAGE_SIZE = 50;

const EMPTY_VOUCHER = {
  fisTuru: "Tahsilat Fişi",
  fisNo: "",
  fisTarihi: new Date().toISOString().slice(0, 10),
  makbuzNo: "",
  belgeNo: "",
  belgeTarihi: "",
  borcluHesapKodu: "100.01",
  borcluHesapAdi: "Merkez TL Kasası",
  alacakliHesapKodu: "120.01.001",
  alacakliHesapAdi: "",
  musteriAdi: "",
  firmaAdi: "",
  satisNo: "",
  odemeCinsi: "Nakit",
  banka: "",
  senetSubesi: "",
  vade: "",
  bankayaVerilmesin: false,
  dovizli: false,
  dovizCinsi: "TRY",
  dovizKuru: 1,
  tutar: 0,
  kdvTutari: 0,
  aciklama: "",
};

function formatDateTR(val?: string): string {
  if (!val) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return val;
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
  return `FIS-2026-${String(maxNum + 1).padStart(3, "0")}`;
}

function HesaplarContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const fisParam = searchParams.get("fis");

  const { data, refresh, showToast, confirmDelete } = useGasPro();
  const [activeTab, setActiveTab] = useState<"plan" | "tahsilat" | "mahsup">(
    tabParam === "tahsilat" ? "tahsilat" : tabParam === "mahsup" ? "mahsup" : "plan"
  );

  // Account plan form
  const [showAccForm, setShowAccForm] = useState(false);
  const [ledgerAccount, setLedgerAccount] = useState<AccountItem | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<"Kasa" | "Banka" | "Müşteri" | "Firma/Usta" | "Gider" | "Gelir">("Müşteri");
  const [maliyetGrubu, setMaliyetGrubu] = useState("");
  const [debit, setDebit] = useState("0");
  const [credit, setCredit] = useState("0");

  // Voucher form & pagination
  const [voucher, setVoucher] = useState(EMPTY_VOUCHER);
  const [accPage, setAccPage] = useState(1);
  const [voucherPage, setVoucherPage] = useState(1);

  // Sync URL query params cleanly during render without setState-in-effect
  const urlKey = `${tabParam ?? ""}|${fisParam ?? ""}`;
  const [prevUrlKey, setPrevUrlKey] = useState(urlKey);
  if (prevUrlKey !== urlKey) {
    setPrevUrlKey(urlKey);
    setActiveTab(
      tabParam === "tahsilat" ? "tahsilat" : tabParam === "mahsup" ? "mahsup" : "plan"
    );
    if (fisParam) {
      setVoucher((prev) => ({ ...prev, fisTuru: fisParam }));
    }
  }

  // Close Cari Ekstre modal on Escape key
  useEffect(() => {
    if (!ledgerAccount) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLedgerAccount(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ledgerAccount]);

  const accounts = useMemo(() => data?.accounts || [], [data?.accounts]);
  const vouchers = useMemo(() => data?.accountVouchers || [], [data?.accountVouchers]);

  const totalDebit = useMemo(() => accounts.reduce((sum, a) => sum + a.debit, 0), [accounts]);
  const totalCredit = useMemo(() => accounts.reduce((sum, a) => sum + a.credit, 0), [accounts]);

  const accTotalPages = Math.max(1, Math.ceil(accounts.length / PAGE_SIZE));
  const currentAccPage = Math.min(accPage, accTotalPages);
  const paginatedAccounts = useMemo(
    () => accounts.slice((currentAccPage - 1) * PAGE_SIZE, currentAccPage * PAGE_SIZE),
    [accounts, currentAccPage]
  );

  const voucherTotalPages = Math.max(1, Math.ceil(vouchers.length / PAGE_SIZE));
  const currentVoucherPage = Math.min(voucherPage, voucherTotalPages);
  const paginatedVouchers = useMemo(
    () => vouchers.slice((currentVoucherPage - 1) * PAGE_SIZE, currentVoucherPage * PAGE_SIZE),
    [vouchers, currentVoucherPage]
  );

  const matchedLedgerVouchers = useMemo(() => {
    if (!ledgerAccount) return [];
    const accName = ledgerAccount.name.trim().toLowerCase();
    return vouchers.filter(
      (v) =>
        (accName && (v.musteriAdi || "").toLowerCase().includes(accName)) ||
        (accName && (v.firmaAdi || "").toLowerCase().includes(accName)) ||
        (v.borcluHesapKodu || "") === ledgerAccount.code ||
        (v.alacakliHesapKodu || "") === ledgerAccount.code
    );
  }, [ledgerAccount, vouchers]);

  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/gaspro/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aktif: true,
          code,
          name,
          type,
          maliyetGrubu,
          debit: Number(debit) || 0,
          credit: Number(credit) || 0,
          currency: "TRY",
        }),
      });
      if (!res.ok) throw new Error("Hesap kaydedilemedi");
      setCode("");
      setName("");
      setMaliyetGrubu("");
      setDebit("0");
      setCredit("0");
      setShowAccForm(false);
      await refresh();
      showToast("Hesap tanımı kaydedildi.");
    } catch {
      showToast("Hesap tanımı kaydedilirken bir hata oluştu.");
    }
  };

  const saveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...voucher,
          fisNo: voucher.fisNo.trim() || nextVoucherNo(vouchers.map((v) => v.fisNo)),
          toplamTutar: voucher.tutar + voucher.kdvTutari,
        }),
      });
      if (!res.ok) throw new Error("Fiş kaydedilemedi");
      setVoucher({ ...EMPTY_VOUCHER, fisTuru: voucher.fisTuru });
      await refresh();
      showToast(`${voucher.fisTuru} kaydedildi.`);
    } catch {
      showToast("Muhasebe fişi kaydedilirken bir hata oluştu.");
    }
  };

  const deleteAccount = (id: number) => {
    confirmDelete("Bu hesap planı kaydını silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/accounts?id=${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Hesap silinemedi");
        await refresh();
        showToast("Hesap kaydı silindi.");
      } catch {
        showToast("Hesap kaydı silinirken bir hata oluştu.");
      }
    });
  };

  const deleteVoucher = (id: number) => {
    confirmDelete("Bu muhasebe fişini silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/accountVouchers?id=${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Fiş silinemedi");
        await refresh();
        showToast("Muhasebe fişi silindi.");
      } catch {
        showToast("Muhasebe fişi silinirken bir hata oluştu.");
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="rounded border border-slate-300 bg-white px-3 py-2">
        <h1 className="text-sm font-bold text-[#1b3a5c]">Hesap Planı &amp; Muhasebe Fişleri</h1>
        <p className="text-[11px] text-slate-500">
          {accounts.length} cari hesap • {vouchers.length} muhasebe fişi
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-300 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("plan")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "plan" ? "bg-sky-600 text-white shadow-xs" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Hesap Planı &amp; Mizan ({accounts.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("tahsilat");
              setVoucher((v) => ({ ...v, fisTuru: "Tahsilat Fişi" }));
            }}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "tahsilat" ? "bg-sky-600 text-white shadow-xs" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Tahsilat / Ödeme Fişi
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("mahsup");
              setVoucher((v) => ({ ...v, fisTuru: "Usta Hakedişi Tahakkuk Fişi" }));
            }}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "mahsup" ? "bg-sky-600 text-white shadow-xs" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Mahsup / Usta Hakedişi / Gider Fişi ({vouchers.length})
          </button>
        </div>

        {activeTab === "plan" && (
          <button
            type="button"
            onClick={() => setShowAccForm((v) => !v)}
            className="flex h-9 items-center gap-1 rounded bg-sky-600 px-3 text-xs font-medium text-white hover:bg-sky-700"
          >
            <Plus className="h-3.5 w-3.5" /> {showAccForm ? "Formu Gizle" : "Yeni Hesap"}
          </button>
        )}
      </div>

      {/* TAB 1: HESAP PLANI */}
      {activeTab === "plan" && (
        <>
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 flex flex-wrap gap-6">
            <span>Toplam Borç: <strong>{totalDebit.toLocaleString("tr-TR")} ₺</strong></span>
            <span>Toplam Alacak: <strong>{totalCredit.toLocaleString("tr-TR")} ₺</strong></span>
            <span>Net Bakiye: <strong>{(totalDebit - totalCredit).toLocaleString("tr-TR")} ₺</strong></span>
          </div>

          {showAccForm && (
            <form onSubmit={saveAccount} className="rounded border border-sky-300 bg-white p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
                <div>
                  <label className="mb-0.5 block font-medium text-slate-600">Hesap Kodu *</label>
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="120.01.005"
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block font-medium text-slate-600">Hesap Adı *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block font-medium text-slate-600">Tip</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as typeof type)}
                    className="h-9 w-full rounded border border-slate-300 bg-white px-2.5"
                  >
                    <option value="Kasa">Kasa</option>
                    <option value="Banka">Banka</option>
                    <option value="Müşteri">Müşteri</option>
                    <option value="Firma/Usta">Firma/Usta</option>
                    <option value="Gider">Gider</option>
                    <option value="Gelir">Gelir</option>
                  </select>
                </div>
                <div>
                  <label className="mb-0.5 block font-medium text-slate-600">Maliyet Grubu</label>
                  <input
                    value={maliyetGrubu}
                    onChange={(e) => setMaliyetGrubu(e.target.value)}
                    className="h-9 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="mb-0.5 block font-medium text-slate-600">Borç</label>
                    <input
                      type="number"
                      value={debit}
                      onChange={(e) => setDebit(e.target.value)}
                      className="h-9 w-full rounded border border-slate-300 px-2"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block font-medium text-slate-600">Alacak</label>
                    <input
                      type="number"
                      value={credit}
                      onChange={(e) => setCredit(e.target.value)}
                      className="h-9 w-full rounded border border-slate-300 px-2"
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAccForm(false)}
                  className="h-9 rounded border border-slate-300 px-3.5 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  className="h-9 rounded bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-700"
                >
                  Kaydet
                </button>
              </div>
            </form>
          )}

          <div className="rounded border border-slate-300 bg-white overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  {["Hesap Kodu", "Hesap Adı", "Tip", "Borç (₺)", "Alacak (₺)", "Bakiye (₺)", "İşlemler"].map((h) => (
                    <th key={h} className="border-b border-slate-200 px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                      Henüz hesap planı kaydı bulunmamaktadır.
                    </td>
                  </tr>
                ) : (
                  paginatedAccounts.map((a) => {
                    const bal = a.debit - a.credit;
                    return (
                      <tr key={a.id} className="hover:bg-sky-50/70">
                        <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">{a.code}</td>
                        <td
                          onClick={() => setLedgerAccount(a)}
                          className="cursor-pointer px-2.5 py-1.5 font-semibold text-sky-800 hover:underline"
                          title="Cari Hesap Ekstresini (Dökümünü) Gör"
                        >
                          {a.name}
                        </td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap">{a.type}</td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap">{a.debit.toLocaleString("tr-TR")}</td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap">{a.credit.toLocaleString("tr-TR")}</td>
                        <td className={`px-2.5 py-1.5 font-bold whitespace-nowrap ${bal >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                          {bal.toLocaleString("tr-TR")}
                        </td>
                        <td className="px-2.5 py-1.5 flex items-center gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setLedgerAccount(a)}
                            aria-label={`${a.name} cari ekstresini görüntüle`}
                            className="inline-flex items-center gap-1 rounded bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                          >
                            <FileText className="h-3 w-3" /> Ekstre
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteAccount(a.id)}
                            aria-label={`${a.name} hesabını sil`}
                            title="Sil"
                            className="rounded p-1 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {accounts.length > PAGE_SIZE && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span>
                  Toplam {accounts.length} kayıt • Sayfa {currentAccPage} / {accTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentAccPage <= 1}
                    onClick={() => setAccPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
                  >
                    Önceki
                  </button>
                  <button
                    type="button"
                    disabled={currentAccPage >= accTotalPages}
                    onClick={() => setAccPage((p) => Math.min(accTotalPages, p + 1))}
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

      {/* TAB 2: TAHSİLAT / ÖDEME FİŞİ */}
      {activeTab === "tahsilat" && (
        <form onSubmit={saveVoucher} className="rounded border border-sky-300 bg-white p-3 space-y-2.5 text-xs">
          <div className="font-bold text-[#1b3a5c]">Tahsilat / Ödeme Fişi</div>
          <div className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
            <HR label="Fiş Cinsi">
              <select
                value={voucher.fisTuru}
                onChange={(e) => setVoucher({ ...voucher, fisTuru: e.target.value })}
                className="h-9 w-full rounded border border-slate-300 bg-white px-2.5"
              >
                <option>Tahsilat Fişi</option>
                <option>Ödeme Fişi</option>
                <option>Kredi Kartıyla Tahsilat Fişi</option>
              </select>
            </HR>
            <HR label="Müşteri Adı Soyadı">
              <input
                value={voucher.musteriAdi}
                onChange={(e) => setVoucher({ ...voucher, musteriAdi: e.target.value })}
                className="h-9 w-full rounded border border-slate-300 px-2.5"
              />
            </HR>
            <HR label="Fiş No / Tarihi">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={voucher.fisNo}
                  onChange={(e) => setVoucher({ ...voucher, fisNo: e.target.value })}
                  placeholder="Otomatik"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
                <input
                  type="date"
                  value={voucher.fisTarihi}
                  onChange={(e) => setVoucher({ ...voucher, fisTarihi: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
            </HR>
            <HR label="Firma Ünvanı">
              <input
                value={voucher.firmaAdi}
                onChange={(e) => setVoucher({ ...voucher, firmaAdi: e.target.value })}
                className="h-9 w-full rounded border border-slate-300 px-2.5"
              />
            </HR>
            <HR label="Makbuz No / Satış No">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={voucher.makbuzNo}
                  onChange={(e) => setVoucher({ ...voucher, makbuzNo: e.target.value })}
                  placeholder="Makbuz No"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
                <input
                  value={voucher.satisNo}
                  onChange={(e) => setVoucher({ ...voucher, satisNo: e.target.value })}
                  placeholder="Satış No"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
            </HR>
            <HR label="Ödeme Cinsi / Banka">
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={voucher.odemeCinsi}
                  onChange={(e) => setVoucher({ ...voucher, odemeCinsi: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5"
                >
                  <option>Nakit</option>
                  <option>Kredi Kartı</option>
                  <option>Havale / EFT</option>
                  <option>Çek</option>
                  <option>Senet</option>
                </select>
                <input
                  value={voucher.banka}
                  onChange={(e) => setVoucher({ ...voucher, banka: e.target.value })}
                  placeholder="Banka"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
            </HR>
            <HR label="Senet Şubesi / Belge No">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={voucher.senetSubesi}
                  onChange={(e) => setVoucher({ ...voucher, senetSubesi: e.target.value })}
                  placeholder="Senet Şubesi"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
                <input
                  value={voucher.belgeNo}
                  onChange={(e) => setVoucher({ ...voucher, belgeNo: e.target.value })}
                  placeholder="Belge No"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
            </HR>
            <HR label="Vade / Tutar (₺)">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={voucher.vade}
                  onChange={(e) => setVoucher({ ...voucher, vade: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
                <input
                  required
                  type="number"
                  value={voucher.tutar}
                  onChange={(e) => setVoucher({ ...voucher, tutar: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5 font-bold"
                />
              </div>
            </HR>
          </div>
          <HR label="Açıklama">
            <input
              value={voucher.aciklama}
              onChange={(e) => setVoucher({ ...voucher, aciklama: e.target.value })}
              className="h-9 w-full rounded border border-slate-300 px-2.5"
            />
          </HR>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="flex items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={voucher.bankayaVerilmesin}
                onChange={(e) => setVoucher({ ...voucher, bankayaVerilmesin: e.target.checked })}
              />
              Bankaya Verilmesin
            </label>
            <button
              type="submit"
              className="flex h-9 items-center gap-1 rounded bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-700"
            >
              <Save className="h-3.5 w-3.5" /> Fişi Kaydet
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: MAHSUP / USTA HAKEDİŞİ / GİDER FİŞİ */}
      {activeTab === "mahsup" && (
        <form onSubmit={saveVoucher} className="rounded border border-sky-300 bg-white p-3 space-y-2.5 text-xs">
          <div className="font-bold text-[#1b3a5c]">Muhasebe / Tahakkuk / Gider Fişi</div>
          <div className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
            <HR label="Fiş Türü">
              <select
                value={voucher.fisTuru}
                onChange={(e) => setVoucher({ ...voucher, fisTuru: e.target.value })}
                className="h-9 w-full rounded border border-slate-300 bg-white px-2.5"
              >
                <option>Usta Hakedişi Tahakkuk Fişi</option>
                <option>Firma Alacaklandırma Fişi</option>
                <option>Gider Fişi</option>
                <option>Transfer Fişi</option>
                <option>Kasa-İş Avansı İşlemleri</option>
                <option>Hesap (Mahsup) Fişi</option>
              </select>
            </HR>
            <HR label="Fiş No / Tarih">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={voucher.fisNo}
                  onChange={(e) => setVoucher({ ...voucher, fisNo: e.target.value })}
                  placeholder="Otomatik"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
                <input
                  type="date"
                  value={voucher.fisTarihi}
                  onChange={(e) => setVoucher({ ...voucher, fisTarihi: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
            </HR>
            <HR label="Borçlu Hesap Kodu / Adı">
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  value={voucher.borcluHesapKodu}
                  onChange={(e) => setVoucher({ ...voucher, borcluHesapKodu: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5 font-mono"
                />
                <input
                  value={voucher.borcluHesapAdi}
                  onChange={(e) => setVoucher({ ...voucher, borcluHesapAdi: e.target.value })}
                  className="col-span-2 h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
            </HR>
            <HR label="Alacaklı Hesap Kodu / Adı">
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  value={voucher.alacakliHesapKodu}
                  onChange={(e) => setVoucher({ ...voucher, alacakliHesapKodu: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5 font-mono"
                />
                <input
                  value={voucher.alacakliHesapAdi}
                  onChange={(e) => setVoucher({ ...voucher, alacakliHesapAdi: e.target.value })}
                  className="col-span-2 h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
            </HR>
            <HR label="Makbuz / Belge No / Tarih">
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  value={voucher.makbuzNo}
                  onChange={(e) => setVoucher({ ...voucher, makbuzNo: e.target.value })}
                  placeholder="Makbuz"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
                <input
                  value={voucher.belgeNo}
                  onChange={(e) => setVoucher({ ...voucher, belgeNo: e.target.value })}
                  placeholder="Belge No"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
                <input
                  type="date"
                  value={voucher.belgeTarihi}
                  onChange={(e) => setVoucher({ ...voucher, belgeTarihi: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 px-2"
                />
              </div>
            </HR>
            <HR label="Tutar / KDV Tutarı (₺)">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  required
                  type="number"
                  value={voucher.tutar}
                  onChange={(e) => setVoucher({ ...voucher, tutar: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
                <input
                  type="number"
                  value={voucher.kdvTutari}
                  onChange={(e) => setVoucher({ ...voucher, kdvTutari: Number(e.target.value) })}
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
            </HR>
            <HR label="Firma / Satış No">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={voucher.firmaAdi}
                  onChange={(e) => setVoucher({ ...voucher, firmaAdi: e.target.value })}
                  placeholder="Firma / Usta"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
                <input
                  value={voucher.satisNo}
                  onChange={(e) => setVoucher({ ...voucher, satisNo: e.target.value })}
                  placeholder="Satış No"
                  className="h-9 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
            </HR>
            <HR label="Açıklama">
              <input
                value={voucher.aciklama}
                onChange={(e) => setVoucher({ ...voucher, aciklama: e.target.value })}
                className="h-9 w-full rounded border border-slate-300 px-2.5"
              />
            </HR>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="font-bold text-sky-900">
              Toplam Tutar: {(voucher.tutar + voucher.kdvTutari).toLocaleString("tr-TR")} ₺
            </span>
            <button
              type="submit"
              className="flex h-9 items-center gap-1 rounded bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-700"
            >
              <Save className="h-3.5 w-3.5" /> Fişi Kaydet
            </button>
          </div>
        </form>
      )}

      {/* Vouchers List when in tahsilat or mahsup tab */}
      {activeTab !== "plan" && (
        <div className="rounded border border-slate-300 bg-white overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                {["Fiş No", "Tarih", "Fiş Türü", "Müşteri / Firma", "Satış No", "Ödeme", "Açıklama", "Toplam (₺)", "İşlemler"].map((h) => (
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
                    Henüz muhasebe fişi bulunmamaktadır.
                  </td>
                </tr>
              ) : (
                paginatedVouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-sky-50/70">
                    <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">{v.fisNo}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">{formatDateTR(v.fisTarihi)}</td>
                    <td className="px-2.5 py-1.5 font-semibold text-sky-900 whitespace-nowrap">{v.fisTuru}</td>
                    <td className="px-2.5 py-1.5">{v.musteriAdi || v.firmaAdi || "-"}</td>
                    <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">{v.satisNo || "-"}</td>
                    <td className="px-2.5 py-1.5">{v.odemeCinsi || "-"}</td>
                    <td className="px-2.5 py-1.5">{v.aciklama || "-"}</td>
                    <td className="px-2.5 py-1.5 font-bold whitespace-nowrap">{v.toplamTutar.toLocaleString("tr-TR")}</td>
                    <td className="px-2.5 py-1.5">
                      <button
                        type="button"
                        onClick={() => deleteVoucher(v.id)}
                        aria-label={`${v.fisNo} fişini sil`}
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
      )}

      {/* Cari Hesap Ekstresi / Dökümü Modal */}
      {ledgerAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cari-ekstre-baslik"
          onClick={() => setLedgerAccount(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-sky-50 px-5 py-3.5">
              <div>
                <h2 id="cari-ekstre-baslik" className="text-base font-bold text-slate-900">
                  Hesap Dökümü / Cari Ekstre — {ledgerAccount.code} {ledgerAccount.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Borç: <strong>{ledgerAccount.debit.toLocaleString("tr-TR")} ₺</strong> • Alacak:{" "}
                  <strong>{ledgerAccount.credit.toLocaleString("tr-TR")} ₺</strong> • Bakiye:{" "}
                  <strong>{(ledgerAccount.debit - ledgerAccount.credit).toLocaleString("tr-TR")} ₺</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportRowsToCsv(
                      `ekstre-${ledgerAccount.code}`,
                      ["Fiş Tarihi", "Fiş No", "Fiş Türü", "Açıklama", "Tutar (₺)"],
                      matchedLedgerVouchers.map((v) => [
                        formatDateTR(v.fisTarihi),
                        v.fisNo,
                        v.fisTuru,
                        v.aciklama || "",
                        v.toplamTutar,
                      ])
                    );
                    showToast("Cari ekstre Excel (CSV) olarak indirildi.");
                  }}
                  aria-label="Cari ekstreyi Excel olarak indir"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Excel
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerAccount(null)}
                  aria-label="Ekstre penceresini kapat"
                  className="rounded-lg p-1 text-slate-500 hover:bg-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto overflow-x-auto p-4">
              {matchedLedgerVouchers.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  Bu hesaba ait hareket bulunamadı.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-500">
                    <tr>
                      <th className="px-3 py-2 whitespace-nowrap">Fiş Tarihi</th>
                      <th className="px-3 py-2 whitespace-nowrap">Fiş No</th>
                      <th className="px-3 py-2 whitespace-nowrap">Fiş Türü</th>
                      <th className="px-3 py-2">Açıklama</th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">Tutar (₺)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {matchedLedgerVouchers.map((v) => (
                      <tr key={v.id} className="hover:bg-sky-50/40">
                        <td className="px-3 py-2 whitespace-nowrap">{formatDateTR(v.fisTarihi)}</td>
                        <td className="px-3 py-2 font-mono whitespace-nowrap">{v.fisNo}</td>
                        <td className="px-3 py-2 font-semibold text-sky-800 whitespace-nowrap">{v.fisTuru}</td>
                        <td className="px-3 py-2 text-slate-600">{v.aciklama || v.musteriAdi || v.firmaAdi || "-"}</td>
                        <td className="px-3 py-2 text-right font-bold whitespace-nowrap">
                          {v.toplamTutar.toLocaleString("tr-TR")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HR({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-1 sm:gap-2">
      <label className="sm:col-span-4 sm:text-right font-medium text-slate-600">{label}</label>
      <div className="sm:col-span-8">{children}</div>
    </div>
  );
}

export default function HesaplarPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-slate-500">Yükleniyor...</div>}>
      <HesaplarContent />
    </Suspense>
  );
}
