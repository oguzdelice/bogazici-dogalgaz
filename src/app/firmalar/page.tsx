"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import { MoneyInput } from "@/components/MoneyInput";
import { formatPhoneTR, parseMoneyTR } from "@/lib/input-format";
import type {
  AccountItem,
  AccountVoucher,
  CompanyRecord,
  Sale,
  StockVoucher,
} from "@/types/gaspro";

const PAGE_SIZE = 50;

type CompanyFilter = "all" | "usta" | "satici" | "diger";
type HistoryTab = "transfers" | "stocks" | "info" | "sales";

interface CompanyHistory {
  transfers: AccountVoucher[];
  stocks: StockVoucher[];
  sales: Sale[];
  totalTransferAmount: number;
  totalStockAmount: number;
  totalSalesAmount: number;
  totalCount: number;
}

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

const PAYMENT_METHODS = ["Peşin", "Havale / EFT", "Senet"];

function nextFirmaAccountCode(accounts: AccountItem[]): string {
  let maxNum = 0;
  for (const acc of accounts) {
    const match = /^320\.(?:01\.)?(\d+)$/.exec((acc.code || "").trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `320.01.${String(maxNum + 1).padStart(3, "0")}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeTr(value: string | undefined | null): string {
  return (value || "").trim().toLocaleLowerCase("tr-TR");
}

function formatTRY(amount: number | undefined | null): string {
  const num = Number(amount || 0);
  return `${(Number.isFinite(num) ? num : 0).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ₺`;
}

function formatDateTr(raw: string | undefined | null): string {
  if (!raw) return "-";
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  return trimmed;
}

function dateSortKey(raw: string | undefined | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  const trMatch = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(trimmed);
  if (trMatch) {
    return `${trMatch[3]}-${trMatch[2]}-${trMatch[1]}`;
  }
  return trimmed;
}

function matchesCompanyName(field: string | undefined | null, targetNorm: string): boolean {
  if (!targetNorm) return false;
  const norm = normalizeTr(field);
  if (!norm) return false;
  if (norm === targetNorm) return true;
  if (targetNorm.length >= 2 && norm.includes(targetNorm)) return true;
  return false;
}

function buildCompanyHistory(
  company: CompanyRecord,
  accountVouchers: AccountVoucher[],
  stockVouchers: StockVoucher[],
  salesList: Sale[]
): CompanyHistory {
  const targetNorm = normalizeTr(company.unvan);

  const transfers = targetNorm
    ? accountVouchers
        .filter(
          (v) =>
            matchesCompanyName(v.firmaAdi, targetNorm) ||
            matchesCompanyName(v.aciklama, targetNorm) ||
            normalizeTr(v.borcluHesapAdi) === targetNorm ||
            normalizeTr(v.alacakliHesapAdi) === targetNorm
        )
        .sort((a, b) => dateSortKey(b.fisTarihi).localeCompare(dateSortKey(a.fisTarihi)))
    : [];

  const stocks = targetNorm
    ? stockVouchers
        .filter(
          (v) =>
            matchesCompanyName(v.firmaAdi, targetNorm) ||
            matchesCompanyName(v.ustasi, targetNorm)
        )
        .sort((a, b) => dateSortKey(b.tarih).localeCompare(dateSortKey(a.tarih)))
    : [];

  const sales = targetNorm
    ? salesList
        .filter((s) => matchesCompanyName(s.ustasi, targetNorm))
        .sort((a, b) => dateSortKey(b.saleDate).localeCompare(dateSortKey(a.saleDate)))
    : [];

  const totalTransferAmount = transfers.reduce(
    (sum, v) => sum + Number(v.toplamTutar || v.tutar || 0),
    0
  );
  const totalStockAmount = stocks.reduce(
    (sum, v) => sum + Number(v.genelToplam || v.tutar || 0),
    0
  );
  const totalSalesAmount = sales.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);

  return {
    transfers,
    stocks,
    sales,
    totalTransferAmount,
    totalStockAmount,
    totalSalesAmount,
    totalCount: transfers.length + stocks.length + sales.length,
  };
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
  const router = useRouter();
  const pathname = usePathname();
  const araParam = searchParams.get("ara") || "";
  const yeniParam = searchParams.get("yeni");
  const idParam = searchParams.get("id");
  const parsedIdParam =
    idParam && Number.isFinite(Number(idParam)) ? Number(idParam) : null;

  const { data, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();
  const companies = useMemo(() => data?.companies || [], [data?.companies]);
  const accounts = useMemo(() => data?.accounts || [], [data?.accounts]);
  const vouchers = useMemo(() => data?.accountVouchers || [], [data?.accountVouchers]);
  const stockVouchers = useMemo(() => data?.stockVouchers || [], [data?.stockVouchers]);
  const sales = useMemo(() => data?.sales || [], [data?.sales]);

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

  // Create / Edit Modal (?yeni=1 opens a fresh "Yeni Firma / Usta" form)
  const [companyModalOpen, setCompanyModalOpen] = useState(yeniParam === "1");
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingCompany, setSavingCompany] = useState(false);

  // Quick Payment Modal
  const [payTarget, setPayTarget] = useState<CompanyRecord | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Peşin");
  const [payDate, setPayDate] = useState(todayIso());
  const [payNote, setPayNote] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  // Company History Drawer (?id=<id> opens that firm's Cari Hesap Dökümü)
  const [historyTargetId, setHistoryTargetId] = useState<number | null>(parsedIdParam);
  const [historyTab, setHistoryTab] = useState<HistoryTab>("transfers");
  const historyTarget = useMemo(
    () =>
      historyTargetId === null
        ? null
        : companies.find((c) => c.id === historyTargetId) || null,
    [companies, historyTargetId]
  );

  // Sync sidebar URL params (?yeni=1, ?id=) during render without setState-in-effect
  const [prevYeni, setPrevYeni] = useState(yeniParam);
  if (prevYeni !== yeniParam) {
    setPrevYeni(yeniParam);
    if (yeniParam === "1") {
      setForm(EMPTY_FORM);
      setCompanyModalOpen(true);
    }
  }
  const [prevId, setPrevId] = useState(parsedIdParam);
  if (prevId !== parsedIdParam) {
    setPrevId(parsedIdParam);
    if (parsedIdParam !== null) {
      setHistoryTab("transfers");
      setHistoryTargetId(parsedIdParam);
    }
  }

  // Remove one-shot params from the URL so the same sidebar link can be clicked again
  const stripUrlParam = useCallback(
    (key: string) => {
      if (!searchParams.has(key)) return;
      const next = new URLSearchParams(searchParams.toString());
      next.delete(key);
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [searchParams, router, pathname]
  );

  const closeCompanyModal = useCallback(() => {
    setCompanyModalOpen(false);
    stripUrlParam("yeni");
  }, [stripUrlParam]);

  const closeHistory = useCallback(() => {
    setHistoryTargetId(null);
    stripUrlParam("id");
  }, [stripUrlParam]);

  // Close modals on Escape
  useEffect(() => {
    if (!companyModalOpen && !payTarget && !historyTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (payTarget) setPayTarget(null);
        else if (companyModalOpen) closeCompanyModal();
        else if (historyTarget) closeHistory();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [companyModalOpen, payTarget, historyTarget, closeCompanyModal, closeHistory]);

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

  const pageHistoryCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const c of paginatedCompanies) {
      map.set(c.id, buildCompanyHistory(c, vouchers, stockVouchers, sales).totalCount);
    }
    return map;
  }, [paginatedCompanies, vouchers, stockVouchers, sales]);

  const activeHistory = useMemo(() => {
    if (!historyTarget) return null;
    return buildCompanyHistory(historyTarget, vouchers, stockVouchers, sales);
  }, [historyTarget, vouchers, stockVouchers, sales]);

  const openHistoryDrawer = (c: CompanyRecord) => {
    const hist = buildCompanyHistory(c, vouchers, stockVouchers, sales);
    if (hist.transfers.length > 0) setHistoryTab("transfers");
    else if (hist.stocks.length > 0) setHistoryTab("stocks");
    else if (hist.sales.length > 0) setHistoryTab("sales");
    else setHistoryTab("transfers");
    setHistoryTargetId(c.id);
  };

  const openCreateModal = useCallback(() => {
    setForm(EMPTY_FORM);
    setCompanyModalOpen(true);
  }, []);

  const exportCompaniesCsv = useCallback(() => {
    exportRowsToCsv(
      `ustalar-ve-firmalar-${todayIso()}`,
      [
        "Kod",
        "Ünvan",
        "Tip",
        "Yetkili",
        "Cep Telefonu",
        "Sabit Telefon",
        "Vergi Dairesi",
        "Vergi No",
        "Adres",
        "Açıklama",
      ],
      filteredCompanies.map((c) => [
        c.kod || "",
        c.unvan || "",
        c.firmaTipi || "",
        c.yetkili || "",
        c.cepTel || "",
        c.telefon || "",
        c.vergiDairesi || "",
        c.vergiNo || "",
        c.adres || "",
        c.aciklama || "",
      ])
    );
    showToast("Usta / Firma listesi Excel (CSV) olarak indirildi.");
  }, [filteredCompanies, showToast]);

  useEffect(() => {
    registerHandlers({
      onNew: openCreateModal,
      onExportCsv: exportCompaniesCsv,
    });
    return () => registerHandlers({});
  }, [registerHandlers, openCreateModal, exportCompaniesCsv]);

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

      if (!isEdit) {
        const hasAccount = accounts.some(
          (a) =>
            a.type === "Firma/Usta" &&
            normalizeTr(a.name) === normalizeTr(payload.unvan)
        );
        if (!hasAccount) {
          await fetch("/api/gaspro/accounts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "Firma/Usta",
              code: nextFirmaAccountCode(accounts),
              name: payload.unvan,
              debit: 0,
              credit: 0,
              currency: "TRY",
              aktif: true,
            }),
          });
        }
      }

      closeCompanyModal();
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
    const numericAmount = parseMoneyTR(payAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast("Lütfen geçerli bir ödeme tutarı giriniz.");
      return;
    }

    setSavingPayment(true);
    try {
      const isUsta = classifyCompanyType(payTarget.firmaTipi) === "usta";
      const isCash = payMethod === "Peşin";
      const isBank = payMethod === "Havale / EFT";

      const matchedFirmaAcc = accounts.find(
        (a) =>
          a.type === "Firma/Usta" &&
          normalizeTr(a.name) === normalizeTr(payTarget.unvan)
      );
      const firmaAccountCode =
        matchedFirmaAcc?.code || nextFirmaAccountCode(accounts);
      const kasaAcc = accounts.find(
        (a) => a.code === "100.01" || a.type === "Kasa"
      );
      const bankaAcc = accounts.find(
        (a) => a.code === "102.01" || a.type === "Banka"
      );

      const res = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: isUsta ? "Usta Hakedişi Ödemesi" : "Ödeme Fişi",
          fisNo: nextVoucherNo(vouchers.map((v) => v.fisNo)),
          fisTarihi: payDate || todayIso(),
          borcluHesapKodu: firmaAccountCode,
          borcluHesapAdi: payTarget.unvan,
          alacakliHesapKodu: isCash
            ? kasaAcc?.code || "100.01"
            : isBank
              ? bankaAcc?.code || "102.01"
              : "321.01",
          alacakliHesapAdi: isCash
            ? kasaAcc?.name || "Merkez TL Kasası"
            : isBank
              ? bankaAcc?.name || "Banka"
              : "Borç Senetleri",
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

      if (matchedFirmaAcc) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: matchedFirmaAcc.id,
            debit:
              Math.round(((matchedFirmaAcc.debit || 0) + numericAmount) * 100) /
              100,
          }),
        });
      } else {
        await fetch("/api/gaspro/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "Firma/Usta",
            code: firmaAccountCode,
            name: payTarget.unvan,
            debit: numericAmount,
            credit: 0,
            currency: "TRY",
            aktif: true,
          }),
        });
      }

      if (isCash && kasaAcc) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: kasaAcc.id,
            credit:
              Math.round(((kasaAcc.credit || 0) + numericAmount) * 100) / 100,
          }),
        });
      } else if (isBank && bankaAcc) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: bankaAcc.id,
            credit:
              Math.round(((bankaAcc.credit || 0) + numericAmount) * 100) / 100,
          }),
        });
      }

      setPayTarget(null);
      await refresh();
      showToast(`${payTarget.unvan} için ödeme kaydedildi.`);
    } catch {
      showToast("Ödeme kaydedilirken bir hata oluştu.");
    } finally {
      setSavingPayment(false);
    }
  };

  const showList = !payTarget && !companyModalOpen && !(historyTarget && activeHistory);

  return (
    <div className="space-y-6">
      {showList && (
        <>
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-lg border border-slate-200 border-l-4 border-l-[#0f294a] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0f294a]">
            Ustalar &amp; Firmalar
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Toplam <strong className="text-[#0f294a]">{companies.length}</strong> kayıt •{" "}
            <strong className="text-[#0f294a]">{filteredCompanies.length}</strong> gösteriliyor
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCompaniesCsv}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Excel (CSV)
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0f294a] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1a3a63]"
          >
            + Yeni Usta / Firma
          </button>
        </div>
      </div>

      {/* Main Card */}
      <div className="rounded-lg border border-slate-200 bg-white">
        {/* Search & Type Filter Bar */}
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Ünvan, yetkili, telefon veya adres ara..."
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-[#1d4ed8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: "all",
                  label: "Tümü",
                  activeCls: "border-[#0f294a] bg-[#0f294a] text-white",
                  idleCls: "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100",
                },
                {
                  id: "usta",
                  label: "Usta",
                  activeCls: "border-amber-600 bg-amber-600 text-white",
                  idleCls: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
                },
                {
                  id: "satici",
                  label: "Malzeme Satıcısı",
                  activeCls: "border-sky-700 bg-sky-700 text-white",
                  idleCls: "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100",
                },
                {
                  id: "diger",
                  label: "Diğer",
                  activeCls: "border-slate-700 bg-slate-700 text-white",
                  idleCls: "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100",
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
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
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
                  const historyCount = pageHistoryCounts.get(c.id) || 0;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => openHistoryDrawer(c)}
                      className="cursor-pointer transition-colors hover:bg-violet-50/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{c.unvan}</span>
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              historyCount > 0
                                ? "bg-slate-100 text-[#0f294a] border border-slate-200"
                                : "bg-slate-100 text-slate-500"
                            }`}
                            title="Geçmiş işlem sayısı"
                          >
                            {historyCount} hareket
                          </span>
                        </div>
                        {c.kod && <div className="text-xs font-mono text-slate-400">{c.kod}</div>}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-md border px-2.5 py-0.5 text-xs font-semibold ${getTypeBadgeStyle(
                            c.firmaTipi
                          )}`}
                        >
                          {c.firmaTipi || "Diğer"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                        {c.yetkili || "-"}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700 font-mono text-xs">
                        {phone}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 max-w-xs truncate" title={c.adres}>
                        {c.adres || "-"}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openHistoryDrawer(c)}
                            className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0f294a] transition-colors hover:bg-slate-50"
                          >
                            Geçmiş / Hareketler
                          </button>
                          <button
                            type="button"
                            onClick={() => openPayModal(c)}
                            className="inline-flex h-8 items-center rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                          >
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
        </>
      )}

      {/* DEDICATED PAGE: CREATE / EDIT COMPANY */}
      {!payTarget && companyModalOpen && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={closeCompanyModal}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Firma Listesine Dön
            </button>
          </div>
          <div className="w-full rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                onClick={closeCompanyModal}
                aria-label="Formu kapat"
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
                    type="tel"
                    inputMode="numeric"
                    maxLength={14}
                    value={form.cepTel}
                    onChange={(e) => setForm((prev) => ({ ...prev, cepTel: formatPhoneTR(e.target.value) }))}
                    placeholder="0533 123 45 56"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-sm tracking-wide text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Sabit Telefon
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={14}
                    value={form.telefon}
                    onChange={(e) => setForm((prev) => ({ ...prev, telefon: formatPhoneTR(e.target.value) }))}
                    placeholder="0346 123 45 56"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-sm tracking-wide text-slate-900 outline-none focus:border-blue-500"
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
                  onClick={closeCompanyModal}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={savingCompany}
                  className="h-10 rounded-xl bg-[#0f294a] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1a3a63] disabled:opacity-60"
                >
                  {savingCompany ? "Kaydediliyor..." : form.id !== null ? "Güncelle" : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DEDICATED PAGE: COMPANY HISTORY (Cari Hesap Dökümü + Stok Fişleri + Yetkili) */}
      {!payTarget && !companyModalOpen && historyTarget && activeHistory && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={closeHistory}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Firma Listesine Dön
            </button>
          </div>
          <div className="flex w-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
            {/* Page Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 sm:px-6">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {historyTarget.kod && (
                    <span className="rounded bg-[#0f294a] px-2 py-0.5 font-mono text-xs font-bold text-white">
                      {historyTarget.kod}
                    </span>
                  )}
                  <h2 className="truncate text-lg font-bold text-[#0f294a] sm:text-xl">
                    {historyTarget.unvan}
                  </h2>
                  <span
                    className={`inline-flex rounded-md border px-2.5 py-0.5 text-xs font-semibold ${getTypeBadgeStyle(
                      historyTarget.firmaTipi
                    )}`}
                  >
                    {historyTarget.firmaTipi || "Diğer"}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    Yetkili: {historyTarget.yetkili || "Belirtilmemiş"}
                  </span>
                  {(historyTarget.cepTel || historyTarget.telefon) && (
                    <span className="font-mono">
                      Tel: {historyTarget.cepTel || historyTarget.telefon}
                    </span>
                  )}
                  {historyTarget.vergiDairesi && (
                    <span>
                      V.D.: {historyTarget.vergiDairesi}
                      {historyTarget.vergiNo ? ` / ${historyTarget.vergiNo}` : ""}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openPayModal(historyTarget)}
                  className="inline-flex h-9 items-center rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                >
                  Ödeme Yap
                </button>
                <button
                  type="button"
                  onClick={closeHistory}
                  aria-label="Formu kapat"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700"
                >
                  <X className="h-4 w-4" />
                  Kapat
                </button>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4 sm:grid-cols-3 sm:px-6">
              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs font-semibold text-emerald-700">
                  Toplam Para Transferi
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900">
                  {formatTRY(activeHistory.totalTransferAmount)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {activeHistory.transfers.length} ödeme / tahsilat / transfer
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs font-semibold text-[#0f294a]">
                  Toplam Alış / Stok Fişi
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900">
                  {formatTRY(activeHistory.totalStockAmount)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {activeHistory.stocks.length} stok giriş / çıkış fişi
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs font-semibold text-amber-700">
                  Üstlendiği İş Sayısı
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900">
                  {activeHistory.sales.length} İş
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Toplam hacim: {formatTRY(activeHistory.totalSalesAmount)}
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-5 py-2.5 sm:px-6">
              {(
                [
                  {
                    id: "transfers",
                    label: "Cari Hesap Dökümü (Borç / Alacak)",
                    count: activeHistory.transfers.length + activeHistory.stocks.length,
                  },
                  {
                    id: "stocks",
                    label: "Stok Fişleri",
                    count: activeHistory.stocks.length,
                  },
                  {
                    id: "info",
                    label: "Yetkili & Firma Bilgileri",
                    count: historyTarget.yetkili ? 1 : 0,
                  },
                  {
                    id: "sales",
                    label: "Satışlar / Usta İşleri",
                    count: activeHistory.sales.length,
                  },
                ] as const
              ).map((tab) => {
                const active = historyTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHistoryTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#0f294a] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                        active ? "bg-white/20 text-white" : "bg-white text-slate-700"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {historyTab === "transfers" && (() => {
                // 1) Çek / Senet / Ciro rows for this company
                const instrumentRows = activeHistory.transfers.filter((v) => {
                  const hay = `${v.fisTuru || ""} ${v.odemeCinsi || ""} ${v.aciklama || ""}`.toLocaleLowerCase("tr-TR");
                  return hay.includes("çek") || hay.includes("cek") || hay.includes("senet") || hay.includes("ciro");
                });
                const instrumentTotal = instrumentRows.reduce(
                  (sum, v) => sum + Number(v.toplamTutar || v.tutar || 0),
                  0
                );

                // 2) Classic Cari Hesap Dökümü (chronological Borç | Alacak | Bakiye)
                type LedgerRow = {
                  key: string;
                  fisNo: string;
                  tarih: string;
                  sortKey: string;
                  hesapAdi: string;
                  makbuzNo: string;
                  belgeNo: string;
                  satisNo: string;
                  aciklama: string;
                  borc: number;
                  alacak: number;
                  bakiye: number;
                };

                const rawLedger: Omit<LedgerRow, "bakiye">[] = [];

                for (const v of activeHistory.transfers) {
                  const amt = Number(v.toplamTutar || v.tutar || 0);
                  const ft = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
                  const isAlacakSide =
                    ft.includes("alacaklandırma") ||
                    ft.includes("tahakkuk") ||
                    ft.includes("tahsilat");
                  rawLedger.push({
                    key: `av-${v.id}`,
                    fisNo: v.fisNo || String(v.id),
                    tarih: formatDateTr(v.fisTarihi),
                    sortKey: dateSortKey(v.fisTarihi),
                    hesapAdi: v.borcluHesapAdi || v.alacakliHesapAdi || "Satıcılara Borçlar",
                    makbuzNo: v.makbuzNo || "",
                    belgeNo: v.belgeNo || "",
                    satisNo: v.satisNo || "",
                    aciklama: v.aciklama || v.fisTuru || "Cari Hareket",
                    borc: isAlacakSide ? 0 : amt,
                    alacak: isAlacakSide ? amt : 0,
                  });
                }

                for (const sv of activeHistory.stocks) {
                  const amt = Number(sv.genelToplam || sv.tutar || 0);
                  if (amt <= 0) continue;
                  const ft = (sv.fisTipi || "").toLocaleLowerCase("tr-TR");
                  const isPurchase = ft.includes("giriş") || ft.includes("alış");
                  rawLedger.push({
                    key: `sv-${sv.id}`,
                    fisNo: sv.faturaNo || sv.irsaliyeNo || `STOK-${sv.id}`,
                    tarih: formatDateTr(sv.tarih),
                    sortKey: dateSortKey(sv.tarih),
                    hesapAdi: "Satıcılara Borçlar",
                    makbuzNo: sv.irsaliyeNo || "",
                    belgeNo: sv.faturaNo || "",
                    satisNo: sv.projeNo || "",
                    aciklama: sv.aciklama || sv.fisTipi || "Malzeme Hareketi",
                    borc: isPurchase ? 0 : amt,
                    alacak: isPurchase ? amt : 0,
                  });
                }

                rawLedger.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

                let running = 0;
                let totalBorc = 0;
                let totalAlacak = 0;
                const ledgerRows: LedgerRow[] = rawLedger.map((r) => {
                  totalBorc += r.borc;
                  totalAlacak += r.alacak;
                  running += r.borc - r.alacak;
                  return { ...r, bakiye: running };
                });

                const fmtNum = (n: number) =>
                  n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

                const stripInternalTags = (text?: string | null): string =>
                  (text || "").replace(/\s*\[(?:CİRO:[^\]]*|TAHSİL EDİLDİ)\]/gi, "").trim();

                const exportCompanyLedger = () => {
                  exportRowsToCsv(
                    `cari-hesap-dokumu-${historyTarget.unvan.toLowerCase().replace(/\s+/g, "-")}`,
                    ["Fiş No", "Tarih", "Hesap Adı", "Makbuz No", "Belge No", "Satış No", "Açıklama", "Borç", "Alacak", "Bakiye"],
                    ledgerRows.map((r) => [
                      r.fisNo,
                      r.tarih,
                      r.hesapAdi,
                      r.makbuzNo,
                      r.belgeNo,
                      r.satisNo,
                      r.aciklama,
                      r.borc,
                      r.alacak,
                      r.bakiye,
                    ])
                  );
                  showToast("Cari Hesap Dökümü Excel (CSV) olarak indirildi.");
                };

                const printCompanyLedger = () => {
                  const esc = (s: string) =>
                    s
                      .replace(/&/g, "&amp;")
                      .replace(/</g, "&lt;")
                      .replace(/>/g, "&gt;")
                      .replace(/"/g, "&quot;");
                  const rowsHtml =
                    ledgerRows.length === 0
                      ? `<tr><td colspan="10" style="text-align:center;color:#64748b">Kayıtlı hareket bulunmuyor.</td></tr>`
                      : ledgerRows
                          .map(
                            (r) => `<tr>
                              <td>${esc(r.fisNo)}</td>
                              <td>${esc(r.tarih)}</td>
                              <td>${esc(r.hesapAdi)}</td>
                              <td>${esc(r.makbuzNo || "-")}</td>
                              <td>${esc(r.belgeNo || "-")}</td>
                              <td>${esc(r.satisNo || "-")}</td>
                              <td>${esc(stripInternalTags(r.aciklama) || "-")}</td>
                              <td style="text-align:right">${esc(fmtNum(r.borc))}</td>
                              <td style="text-align:right">${esc(fmtNum(r.alacak))}</td>
                              <td style="text-align:right"><b>${esc(fmtNum(r.bakiye))}</b></td>
                            </tr>`
                          )
                          .join("");
                  const w = window.open("", "_blank", "width=1100,height=740");
                  if (!w) {
                    window.print();
                    return;
                  }
                  w.document.write(`<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Cari Hesap Dökümü - ${esc(historyTarget.unvan)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;font-size:12px}h1{font-size:17px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}tfoot td{background:#f8fafc;font-weight:700}@page{size:A4 landscape;margin:10mm}@media print{body{padding:0}}</style></head><body><h1>Boğaziçi Doğalgaz — Firma Cari Hesap Dökümü</h1><div><b>Firma:</b> ${esc(historyTarget.unvan)} (${esc(historyTarget.kod || "-")}) &nbsp;|&nbsp; <b>Yetkili:</b> ${esc(historyTarget.yetkili || "-")} &nbsp;|&nbsp; <b>Tel:</b> ${esc(historyTarget.cepTel || historyTarget.telefon || "-")}</div><table><thead><tr><th>Fiş No</th><th>Tarih</th><th>Hesap Adı</th><th>Makbuz No</th><th>Belge No</th><th>Satış No</th><th>Açıklama</th><th style="text-align:right">Borç</th><th style="text-align:right">Alacak</th><th style="text-align:right">Bakiye</th></tr></thead><tbody>${rowsHtml}</tbody><tfoot><tr><td colspan="7" style="text-align:right">TOPLAM</td><td style="text-align:right">${esc(fmtNum(totalBorc))}</td><td style="text-align:right">${esc(fmtNum(totalAlacak))}</td><td style="text-align:right">${esc(fmtNum(running))}</td></tr></tfoot></table></body></html>`);
                  w.document.close();
                  w.focus();
                  w.print();
                };

                return (
                  <div className="space-y-6">
                    {/* Üst Tablo: Çek / Senet / Ciro Listesi */}
                    {instrumentRows.length > 0 && (
                      <div className="rounded-2xl border border-indigo-200/80 bg-white overflow-hidden shadow-2xs">
                        <div className="flex items-center justify-between border-b border-indigo-100 bg-indigo-50/70 px-4 py-2.5">
                          <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-900">
                            Çek / Senet / Ciro Kayıtları ({instrumentRows.length})
                          </h3>
                          <span className="text-xs font-bold text-indigo-800">
                            Toplam: {fmtNum(instrumentTotal)} ₺
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[680px] text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-100/80 font-semibold text-slate-600">
                                <th className="px-3 py-2">Fiş No</th>
                                <th className="px-3 py-2">Tarih</th>
                                <th className="px-3 py-2">Ödeme Cinsi</th>
                                <th className="px-3 py-2">Vade</th>
                                <th className="px-3 py-2 text-right">Tutar</th>
                                <th className="px-3 py-2">Ciro / Açıklama</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {instrumentRows.map((v) => {
                                const amt = Number(v.toplamTutar || v.tutar || 0);
                                const isCiro = `${v.fisTuru || ""} ${v.aciklama || ""}`.toLocaleLowerCase("tr-TR").includes("ciro");
                                return (
                                  <tr key={v.id} className="hover:bg-indigo-50/30">
                                    <td className="px-3 py-2 font-mono text-slate-700">{v.fisNo}</td>
                                    <td className="px-3 py-2 whitespace-nowrap">{formatDateTr(v.fisTarihi)}</td>
                                    <td className="px-3 py-2 font-semibold text-slate-800">
                                      {v.odemeCinsi || v.fisTuru}
                                      {v.banka ? ` (${v.banka})` : ""}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">{v.vade ? formatDateTr(v.vade) : "-"}</td>
                                    <td className="px-3 py-2 text-right font-bold text-slate-900 whitespace-nowrap">
                                      {fmtNum(amt)}
                                    </td>
                                    <td className="px-3 py-2 text-slate-600">
                                      {isCiro ? "Cirodan — " : ""}
                                      {stripInternalTags(v.aciklama) || "-"}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                            <tfoot>
                              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                                <td colSpan={4} className="px-3 py-2 text-right">TOPLAM</td>
                                <td className="px-3 py-2 text-right whitespace-nowrap">{fmtNum(instrumentTotal)} ₺</td>
                                <td />
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Alt Ana Tablo: Cari Hesap Dökümü (Borç | Alacak | Bakiye) */}
                    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/90 px-4 py-3">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            Cari Hesap Dökümü — {historyTarget.unvan}
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Toplam Borç: <strong className="text-slate-900">{fmtNum(totalBorc)} ₺</strong> •
                            Toplam Alacak: <strong className="text-slate-900">{fmtNum(totalAlacak)} ₺</strong> •
                            Net Bakiye:{" "}
                            <strong className={running >= 0 ? "text-emerald-700" : "text-rose-700"}>
                              {fmtNum(running)} ₺
                            </strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={printCompanyLedger}
                            className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Yazdır
                          </button>
                          <button
                            type="button"
                            onClick={exportCompanyLedger}
                            className="inline-flex h-8 items-center rounded-md border border-emerald-300 bg-white px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                          >
                            Excel (CSV)
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[840px] text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-700">
                              <th className="px-3 py-2.5">Fiş No</th>
                              <th className="px-3 py-2.5">Tarih</th>
                              <th className="px-3 py-2.5">Hesap Adı</th>
                              <th className="px-3 py-2.5">Makbuz No</th>
                              <th className="px-3 py-2.5">Belge No</th>
                              <th className="px-3 py-2.5">Satış No</th>
                              <th className="px-3 py-2.5">Açıklama</th>
                              <th className="px-3 py-2.5 text-right">Borç</th>
                              <th className="px-3 py-2.5 text-right">Alacak</th>
                              <th className="px-3 py-2.5 text-right">Bakiye</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {ledgerRows.length === 0 ? (
                              <tr>
                                <td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-400">
                                  Bu firma / usta için kayıtlı borç veya alacak hareketi bulunamadı.
                                </td>
                              </tr>
                            ) : (
                              ledgerRows.map((r) => (
                                <tr key={r.key} className="hover:bg-violet-50/30">
                                  <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">{r.fisNo}</td>
                                  <td className="px-3 py-2 whitespace-nowrap text-slate-700">{r.tarih}</td>
                                  <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{r.hesapAdi}</td>
                                  <td className="px-3 py-2 font-mono text-slate-500 whitespace-nowrap">{r.makbuzNo || "-"}</td>
                                  <td className="px-3 py-2 font-mono text-slate-500 whitespace-nowrap">{r.belgeNo || "-"}</td>
                                  <td className="px-3 py-2 font-mono text-slate-500 whitespace-nowrap">
                                    {r.satisNo ? (
                                      <Link
                                        href={`/satislar?ara=${encodeURIComponent(r.satisNo)}`}
                                        className="font-semibold text-blue-600 hover:underline"
                                      >
                                        {r.satisNo}
                                      </Link>
                                    ) : (
                                      "-"
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-slate-800">{stripInternalTags(r.aciklama) || "-"}</td>
                                  <td className="px-3 py-2 text-right font-semibold text-slate-900 whitespace-nowrap">
                                    {fmtNum(r.borc)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-semibold text-slate-900 whitespace-nowrap">
                                    {fmtNum(r.alacak)}
                                  </td>
                                  <td
                                    className={`px-3 py-2 text-right font-bold whitespace-nowrap ${
                                      r.bakiye >= 0 ? "text-emerald-700" : "text-rose-700"
                                    }`}
                                  >
                                    {fmtNum(r.bakiye)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                          {ledgerRows.length > 0 && (
                            <tfoot>
                              <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-900">
                                <td colSpan={7} className="px-3 py-2.5 text-right uppercase">
                                  TOPLAM
                                </td>
                                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                  {fmtNum(totalBorc)}
                                </td>
                                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                  {fmtNum(totalAlacak)}
                                </td>
                                <td
                                  className={`px-3 py-2.5 text-right whitespace-nowrap ${
                                    running >= 0 ? "text-emerald-700" : "text-rose-700"
                                  }`}
                                >
                                  {fmtNum(running)}
                                </td>
                              </tr>
                            </tfoot>
                          )}
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {historyTab === "info" && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Yetkili Kişi
                    </div>
                    <div className="mt-1 text-base font-bold text-slate-900">
                      {historyTarget.yetkili || "-"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Telefon / Cep Tel
                    </div>
                    <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                      {[historyTarget.cepTel, historyTarget.telefon].filter(Boolean).join(" • ") || "-"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Vergi Dairesi / No
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {[historyTarget.vergiDairesi, historyTarget.vergiNo].filter(Boolean).join(" / ") || "-"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Firma Kodu &amp; Tipi
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {[historyTarget.kod, historyTarget.firmaTipi].filter(Boolean).join(" • ") || "-"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:col-span-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Adres
                    </div>
                    <div className="mt-1 text-sm text-slate-800">
                      {historyTarget.adres || "-"}
                    </div>
                  </div>
                  {historyTarget.aciklama && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:col-span-2">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Açıklama / Notlar
                      </div>
                      <div className="mt-1 text-sm text-slate-700">{historyTarget.aciklama}</div>
                    </div>
                  )}
                </div>
              )}

              {historyTab === "stocks" && (
                <div className="space-y-3">
                  {activeHistory.stocks.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center text-sm text-slate-500">
                      Bu firma / usta için kayıtlı malzeme alış veya satış fişi bulunamadı.
                    </div>
                  ) : (
                    activeHistory.stocks.map((sv) => {
                      const docNo =
                        sv.faturaNo || sv.irsaliyeNo || sv.siparisNo || `STOK-#${sv.id}`;
                      const isEntry = (sv.fisTipi || "")
                        .toLocaleLowerCase("tr-TR")
                        .includes("giriş");
                      const lineCount = sv.lines?.length || 0;
                      return (
                        <div
                          key={sv.id}
                          className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:border-sky-200"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
                                    isEntry
                                      ? "bg-sky-100 text-sky-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {sv.fisTipi}
                                </span>
                                <span className="font-mono text-xs text-slate-600">
                                  {docNo}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                                <span>{formatDateTr(sv.tarih)}</span>
                                {sv.depo && <span>Depo: {sv.depo}</span>}
                                {lineCount > 0 && <span>{lineCount} kalem</span>}
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="text-base font-bold text-slate-900">
                                {formatTRY(sv.genelToplam || sv.tutar)}
                              </div>
                              {sv.kdv > 0 && (
                                <div className="text-[11px] text-slate-400">
                                  KDV: {formatTRY(sv.kdv)}
                                </div>
                              )}
                            </div>
                          </div>
                          {sv.aciklama && (
                            <p className="mt-2.5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                              {sv.aciklama}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {historyTab === "sales" && (
                <div className="space-y-3">
                  {activeHistory.sales.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center text-sm text-slate-500">
                      Bu firma / ustanın üstlendiği proje veya satış kaydı bulunamadı.
                    </div>
                  ) : (
                    activeHistory.sales.map((s) => {
                      const statusLabel = s.iptal
                        ? "İptal"
                        : s.closed
                          ? "Tamamlandı"
                          : s.beklemede
                            ? "Beklemede"
                            : "Devam Ediyor";
                      const statusCls = s.iptal
                        ? "bg-rose-100 text-rose-800"
                        : s.closed
                          ? "bg-emerald-100 text-emerald-800"
                          : s.beklemede
                            ? "bg-amber-100 text-amber-800"
                            : "bg-blue-100 text-blue-800";
                      return (
                        <div
                          key={s.id}
                          className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:border-amber-200"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {s.customerId ? (
                                  <Link
                                    href={`/musteriler?id=${s.customerId}`}
                                    className="font-semibold text-slate-900 hover:text-violet-700 hover:underline"
                                  >
                                    {s.customerName || "Müşteri"}
                                  </Link>
                                ) : (
                                  <span className="font-semibold text-slate-900">
                                    {s.customerName || "Müşteri"}
                                  </span>
                                )}
                                {s.saleNo && (
                                  <Link
                                    href={`/satislar?id=${s.id}&ara=${encodeURIComponent(s.saleNo)}`}
                                    className="font-mono text-xs font-semibold text-blue-600 hover:underline"
                                  >
                                    #{s.saleNo}
                                  </Link>
                                )}
                                <span
                                  className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${statusCls}`}
                                >
                                  {statusLabel}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                                <span>{formatDateTr(s.saleDate)}</span>
                                {s.stageName && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                                    {s.stageName}
                                  </span>
                                )}
                                {(s.satisIsAdi || s.neighborhood) && (
                                  <span>{s.satisIsAdi || s.neighborhood}</span>
                                )}
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="text-base font-bold text-slate-900">
                                {formatTRY(s.totalAmount)}
                              </div>
                              {s.paidAmount > 0 && (
                                <div className="text-[11px] text-emerald-600">
                                  Tahsil: {formatTRY(s.paidAmount)}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED PAGE: QUICK PAYMENT */}
      {payTarget && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Geri Dön
            </button>
          </div>
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Ödeme Yap</h2>
                <p className="text-xs text-slate-500">{payTarget.unvan}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                aria-label="Ödeme sayfasını kapat"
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
                <MoneyInput
                  required
                  value={payAmount}
                  onValueChange={(formatted) => setPayAmount(formatted)}
                  placeholder="Örn: 48.000"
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
