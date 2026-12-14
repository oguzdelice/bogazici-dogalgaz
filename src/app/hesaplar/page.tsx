"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  FileSpreadsheet,
  FileText,
  Landmark,
  Search,
  Trash2,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import type { AccountItem, AccountVoucher } from "@/types/gaspro";

const PAGE_SIZE = 50;

type VoucherKind =
  | "Tahsilat Fişi"
  | "Gelir Fişi"
  | "Gider Fişi"
  | "Ödeme Fişi"
  | "Usta Hakedişi Ödemesi";

const PAYMENT_METHODS = ["Peşin", "Senet"] as const;

function parseTurkishNumber(raw: string | number): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const cleaned = raw.replace(/[₺\s]/g, "").replace(/TL$/i, "").trim();
  if (!cleaned) return NaN;
  const hasDot = cleaned.includes(".");
  const hasComma = cleaned.includes(",");
  let normalized = cleaned;
  if (hasDot && hasComma) {
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = cleaned.split(",");
    normalized = parts.length > 2 ? cleaned.replace(/,/g, "") : cleaned.replace(",", ".");
  } else if (hasDot) {
    const parts = cleaned.split(".");
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = cleaned.replace(/\./g, "");
    }
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : NaN;
}

interface VoucherFormState {
  fisTuru: VoucherKind;
  counterparty: string;
  odemeCinsi: string;
  tutar: string;
  fisTarihi: string;
  aciklama: string;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function createInitialForm(fisTuru: VoucherKind = "Tahsilat Fişi"): VoucherFormState {
  return {
    fisTuru,
    counterparty: "",
    odemeCinsi: "Peşin",
    tutar: "",
    fisTarihi: todayIso(),
    aciklama: "",
  };
}

function formatDateTR(val?: string): string {
  if (!val) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return val;
}

function formatCurrencyTR(amount: number): string {
  return `${amount.toLocaleString("tr-TR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ₺`;
}

function isIncomeVoucher(fisTuru: string): boolean {
  const lower = (fisTuru || "").toLocaleLowerCase("tr-TR");
  return lower.includes("tahsilat") || lower.includes("gelir");
}

function isUstaVoucher(fisTuru: string): boolean {
  const lower = (fisTuru || "").toLocaleLowerCase("tr-TR");
  return lower.includes("usta") || lower.includes("hakediş") || lower.includes("hakedis");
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

function buildAccountMapping(fisTuru: VoucherKind, odemeCinsi: string, counterparty: string) {
  const isCash = odemeCinsi === "Peşin" || odemeCinsi === "Nakit";
  const liquidCode = isCash ? "100.01" : "102.01";
  const liquidName = isCash ? "Merkez TL Kasası" : "Banka Hesabı";

  if (fisTuru === "Tahsilat Fişi" || fisTuru === "Gelir Fişi") {
    return {
      borcluHesapKodu: liquidCode,
      borcluHesapAdi: liquidName,
      alacakliHesapKodu: fisTuru === "Tahsilat Fişi" ? "120.01" : "600.01",
      alacakliHesapAdi: counterparty || (fisTuru === "Tahsilat Fişi" ? "Müşteri Alacakları" : "Diğer Gelirler"),
      musteriAdi: counterparty,
      firmaAdi: "",
    };
  }

  if (fisTuru === "Usta Hakedişi Ödemesi" || fisTuru === "Ödeme Fişi") {
    return {
      borcluHesapKodu: "320.01",
      borcluHesapAdi: counterparty || "Usta / Firma Borçları",
      alacakliHesapKodu: liquidCode,
      alacakliHesapAdi: liquidName,
      musteriAdi: "",
      firmaAdi: counterparty,
    };
  }

  return {
    borcluHesapKodu: "770.01",
    borcluHesapAdi: counterparty || "Genel Giderler",
    alacakliHesapKodu: liquidCode,
    alacakliHesapAdi: liquidName,
    musteriAdi: "",
    firmaAdi: counterparty,
  };
}

function getInitialModalKind(yeniParam: string | null, tabParam: string | null): VoucherKind | null {
  if (yeniParam === "tahsilat" || tabParam === "tahsilat") return "Tahsilat Fişi";
  if (yeniParam === "gider" || yeniParam === "odeme") return "Gider Fişi";
  if (yeniParam === "hakedis") return "Usta Hakedişi Ödemesi";
  return null;
}

function HesaplarContent() {
  const searchParams = useSearchParams();
  const yeniParam = searchParams.get("yeni");
  const tabParam = searchParams.get("tab");

  const { data, refresh, showToast, confirmDelete } = useGasPro();

  const initialModalKind = getInitialModalKind(yeniParam, tabParam);
  const [activeTab, setActiveTab] = useState<"hareketler" | "hesaplar">("hareketler");
  const [modalOpen, setModalOpen] = useState<boolean>(initialModalKind !== null);
  const [form, setForm] = useState<VoucherFormState>(() =>
    createInitialForm(initialModalKind ?? "Tahsilat Fişi")
  );
  const [saving, setSaving] = useState(false);

  // Filters & Pagination - Hareketler
  const [voucherQuery, setVoucherQuery] = useState("");
  const [voucherTypeFilter, setVoucherTypeFilter] = useState<
    "all" | "income" | "expense" | "usta"
  >("all");
  const [voucherPage, setVoucherPage] = useState(1);

  // Filters & Pagination - Açık Hesaplar
  const [accQuery, setAccQuery] = useState("");
  const [onlyWithBalance, setOnlyWithBalance] = useState(true);
  const [accTypeFilter, setAccTypeFilter] = useState<string>("all");
  const [accPage, setAccPage] = useState(1);

  // Ekstre Modal
  const [ledgerAccount, setLedgerAccount] = useState<AccountItem | null>(null);

  // Sync URL query params cleanly during render without setState-in-effect
  const urlKey = `${yeniParam ?? ""}|${tabParam ?? ""}`;
  const [prevUrlKey, setPrevUrlKey] = useState(urlKey);
  if (prevUrlKey !== urlKey) {
    setPrevUrlKey(urlKey);
    const nextKind = getInitialModalKind(yeniParam, tabParam);
    if (nextKind) {
      setForm(createInitialForm(nextKind));
      setModalOpen(true);
    }
  }

  // Close modals on Escape key
  useEffect(() => {
    if (!modalOpen && !ledgerAccount) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (ledgerAccount) setLedgerAccount(null);
        else if (modalOpen) setModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, ledgerAccount]);

  const accounts = useMemo(() => data?.accounts || [], [data?.accounts]);
  const vouchers = useMemo(() => data?.accountVouchers || [], [data?.accountVouchers]);
  const customers = useMemo(() => data?.customers || [], [data?.customers]);
  const companies = useMemo(() => data?.companies || [], [data?.companies]);

  const paymentOptions = PAYMENT_METHODS;

  const counterpartySuggestions = useMemo(() => {
    const set = new Set<string>();
    if (isIncomeVoucher(form.fisTuru)) {
      for (const c of customers) if (c.fullName) set.add(c.fullName);
      for (const co of companies) if (co.unvan) set.add(co.unvan);
    } else {
      for (const co of companies) if (co.unvan) set.add(co.unvan);
      for (const c of customers) if (c.fullName) set.add(c.fullName);
    }
    return Array.from(set).slice(0, 150);
  }, [customers, companies, form.fisTuru]);

  // 4 Finance Summary Cards
  const summary = useMemo(() => {
    let nakitKasa = 0;
    let banka = 0;
    let musteriAlacak = 0;
    let ustaFirmaBorc = 0;

    for (const a of accounts) {
      const net = (a.debit || 0) - (a.credit || 0);
      if (a.type === "Kasa") nakitKasa += net;
      else if (a.type === "Banka") banka += net;
      else if (a.type === "Müşteri") musteriAlacak += net;
      else if (a.type === "Firma/Usta") ustaFirmaBorc += (a.credit || 0) - (a.debit || 0);
    }

    return { nakitKasa, banka, musteriAlacak, ustaFirmaBorc };
  }, [accounts]);

  // Filtered Vouchers
  const filteredVouchers = useMemo(() => {
    const q = voucherQuery.trim().toLocaleLowerCase("tr-TR");
    return [...vouchers]
      .sort((a, b) => (b.fisTarihi || "").localeCompare(a.fisTarihi || "") || b.id - a.id)
      .filter((v) => {
        if (voucherTypeFilter === "income" && !isIncomeVoucher(v.fisTuru)) return false;
        if (voucherTypeFilter === "expense" && isIncomeVoucher(v.fisTuru)) return false;
        if (voucherTypeFilter === "usta" && !isUstaVoucher(v.fisTuru)) return false;
        if (!q) return true;
        const haystack = [
          v.fisNo,
          v.fisTuru,
          v.musteriAdi,
          v.firmaAdi,
          v.aciklama,
          v.odemeCinsi,
          v.satisNo,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("tr-TR");
        return haystack.includes(q);
      });
  }, [vouchers, voucherQuery, voucherTypeFilter]);

  const voucherTotalPages = Math.max(1, Math.ceil(filteredVouchers.length / PAGE_SIZE));
  const currentVoucherPage = Math.min(voucherPage, voucherTotalPages);
  const paginatedVouchers = useMemo(
    () =>
      filteredVouchers.slice(
        (currentVoucherPage - 1) * PAGE_SIZE,
        currentVoucherPage * PAGE_SIZE
      ),
    [filteredVouchers, currentVoucherPage]
  );

  // Filtered Accounts
  const filteredAccounts = useMemo(() => {
    const q = accQuery.trim().toLocaleLowerCase("tr-TR");
    return accounts.filter((a) => {
      const bal = (a.debit || 0) - (a.credit || 0);
      if (onlyWithBalance && Math.abs(bal) < 0.01) return false;
      if (accTypeFilter !== "all" && a.type !== accTypeFilter) return false;
      if (!q) return true;
      const haystack = `${a.code} ${a.name} ${a.type}`.toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [accounts, accQuery, onlyWithBalance, accTypeFilter]);

  const accTotalPages = Math.max(1, Math.ceil(filteredAccounts.length / PAGE_SIZE));
  const currentAccPage = Math.min(accPage, accTotalPages);
  const paginatedAccounts = useMemo(
    () =>
      filteredAccounts.slice((currentAccPage - 1) * PAGE_SIZE, currentAccPage * PAGE_SIZE),
    [filteredAccounts, currentAccPage]
  );

  // Ekstre vouchers for selected account
  const matchedLedgerVouchers = useMemo<AccountVoucher[]>(() => {
    if (!ledgerAccount) return [];
    const accName = ledgerAccount.name.trim().toLocaleLowerCase("tr-TR");
    const accCode = ledgerAccount.code.trim();
    return vouchers
      .filter(
        (v) =>
          (accCode && (v.borcluHesapKodu || "").trim() === accCode) ||
          (accCode && (v.alacakliHesapKodu || "").trim() === accCode) ||
          (accName && (v.musteriAdi || "").toLocaleLowerCase("tr-TR").includes(accName)) ||
          (accName && (v.firmaAdi || "").toLocaleLowerCase("tr-TR").includes(accName)) ||
          (accName && (v.borcluHesapAdi || "").toLocaleLowerCase("tr-TR").includes(accName)) ||
          (accName && (v.alacakliHesapAdi || "").toLocaleLowerCase("tr-TR").includes(accName))
      )
      .sort((a, b) => (b.fisTarihi || "").localeCompare(a.fisTarihi || "") || b.id - a.id);
  }, [ledgerAccount, vouchers]);

  const openModal = (kind: VoucherKind) => {
    setForm(createInitialForm(kind));
    setModalOpen(true);
  };

  const handleSaveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseTurkishNumber(form.tutar);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast("Lütfen geçerli bir tutar giriniz.");
      return;
    }

    setSaving(true);
    try {
      const mapping = buildAccountMapping(
        form.fisTuru,
        form.odemeCinsi,
        form.counterparty.trim()
      );
      const res = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: form.fisTuru,
          fisNo: nextVoucherNo(vouchers.map((v) => v.fisNo)),
          fisTarihi: form.fisTarihi || todayIso(),
          ...mapping,
          odemeCinsi: form.odemeCinsi,
          tutar: numericAmount,
          kdvTutari: 0,
          toplamTutar: numericAmount,
          aciklama: form.aciklama.trim(),
        }),
      });
      if (!res.ok) throw new Error("Fiş kaydedilemedi");
      setModalOpen(false);
      setForm(createInitialForm("Tahsilat Fişi"));
      await refresh();
      showToast(`${form.fisTuru} başarıyla kaydedildi.`);
    } catch {
      showToast("Finans hareketi kaydedilirken bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVoucher = (v: AccountVoucher) => {
    confirmDelete(
      `"${v.fisNo}" numaralı ${v.fisTuru} kaydını silmek istediğinize emin misiniz?`,
      async () => {
        try {
          const res = await fetch(`/api/gaspro/accountVouchers?id=${v.id}`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error("Fiş silinemedi");
          await refresh();
          showToast("Finans hareketi silindi.");
        } catch {
          showToast("Finans hareketi silinirken bir hata oluştu.");
        }
      }
    );
  };

  const handleDeleteAccount = (a: AccountItem) => {
    confirmDelete(
      `"${a.name}" (${a.code}) cari hesabını silmek istediğinize emin misiniz?`,
      async () => {
        try {
          const res = await fetch(`/api/gaspro/accounts?id=${a.id}`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error("Hesap silinemedi");
          await refresh();
          showToast("Cari hesap silindi.");
        } catch {
          showToast("Cari hesap silinirken bir hata oluştu.");
        }
      }
    );
  };

  const handleExportVouchers = () => {
    exportRowsToCsv(
      `kasa-hareketleri-${todayIso()}`,
      ["Tarih", "Fiş No", "Tür", "Müşteri / Firma", "Açıklama", "Ödeme Yöntemi", "Tutar (₺)"],
      filteredVouchers.map((v) => [
        formatDateTR(v.fisTarihi),
        v.fisNo,
        v.fisTuru,
        v.musteriAdi || v.firmaAdi || "-",
        v.aciklama || "-",
        v.odemeCinsi || "-",
        v.toplamTutar,
      ])
    );
  };

  const handleExportLedger = () => {
    if (!ledgerAccount) return;
    exportRowsToCsv(
      `ekstre-${ledgerAccount.code}-${todayIso()}`,
      ["Tarih", "Fiş No", "Tür", "Ödeme Yöntemi", "Açıklama", "Tutar (₺)"],
      matchedLedgerVouchers.map((v) => [
        formatDateTR(v.fisTarihi),
        v.fisNo,
        v.fisTuru,
        v.odemeCinsi || "-",
        v.aciklama || "-",
        v.toplamTutar,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-teal-100 border-l-4 border-l-teal-600 bg-gradient-to-r from-teal-50/80 to-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white shadow-sm">
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Kasa &amp; Finans
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              <strong className="text-teal-700">{vouchers.length}</strong> finans hareketi •{" "}
              <strong className="text-teal-700">{accounts.length}</strong> cari hesap
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openModal("Tahsilat Fişi")}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
          >
            <ArrowDownLeft className="h-4 w-4" />+ Tahsilat / Gelir
          </button>
          <button
            type="button"
            onClick={() => openModal("Gider Fişi")}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-rose-700"
          >
            <ArrowUpRight className="h-4 w-4" />- Gider / Ödeme
          </button>
          <button
            type="button"
            onClick={() => openModal("Usta Hakedişi Ödemesi")}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0f294a] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-slate-800"
          >
            <Wrench className="h-4 w-4" />
            Usta Hakedişi Öde
          </button>
        </div>
      </div>

      {/* 4 Finance Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Nakit Kasa"
          value={formatCurrencyTR(summary.nakitKasa)}
          subtitle="Güncel nakit mevcudu"
          icon={<Wallet className="h-5 w-5 text-emerald-700" />}
          iconBg="bg-emerald-100/80"
          accentClass="border-emerald-200/70 border-t-4 border-t-emerald-500 bg-gradient-to-b from-emerald-50/45 to-white"
          valueColor="text-slate-900"
        />
        <SummaryCard
          title="Banka"
          value={formatCurrencyTR(summary.banka)}
          subtitle="Banka hesapları toplamı"
          icon={<Landmark className="h-5 w-5 text-blue-700" />}
          iconBg="bg-blue-100/80"
          accentClass="border-blue-200/70 border-t-4 border-t-blue-500 bg-gradient-to-b from-blue-50/45 to-white"
          valueColor="text-slate-900"
        />
        <SummaryCard
          title="Müşteri Alacakları"
          value={formatCurrencyTR(summary.musteriAlacak)}
          subtitle="Açık müşteri bakiyeleri"
          icon={<Users className="h-5 w-5 text-amber-700" />}
          iconBg="bg-amber-100/80"
          accentClass="border-amber-200/70 border-t-4 border-t-amber-500 bg-gradient-to-b from-amber-50/45 to-white"
          valueColor={summary.musteriAlacak > 0 ? "text-amber-700" : "text-slate-900"}
        />
        <SummaryCard
          title="Usta / Firma Borçları"
          value={formatCurrencyTR(summary.ustaFirmaBorc)}
          subtitle="Ödenecek usta & tedarikçi"
          icon={<Building2 className="h-5 w-5 text-rose-700" />}
          iconBg="bg-rose-100/80"
          accentClass="border-rose-200/70 border-t-4 border-t-rose-500 bg-gradient-to-b from-rose-50/45 to-white"
          valueColor={summary.ustaFirmaBorc > 0 ? "text-rose-700" : "text-slate-900"}
        />
      </div>

      {/* Main Content Card with 2 Tabs */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("hareketler")}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === "hareketler"
                  ? "bg-teal-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700"
              }`}
            >
              Kasa &amp; Hareketler ({vouchers.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("hesaplar")}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === "hesaplar"
                  ? "bg-teal-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700"
              }`}
            >
              Açık Hesaplar &amp; Ekstre ({accounts.length})
            </button>
          </div>

          {activeTab === "hareketler" && (
            <button
              type="button"
              onClick={handleExportVouchers}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Excel (CSV)
            </button>
          )}
        </div>

        {/* TAB 1: KASA & HAREKETLER */}
        {activeTab === "hareketler" && (
          <div>
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={voucherQuery}
                  onChange={(e) => {
                    setVoucherQuery(e.target.value);
                    setVoucherPage(1);
                  }}
                  placeholder="Müşteri, firma, fiş no veya açıklama ara..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: "Tümü" },
                  { id: "income", label: "Tahsilat / Gelir" },
                  { id: "expense", label: "Gider / Ödeme" },
                  { id: "usta", label: "Usta Hakedişi" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setVoucherTypeFilter(f.id as typeof voucherTypeFilter);
                      setVoucherPage(1);
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      voucherTypeFilter === f.id
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-100/90 text-left text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3 whitespace-nowrap">Tarih</th>
                    <th className="px-4 py-3 whitespace-nowrap">Tür</th>
                    <th className="px-4 py-3">Müşteri / Firma &amp; Açıklama</th>
                    <th className="px-4 py-3 whitespace-nowrap">Ödeme Yöntemi</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Tutar</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedVouchers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                        Seçili filtrelere uygun finans hareketi bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    paginatedVouchers.map((v) => {
                      const income = isIncomeVoucher(v.fisTuru);
                      const counterparty = v.musteriAdi || v.firmaAdi || v.borcluHesapAdi || "-";
                      return (
                        <tr key={v.id} className="transition-colors hover:bg-slate-50/80">
                          <td className="px-5 py-3.5 whitespace-nowrap text-slate-700 font-medium">
                            {formatDateTR(v.fisTarihi)}
                            {v.fisNo && (
                              <div className="text-xs font-mono text-slate-400">{v.fisNo}</div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                income
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-rose-200 bg-rose-50 text-rose-700"
                              }`}
                            >
                              {income ? (
                                <ArrowDownLeft className="h-3 w-3" />
                              ) : (
                                <ArrowUpRight className="h-3 w-3" />
                              )}
                              {v.fisTuru}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-slate-900">{counterparty}</div>
                            {(v.aciklama || v.satisNo) && (
                              <div className="mt-0.5 text-xs text-slate-500">
                                {v.satisNo ? `Satış #${v.satisNo}` : ""}
                                {v.satisNo && v.aciklama ? " • " : ""}
                                {v.aciklama || ""}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                              {v.odemeCinsi || "Peşin"}
                            </span>
                          </td>
                          <td
                            className={`px-4 py-3.5 text-right font-bold whitespace-nowrap ${
                              income ? "text-emerald-700" : "text-rose-700"
                            }`}
                          >
                            {income ? "+" : "-"}
                            {formatCurrencyTR(v.toplamTutar || v.tutar || 0)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleDeleteVoucher(v)}
                              aria-label={`${v.fisNo} hareketini sil`}
                              title="Sil"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredVouchers.length > PAGE_SIZE && (
              <PaginationBar
                total={filteredVouchers.length}
                page={currentVoucherPage}
                totalPages={voucherTotalPages}
                onPrev={() => setVoucherPage((p) => Math.max(1, p - 1))}
                onNext={() => setVoucherPage((p) => Math.min(voucherTotalPages, p + 1))}
              />
            )}
          </div>
        )}

        {/* TAB 2: AÇIK HESAPLAR & EKSTRE */}
        {activeTab === "hesaplar" && (
          <div>
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between sm:px-6">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={accQuery}
                  onChange={(e) => {
                    setAccQuery(e.target.value);
                    setAccPage(1);
                  }}
                  placeholder="Hesap adı veya kodu ara..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {["all", "Müşteri", "Firma/Usta", "Kasa", "Banka"].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setAccTypeFilter(t);
                        setAccPage(1);
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                        accTypeFilter === t
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {t === "all" ? "Tümü" : t}
                    </button>
                  ))}
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={onlyWithBalance}
                    onChange={(e) => {
                      setOnlyWithBalance(e.target.checked);
                      setAccPage(1);
                    }}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                  />
                  Yalnızca bakiyesi olanlar
                </label>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-100/90 text-left text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3">Hesap Adı</th>
                    <th className="px-4 py-3 whitespace-nowrap">Tip</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Borç</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Alacak</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Net Bakiye</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                        Kriterlere uygun hesap bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    paginatedAccounts.map((a) => {
                      const bal = (a.debit || 0) - (a.credit || 0);
                      return (
                        <tr key={a.id} className="transition-colors hover:bg-slate-50/80">
                          <td className="px-5 py-3.5">
                            <button
                              type="button"
                              onClick={() => setLedgerAccount(a)}
                              className="text-left font-semibold text-slate-900 hover:text-blue-600 hover:underline"
                            >
                              {a.name}
                            </button>
                            <div className="text-xs font-mono text-slate-400">{a.code}</div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {a.type}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap text-slate-700">
                            {formatCurrencyTR(a.debit || 0)}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap text-slate-700">
                            {formatCurrencyTR(a.credit || 0)}
                          </td>
                          <td
                            className={`px-4 py-3.5 text-right font-bold whitespace-nowrap ${
                              bal > 0
                                ? "text-emerald-700"
                                : bal < 0
                                  ? "text-rose-700"
                                  : "text-slate-500"
                            }`}
                          >
                            {formatCurrencyTR(bal)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setLedgerAccount(a)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-50 px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                Ekstre
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAccount(a)}
                                aria-label={`${a.name} hesabını sil`}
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

            {filteredAccounts.length > PAGE_SIZE && (
              <PaginationBar
                total={filteredAccounts.length}
                page={currentAccPage}
                totalPages={accTotalPages}
                onPrev={() => setAccPage((p) => Math.max(1, p - 1))}
                onNext={() => setAccPage((p) => Math.min(accTotalPages, p + 1))}
              />
            )}
          </div>
        )}
      </div>

      {/* UNIFIED VOUCHER MODAL */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Yeni Finans İşlemi</h2>
                <p className="text-xs text-slate-500">
                  Tahsilat, gelir, gider veya usta hakediş ödemesi kaydedin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Modalı kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVoucher} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  İşlem Türü
                </label>
                <select
                  value={form.fisTuru}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      fisTuru: e.target.value as VoucherKind,
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                >
                  <option value="Tahsilat Fişi">Tahsilat (Müşteriden Giriş)</option>
                  <option value="Gelir Fişi">Diğer Gelir</option>
                  <option value="Gider Fişi">Gider / Masraf</option>
                  <option value="Ödeme Fişi">Firma / Tedarikçi Ödemesi</option>
                  <option value="Usta Hakedişi Ödemesi">Usta Hakedişi Ödemesi</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {isIncomeVoucher(form.fisTuru) ? "Müşteri / Kaynak" : "Usta / Firma / Kime"}
                </label>
                <input
                  list="finance-counterparty-list"
                  value={form.counterparty}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, counterparty: e.target.value }))
                  }
                  placeholder={
                    isIncomeVoucher(form.fisTuru)
                      ? "Müşteri adı seçin veya yazın..."
                      : "Usta, firma veya gider kalemi yazın..."
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
                <datalist id="finance-counterparty-list">
                  {counterpartySuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Ödeme Yöntemi
                  </label>
                  <select
                    value={form.odemeCinsi}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, odemeCinsi: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                  >
                    {paymentOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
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
                    value={form.fisTarihi}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, fisTarihi: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Tutar (₺) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={form.tutar}
                  onChange={(e) => setForm((prev) => ({ ...prev, tutar: e.target.value }))}
                  placeholder="Örn: 48.000"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold text-slate-900 outline-none focus:border-blue-500"
                />
                {form.tutar.trim() && Number.isFinite(parseTurkishNumber(form.tutar)) && parseTurkishNumber(form.tutar) > 0 && (
                  <p className="mt-1 text-xs font-medium text-teal-700">
                    Tutar: {formatCurrencyTR(parseTurkishNumber(form.tutar))}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Açıklama
                </label>
                <input
                  value={form.aciklama}
                  onChange={(e) => setForm((prev) => ({ ...prev, aciklama: e.target.value }))}
                  placeholder="Örn: Kombi montaj tahsilatı, ofis kira ödemesi..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EKSTRE MODAL */}
      {ledgerAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setLedgerAccount(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Cari Hesap Ekstresi — {ledgerAccount.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {ledgerAccount.code} • {ledgerAccount.type} • Net Bakiye:{" "}
                  <strong className="text-slate-800">
                    {formatCurrencyTR((ledgerAccount.debit || 0) - (ledgerAccount.credit || 0))}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportLedger}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerAccount(null)}
                  aria-label="Ekstreyi kapat"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-6">
              {matchedLedgerVouchers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-sm text-slate-500">
                  Bu hesaba ait kayıtlı fiş hareketi bulunmamaktadır.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500">
                        <th className="px-4 py-2.5">Tarih</th>
                        <th className="px-4 py-2.5">Fiş No</th>
                        <th className="px-4 py-2.5">Tür</th>
                        <th className="px-4 py-2.5">Ödeme</th>
                        <th className="px-4 py-2.5">Açıklama</th>
                        <th className="px-4 py-2.5 text-right">Tutar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {matchedLedgerVouchers.map((v) => {
                        const income = isIncomeVoucher(v.fisTuru);
                        return (
                          <tr key={v.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 whitespace-nowrap text-slate-700">
                              {formatDateTR(v.fisTarihi)}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                              {v.fisNo}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                                  income
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-rose-50 text-rose-700"
                                }`}
                              >
                                {v.fisTuru}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                              {v.odemeCinsi || "-"}
                            </td>
                            <td className="px-4 py-2.5 text-slate-700">{v.aciklama || "-"}</td>
                            <td
                              className={`px-4 py-2.5 text-right font-bold whitespace-nowrap ${
                                income ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {formatCurrencyTR(v.toplamTutar || v.tutar || 0)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  subtitle,
  icon,
  iconBg,
  accentClass,
  valueColor,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  iconBg: string;
  accentClass?: string;
  valueColor: string;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 shadow-xs ${
        accentClass || "border-slate-200/80 bg-white"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-600">{title}</p>
          <p className={`mt-2 text-2xl font-bold tracking-tight ${valueColor}`}>{value}</p>
          <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function PaginationBar({
  total,
  page,
  totalPages,
  onPrev,
  onNext,
}: {
  total: number;
  page: number;
  totalPages: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex items-center justify-between border-t border-slate-200/80 bg-slate-50/70 px-5 py-3 text-sm text-slate-600 sm:px-6">
      <span>
        Toplam <strong>{total}</strong> kayıt • Sayfa {page} / {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={onPrev}
          className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          Önceki
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={onNext}
          className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          Sonraki
        </button>
      </div>
    </div>
  );
}

export default function HesaplarPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Kasa ve finans verileri yükleniyor...
        </div>
      }
    >
      <HesaplarContent />
    </Suspense>
  );
}
