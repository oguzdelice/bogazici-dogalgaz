"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Landmark,
  PlusCircle,
  Repeat2,
  Search,
  Trash2,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import { MoneyInput } from "@/components/MoneyInput";
import type { AccountItem, AccountVoucher } from "@/types/gaspro";

const PAGE_SIZE = 50;

type TabKey = "kasa" | "cari" | "cek" | "hareketler";

type VoucherKind =
  | "Tahsilat Fişi"
  | "Gelir Fişi"
  | "Ödeme Fişi"
  | "Gider Fişi"
  | "Usta Hakedişi Ödemesi";

const PAYMENT_METHODS = ["Peşin", "Senet", "Çek"] as const;

type InstrumentType = "Çek" | "Senet";
type InstrumentStatus = "Portföyde" | "Ciro Edildi" | "Tahsil Edildi";

interface VoucherFormState {
  fisTuru: VoucherKind;
  counterparty: string;
  odemeCinsi: string;
  tutar: string;
  fisTarihi: string;
  aciklama: string;
}

interface DebitFormState {
  mode: "debit" | "credit";
  targetType: "Müşteri" | "Firma";
  search: string;
  accountId: string;
  counterparty: string;
  tutar: string;
  fisTarihi: string;
  aciklama: string;
}

interface InstrumentFormState {
  tur: InstrumentType;
  belgeNo: string;
  vade: string;
  counterparty: string;
  banka: string;
  sube: string;
  tutar: string;
  aciklama: string;
}

interface CiroFormState {
  voucherId: string;
  targetFirma: string;
  tarih: string;
  aciklama: string;
}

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

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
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

function normalizeAccountLabel(name: string): string {
  return name
    .replace(/\s*\((Müşteri|Tedarikçi|Firma|Usta|Firma\/Usta)\)\s*$/i, "")
    .trim()
    .toLocaleLowerCase("tr-TR");
}

function isIncomeVoucher(fisTuru: string): boolean {
  const lower = (fisTuru || "").toLocaleLowerCase("tr-TR");
  return (
    lower.includes("tahsilat") ||
    lower.includes("gelir") ||
    lower.includes("çek girişi") ||
    lower.includes("senet girişi")
  );
}

function isDebitVoucher(fisTuru: string): boolean {
  const lower = (fisTuru || "").toLocaleLowerCase("tr-TR");
  return lower.includes("borçlandır") || lower.includes("borclandir");
}

function isCiroVoucher(fisTuru: string): boolean {
  const lower = (fisTuru || "").toLocaleLowerCase("tr-TR");
  return lower.includes("ciro");
}

function isUstaVoucher(fisTuru: string): boolean {
  const lower = (fisTuru || "").toLocaleLowerCase("tr-TR");
  return lower.includes("usta") || lower.includes("hakediş") || lower.includes("hakedis");
}

function isInstrumentRecord(v: AccountVoucher): boolean {
  const lowerType = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
  const lowerPay = (v.odemeCinsi || "").toLocaleLowerCase("tr-TR");
  if (lowerType.includes("ciro")) return false;
  if (lowerType.includes("çek girişi") || lowerType.includes("senet girişi")) return true;
  if (lowerPay === "çek" || lowerPay === "senet") return true;
  return false;
}

function getInstrumentType(v: AccountVoucher): InstrumentType {
  const combined = `${v.fisTuru || ""} ${v.odemeCinsi || ""}`.toLocaleLowerCase("tr-TR");
  return combined.includes("senet") ? "Senet" : "Çek";
}

function getInstrumentStatus(v: AccountVoucher): {
  status: InstrumentStatus;
  ciroTarget: string | null;
} {
  const desc = v.aciklama || "";
  const ciroMatch = /\[CİRO:\s*([^\]]+)\]/i.exec(desc);
  if (ciroMatch) {
    return { status: "Ciro Edildi", ciroTarget: ciroMatch[1].trim() };
  }
  if (/\[TAHSİL EDİLDİ\]/i.test(desc)) {
    return { status: "Tahsil Edildi", ciroTarget: null };
  }
  return { status: "Portföyde", ciroTarget: null };
}

function nextVoucherNo(fisNos: string[], prefix = "FIS"): string {
  let maxNum = 0;
  for (const code of fisNos) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(maxNum + 1).padStart(3, "0")}`;
}

function createInitialVoucherForm(
  fisTuru: VoucherKind = "Tahsilat Fişi",
  counterparty = ""
): VoucherFormState {
  return {
    fisTuru,
    counterparty,
    odemeCinsi: "Peşin",
    tutar: "",
    fisTarihi: todayIso(),
    aciklama: "",
  };
}

function createInitialDebitForm(
  account?: AccountItem,
  mode: "debit" | "credit" = "debit"
): DebitFormState {
  const cleanName = account
    ? account.name.replace(/\s*\((Müşteri|Tedarikçi|Firma|Usta)\)\s*$/i, "").trim()
    : "";
  return {
    mode,
    targetType: account?.type === "Firma/Usta" ? "Firma" : "Müşteri",
    search: "",
    accountId: account ? String(account.id) : "",
    counterparty: cleanName,
    tutar: "",
    fisTarihi: todayIso(),
    aciklama: "",
  };
}

function createInitialInstrumentForm(
  turResolver?: () => InstrumentType
): InstrumentFormState {
  return {
    tur: turResolver ? turResolver() : "Çek",
    belgeNo: "",
    vade: todayIso(),
    counterparty: "",
    banka: "",
    sube: "",
    tutar: "",
    aciklama: "",
  };
}

function createInitialCiroForm(voucherId = ""): CiroFormState {
  return {
    voucherId,
    targetFirma: "",
    tarih: todayIso(),
    aciklama: "",
  };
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
      alacakliHesapAdi:
        counterparty || (fisTuru === "Tahsilat Fişi" ? "Müşteri Alacakları" : "Diğer Gelirler"),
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
  if (yeniParam === "1" || yeniParam === "tahsilat" || tabParam === "tahsilat") {
    return "Tahsilat Fişi";
  }
  if (yeniParam === "gider" || yeniParam === "odeme") return "Ödeme Fişi";
  if (yeniParam === "hakedis") return "Usta Hakedişi Ödemesi";
  return null;
}

function isInitialDebitYeni(yeniParam: string | null): boolean {
  return yeniParam === "borclandir" || yeniParam === "borclandirma";
}

function isInitialInstrumentYeni(yeniParam: string | null): boolean {
  return yeniParam === "cek" || yeniParam === "senet";
}

function getInitialTab(tabParam: string | null): TabKey {
  if (tabParam === "cari") return "cari";
  if (tabParam === "kasa") return "kasa";
  if (tabParam === "cek" || tabParam === "senet" || tabParam === "ceksenet") return "cek";
  return "hareketler";
}

type VoucherTypeFilter = "all" | "income" | "expense" | "debit" | "cek" | "ciro" | "usta";

/**
 * Sidebar `?sekme=` -> tab + voucher filter:
 * tahsilat -> Tüm İşlemler (Tahsilat / Gelir), odeme -> Tüm İşlemler (Ödeme / Gider),
 * borclandirma -> Tüm İşlemler (Borçlandırma), ceksenet -> Çek & Senet / Ciro, cari / kasa / hareketler.
 */
function getSekmeTarget(
  sekmeParam: string | null
): { tab: TabKey; filter: VoucherTypeFilter } | null {
  switch (sekmeParam) {
    case "tahsilat":
      return { tab: "hareketler", filter: "income" };
    case "odeme":
      return { tab: "hareketler", filter: "expense" };
    case "borclandirma":
      return { tab: "hareketler", filter: "debit" };
    case "ceksenet":
    case "cek":
    case "senet":
      return { tab: "cek", filter: "all" };
    case "cari":
      return { tab: "cari", filter: "all" };
    case "kasa":
      return { tab: "kasa", filter: "all" };
    case "hareketler":
      return { tab: "hareketler", filter: "all" };
    default:
      return null;
  }
}

function resolveAccTypeFromParam(
  tipParam: string | null
): "all" | "Müşteri" | "Firma/Usta" {
  const norm = (tipParam || "").trim().toLocaleLowerCase("tr-TR");
  if (norm === "musteri" || norm === "müşteri") return "Müşteri";
  if (norm === "firma" || norm === "usta" || norm === "firma/usta") return "Firma/Usta";
  return "all";
}

function HesaplarContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const yeniParam = searchParams.get("yeni");
  const tabParam = searchParams.get("tab");
  const sekmeParam = searchParams.get("sekme");
  const araParam = searchParams.get("ara") || "";
  const tipParam = searchParams.get("tip");
  const bakiyeParam = searchParams.get("bakiye");
  const sekmeTarget = getSekmeTarget(sekmeParam);

  const { data, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();

  const initialModalKind = getInitialModalKind(yeniParam, tabParam);
  const [activeTab, setActiveTab] = useState<TabKey>(
    () => sekmeTarget?.tab ?? getInitialTab(tabParam)
  );

  // Modals
  const [voucherModalOpen, setVoucherModalOpen] = useState<boolean>(initialModalKind !== null);
  const [voucherForm, setVoucherForm] = useState<VoucherFormState>(() =>
    createInitialVoucherForm(initialModalKind ?? "Tahsilat Fişi")
  );
  const [debitModalOpen, setDebitModalOpen] = useState<boolean>(() =>
    isInitialDebitYeni(yeniParam)
  );
  const [debitForm, setDebitForm] = useState<DebitFormState>(() => createInitialDebitForm());
  const [instrumentModalOpen, setInstrumentModalOpen] = useState<boolean>(() =>
    isInitialInstrumentYeni(yeniParam)
  );
  const [instrumentForm, setInstrumentForm] = useState<InstrumentFormState>(() =>
    createInitialInstrumentForm(() => (yeniParam === "senet" ? "Senet" : "Çek"))
  );
  const [ciroModalOpen, setCiroModalOpen] = useState(false);
  const [ciroForm, setCiroForm] = useState<CiroFormState>(() => createInitialCiroForm());
  const [ledgerAccount, setLedgerAccount] = useState<AccountItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Filters - Cari Hesaplar
  const [accQuery, setAccQuery] = useState(araParam);
  const [accTypeFilter, setAccTypeFilter] = useState<"all" | "Müşteri" | "Firma/Usta">(() =>
    resolveAccTypeFromParam(tipParam)
  );
  const [onlyWithBalance, setOnlyWithBalance] = useState(bakiyeParam === "1");
  const [accPage, setAccPage] = useState(1);

  // Filters - Çek & Senet
  const [cekQuery, setCekQuery] = useState(araParam);
  const [cekStatusFilter, setCekStatusFilter] = useState<"all" | InstrumentStatus>("all");

  // Filters - Tüm Hareketler
  const [voucherQuery, setVoucherQuery] = useState(araParam);
  const [voucherTypeFilter, setVoucherTypeFilter] = useState<VoucherTypeFilter>(
    () => sekmeTarget?.filter ?? "all"
  );
  const [voucherPage, setVoucherPage] = useState(1);

  const stripYeniParam = useCallback(() => {
    if (!searchParams.has("yeni")) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete("yeni");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [searchParams, router, pathname]);

  const closeVoucherModal = useCallback(() => {
    setVoucherModalOpen(false);
    stripYeniParam();
  }, [stripYeniParam]);

  const closeDebitModal = useCallback(() => {
    setDebitModalOpen(false);
    stripYeniParam();
  }, [stripYeniParam]);

  const closeInstrumentModal = useCallback(() => {
    setInstrumentModalOpen(false);
    stripYeniParam();
  }, [stripYeniParam]);

  // Sync URL query params cleanly during render
  const urlKey = `${yeniParam ?? ""}|${tabParam ?? ""}|${sekmeParam ?? ""}|${araParam}|${tipParam ?? ""}|${bakiyeParam ?? ""}`;
  const [prevUrlKey, setPrevUrlKey] = useState(urlKey);
  if (prevUrlKey !== urlKey) {
    const prevParts = prevUrlKey.split("|");
    setPrevUrlKey(urlKey);
    const nextKind = getInitialModalKind(yeniParam, tabParam);
    if (nextKind) {
      setVoucherForm(createInitialVoucherForm(nextKind));
      setVoucherModalOpen(true);
    } else if (isInitialDebitYeni(yeniParam)) {
      setDebitForm(createInitialDebitForm());
      setDebitModalOpen(true);
    } else if (isInitialInstrumentYeni(yeniParam)) {
      setInstrumentForm(createInitialInstrumentForm(() => (yeniParam === "senet" ? "Senet" : "Çek")));
      setInstrumentModalOpen(true);
    }
    if (tabParam && ["kasa", "cari", "cek", "hareketler"].includes(tabParam)) {
      setActiveTab(tabParam as TabKey);
    }
    if (sekmeTarget) {
      setActiveTab(sekmeTarget.tab);
      setVoucherTypeFilter(sekmeTarget.filter);
      setVoucherPage(1);
    } else if (!tabParam && prevParts[2]) {
      // Left a ?sekme= submenu for plain /hesaplar -> back to default view
      setActiveTab("hareketler");
      setVoucherTypeFilter("all");
      setVoucherPage(1);
    }
    if (prevParts[3] !== araParam) {
      setAccQuery(araParam);
      setCekQuery(araParam);
      setVoucherQuery(araParam);
      setAccPage(1);
      setVoucherPage(1);
    }
    if (prevParts[4] !== (tipParam ?? "")) {
      setAccTypeFilter(resolveAccTypeFromParam(tipParam));
      setAccPage(1);
    }
    if (prevParts[5] !== (bakiyeParam ?? "")) {
      setOnlyWithBalance(bakiyeParam === "1");
      setAccPage(1);
    }
  }

  // Close active modal on Escape key
  useEffect(() => {
    const hasOpenModal =
      voucherModalOpen ||
      debitModalOpen ||
      instrumentModalOpen ||
      ciroModalOpen ||
      ledgerAccount !== null;
    if (!hasOpenModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (ledgerAccount) setLedgerAccount(null);
        else if (ciroModalOpen) setCiroModalOpen(false);
        else if (instrumentModalOpen) closeInstrumentModal();
        else if (debitModalOpen) closeDebitModal();
        else if (voucherModalOpen) closeVoucherModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    voucherModalOpen,
    debitModalOpen,
    instrumentModalOpen,
    ciroModalOpen,
    ledgerAccount,
    closeInstrumentModal,
    closeDebitModal,
    closeVoucherModal,
  ]);

  const accounts = useMemo(() => data?.accounts || [], [data?.accounts]);
  const vouchers = useMemo(() => data?.accountVouchers || [], [data?.accountVouchers]);
  const customers = useMemo(() => data?.customers || [], [data?.customers]);
  const companies = useMemo(() => data?.companies || [], [data?.companies]);

  const kasaBankAccounts = useMemo(
    () => accounts.filter((a) => a.type === "Kasa" || a.type === "Banka"),
    [accounts]
  );

  const cariAccounts = useMemo(
    () => accounts.filter((a) => a.type === "Müşteri" || a.type === "Firma/Usta"),
    [accounts]
  );

  const instrumentVouchers = useMemo(() => {
    return [...vouchers]
      .filter(isInstrumentRecord)
      .sort((a, b) => (a.vade || a.fisTarihi || "").localeCompare(b.vade || b.fisTarihi || ""));
  }, [vouchers]);

  const portfolioInstruments = useMemo(
    () => instrumentVouchers.filter((v) => getInstrumentStatus(v).status === "Portföyde"),
    [instrumentVouchers]
  );

  // Summary metrics
  const summary = useMemo(() => {
    let nakitKasa = 0;
    let kasaDebit = 0;
    let kasaCredit = 0;
    let banka = 0;
    let bankaDebit = 0;
    let bankaCredit = 0;
    let musteriAlacak = 0;
    let ustaFirmaBorc = 0;

    for (const a of accounts) {
      const deb = a.debit || 0;
      const cred = a.credit || 0;
      const net = deb - cred;
      if (a.type === "Kasa") {
        nakitKasa += net;
        kasaDebit += deb;
        kasaCredit += cred;
      } else if (a.type === "Banka") {
        banka += net;
        bankaDebit += deb;
        bankaCredit += cred;
      } else if (a.type === "Müşteri") {
        musteriAlacak += net;
      } else if (a.type === "Firma/Usta") {
        ustaFirmaBorc += cred - deb;
      }
    }

    let portfoyTutar = 0;
    let portfoyAdet = 0;
    let ciroTutar = 0;
    let tahsilTutar = 0;
    for (const v of instrumentVouchers) {
      const amt = v.toplamTutar || v.tutar || 0;
      const st = getInstrumentStatus(v).status;
      if (st === "Portföyde") {
        portfoyTutar += amt;
        portfoyAdet += 1;
      } else if (st === "Ciro Edildi") {
        ciroTutar += amt;
      } else {
        tahsilTutar += amt;
      }
    }

    return {
      nakitKasa,
      kasaDebit,
      kasaCredit,
      banka,
      bankaDebit,
      bankaCredit,
      musteriAlacak,
      ustaFirmaBorc,
      portfoyTutar,
      portfoyAdet,
      ciroTutar,
      tahsilTutar,
    };
  }, [accounts, instrumentVouchers]);

  // Suggestions for counterparty inputs
  const counterpartySuggestions = useMemo(() => {
    const set = new Set<string>();
    const preferCustomers = isIncomeVoucher(voucherForm.fisTuru);
    if (preferCustomers) {
      for (const c of customers) if (c.fullName) set.add(c.fullName);
      for (const a of cariAccounts) if (a.type === "Müşteri") set.add(a.name);
      for (const co of companies) if (co.unvan) set.add(co.unvan);
    } else {
      for (const co of companies) if (co.unvan) set.add(co.unvan);
      for (const a of cariAccounts) if (a.type === "Firma/Usta") set.add(a.name);
      for (const c of customers) if (c.fullName) set.add(c.fullName);
    }
    return Array.from(set).slice(0, 150);
  }, [customers, companies, cariAccounts, voucherForm.fisTuru]);

  const firmaSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const co of companies) if (co.unvan) set.add(co.unvan);
    for (const a of cariAccounts) {
      if (a.type === "Firma/Usta") {
        set.add(a.name.replace(/\s*\((Tedarikçi|Firma|Usta|Firma\/Usta)\)\s*$/i, "").trim());
      }
    }
    return Array.from(set).slice(0, 150);
  }, [companies, cariAccounts]);

  const allCounterpartySuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const c of customers) if (c.fullName) set.add(c.fullName);
    for (const co of companies) if (co.unvan) set.add(co.unvan);
    for (const a of cariAccounts) {
      set.add(a.name.replace(/\s*\((Müşteri|Tedarikçi|Firma|Usta)\)\s*$/i, "").trim());
    }
    return Array.from(set).slice(0, 200);
  }, [customers, companies, cariAccounts]);

  // Kasa & Banka recent movements
  const kasaBankVouchers = useMemo(() => {
    const kbCodes = new Set(kasaBankAccounts.map((a) => a.code.trim()));
    return [...vouchers]
      .filter((v) => {
        if (isDebitVoucher(v.fisTuru) || isCiroVoucher(v.fisTuru)) return false;
        const bCode = (v.borcluHesapKodu || "").trim();
        const aCode = (v.alacakliHesapKodu || "").trim();
        if (kbCodes.has(bCode) || kbCodes.has(aCode)) return true;
        const pay = (v.odemeCinsi || "").toLocaleLowerCase("tr-TR");
        return (
          pay === "peşin" ||
          pay === "nakit" ||
          pay.includes("banka") ||
          pay.includes("havale") ||
          pay.includes("eft") ||
          pay.includes("kart") ||
          !v.odemeCinsi
        );
      })
      .sort((a, b) => (b.fisTarihi || "").localeCompare(a.fisTarihi || "") || b.id - a.id)
      .slice(0, 25);
  }, [vouchers, kasaBankAccounts]);

  // Filtered Cari Accounts
  const filteredCariAccounts = useMemo(() => {
    const q = accQuery.trim().toLocaleLowerCase("tr-TR");
    return cariAccounts.filter((a) => {
      const bal = (a.debit || 0) - (a.credit || 0);
      if (onlyWithBalance && Math.abs(bal) < 0.01) return false;
      if (accTypeFilter !== "all" && a.type !== accTypeFilter) return false;
      if (!q) return true;
      const haystack = `${a.code} ${a.name} ${a.type}`.toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [cariAccounts, accQuery, onlyWithBalance, accTypeFilter]);

  const accTotalPages = Math.max(1, Math.ceil(filteredCariAccounts.length / PAGE_SIZE));
  const currentAccPage = Math.min(accPage, accTotalPages);
  const paginatedCariAccounts = useMemo(
    () =>
      filteredCariAccounts.slice((currentAccPage - 1) * PAGE_SIZE, currentAccPage * PAGE_SIZE),
    [filteredCariAccounts, currentAccPage]
  );

  // Filtered Instruments
  const filteredInstruments = useMemo(() => {
    const q = cekQuery.trim().toLocaleLowerCase("tr-TR");
    return instrumentVouchers.filter((v) => {
      const { status, ciroTarget } = getInstrumentStatus(v);
      if (cekStatusFilter !== "all" && status !== cekStatusFilter) return false;
      if (!q) return true;
      const haystack = [
        v.belgeNo,
        v.fisNo,
        v.fisTuru,
        v.musteriAdi,
        v.firmaAdi,
        v.banka,
        v.senetSubesi,
        v.aciklama,
        ciroTarget,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [instrumentVouchers, cekQuery, cekStatusFilter]);

  // Filtered All Vouchers
  const filteredVouchers = useMemo(() => {
    const q = voucherQuery.trim().toLocaleLowerCase("tr-TR");
    return [...vouchers]
      .sort((a, b) => (b.fisTarihi || "").localeCompare(a.fisTarihi || "") || b.id - a.id)
      .filter((v) => {
        if (voucherTypeFilter === "income" && !isIncomeVoucher(v.fisTuru)) return false;
        if (
          voucherTypeFilter === "expense" &&
          (isIncomeVoucher(v.fisTuru) || isDebitVoucher(v.fisTuru) || isCiroVoucher(v.fisTuru))
        ) {
          return false;
        }
        if (voucherTypeFilter === "debit" && !isDebitVoucher(v.fisTuru)) return false;
        if (voucherTypeFilter === "cek" && !isInstrumentRecord(v)) return false;
        if (voucherTypeFilter === "ciro" && !isCiroVoucher(v.fisTuru)) return false;
        if (voucherTypeFilter === "usta" && !isUstaVoucher(v.fisTuru)) return false;
        if (!q) return true;
        const haystack = [
          v.fisNo,
          v.belgeNo,
          v.fisTuru,
          v.musteriAdi,
          v.firmaAdi,
          v.aciklama,
          v.odemeCinsi,
          v.banka,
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

  // Ekstre vouchers for selected account
  const matchedLedgerVouchers = useMemo<AccountVoucher[]>(() => {
    if (!ledgerAccount) return [];
    const accCode = ledgerAccount.code.trim();
    const rawName = ledgerAccount.name.trim().toLocaleLowerCase("tr-TR");
    const cleanName = normalizeAccountLabel(ledgerAccount.name);

    return vouchers
      .filter((v) => {
        if (accCode && (v.borcluHesapKodu || "").trim() === accCode) return true;
        if (accCode && (v.alacakliHesapKodu || "").trim() === accCode) return true;
        const fields = [v.musteriAdi, v.firmaAdi, v.borcluHesapAdi, v.alacakliHesapAdi]
          .filter(Boolean)
          .map((s) => (s || "").toLocaleLowerCase("tr-TR"));
        return fields.some(
          (f) => (cleanName && f.includes(cleanName)) || (rawName && f.includes(rawName))
        );
      })
      .sort((a, b) => (b.fisTarihi || "").localeCompare(a.fisTarihi || "") || b.id - a.id);
  }, [ledgerAccount, vouchers]);

  // Helper to match an AccountItem by id or counterparty name
  const findMatchingAccount = (
    name: string,
    preferredId?: string,
    allowedTypes?: Array<AccountItem["type"]>
  ): AccountItem | undefined => {
    if (preferredId) {
      const byId = accounts.find((a) => String(a.id) === preferredId);
      if (byId) return byId;
    }
    const clean = normalizeAccountLabel(name);
    if (!clean) return undefined;
    return accounts.find((a) => {
      if (allowedTypes && !allowedTypes.includes(a.type)) return false;
      const accClean = normalizeAccountLabel(a.name);
      return accClean === clean || accClean.includes(clean) || clean.includes(accClean);
    });
  };

  // Modal openers
  const openVoucherModal = (kind: VoucherKind, counterparty = "") => {
    setVoucherForm(createInitialVoucherForm(kind, counterparty));
    setVoucherModalOpen(true);
  };

  const openDebitModal = (account?: AccountItem, mode: "debit" | "credit" = "debit") => {
    setDebitForm(createInitialDebitForm(account, mode));
    setDebitModalOpen(true);
  };

  const openInstrumentModal = () => {
    setInstrumentForm(createInitialInstrumentForm());
    setInstrumentModalOpen(true);
  };

  const openCiroModal = (voucher?: AccountVoucher) => {
    const defaultId = voucher
      ? String(voucher.id)
      : portfolioInstruments[0]
        ? String(portfolioInstruments[0].id)
        : "";
    setCiroForm(createInitialCiroForm(defaultId));
    setCiroModalOpen(true);
  };

  // Helper: deduct customer payment across open sales (FIFO) so Müşteriler & Satışlar debt updates immediately
  const applyPaymentToCustomerSales = async (counterpartyName: string, amount: number) => {
    const cleanName = counterpartyName.trim().toLocaleLowerCase("tr-TR");
    if (!cleanName || amount <= 0) return;

    const allSales = data?.sales || [];
    const matchedCust = customers.find(
      (c) => (c.fullName || "").trim().toLocaleLowerCase("tr-TR") === cleanName
    );

    const openSales = allSales
      .filter((s) => {
        if (s.iptal) return false;
        const rem = (s.totalAmount || 0) - (s.paidAmount || 0);
        if (rem <= 0) return false;
        if (matchedCust && s.customerId === matchedCust.id) return true;
        return (s.customerName || "").trim().toLocaleLowerCase("tr-TR") === cleanName;
      })
      .sort((a, b) => (a.saleDate || "").localeCompare(b.saleDate || "") || a.id - b.id);

    let left = amount;
    const bulkUpdates: Array<{ id: number; paidAmount: number }> = [];
    for (const s of openSales) {
      if (left <= 0) break;
      const rem = Math.max(0, (s.totalAmount || 0) - (s.paidAmount || 0));
      const applied = Math.min(rem, left);
      if (applied > 0) {
        const nextPaid = Math.round(((s.paidAmount || 0) + applied) * 100) / 100;
        bulkUpdates.push({ id: s.id, paidAmount: nextPaid });
        left = Math.round((left - applied) * 100) / 100;
      }
    }

    if (bulkUpdates.length > 0) {
      await fetch("/api/gaspro/sales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bulkUpdates }),
      });
    }
  };

  // Handlers
  const handleSaveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseTurkishNumber(voucherForm.tutar);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast("Lütfen geçerli bir tutar giriniz.");
      return;
    }

    setSaving(true);
    try {
      const cp = voucherForm.counterparty.trim();
      const mapping = buildAccountMapping(voucherForm.fisTuru, voucherForm.odemeCinsi, cp);
      const res = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: voucherForm.fisTuru,
          fisNo: nextVoucherNo(vouchers.map((v) => v.fisNo)),
          fisTarihi: voucherForm.fisTarihi || todayIso(),
          ...mapping,
          odemeCinsi: voucherForm.odemeCinsi,
          tutar: numericAmount,
          kdvTutari: 0,
          toplamTutar: numericAmount,
          aciklama: voucherForm.aciklama.trim(),
        }),
      });
      if (!res.ok) throw new Error("Fiş kaydedilemedi");

      // Sync matching cari account balance & customer open sales debt if found
      if (cp) {
        if (voucherForm.fisTuru === "Tahsilat Fişi") {
          await applyPaymentToCustomerSales(cp, numericAmount);
          const matched = findMatchingAccount(cp, undefined, ["Müşteri", "Firma/Usta"]);
          if (matched) {
            await fetch("/api/gaspro/accounts", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                id: matched.id,
                credit: (matched.credit || 0) + numericAmount,
              }),
            });
          }
        } else if (
          voucherForm.fisTuru === "Ödeme Fişi" ||
          voucherForm.fisTuru === "Usta Hakedişi Ödemesi"
        ) {
          const matched = findMatchingAccount(cp, undefined, ["Firma/Usta"]);
          if (matched) {
            await fetch("/api/gaspro/accounts", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                id: matched.id,
                debit: (matched.debit || 0) + numericAmount,
              }),
            });
          }
        }
      }

      closeVoucherModal();
      setVoucherForm(createInitialVoucherForm("Tahsilat Fişi"));
      await refresh();
      showToast(`${voucherForm.fisTuru} başarıyla kaydedildi.`);
    } catch {
      showToast("Finans hareketi kaydedilirken bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDebit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isCreditMode = debitForm.mode === "credit";
    const numericAmount = parseTurkishNumber(debitForm.tutar);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast(
        isCreditMode
          ? "Lütfen geçerli bir alacak tutarı giriniz."
          : "Lütfen geçerli bir borç tutarı giriniz."
      );
      return;
    }

    const isCustomer = debitForm.targetType === "Müşteri";
    const expectedAccountType = isCustomer ? "Müşteri" : "Firma/Usta";
    const cpName = debitForm.counterparty.trim();

    if (!cpName) {
      showToast(
        isCustomer
          ? "Lütfen müşteri seçiniz."
          : "Lütfen firma seçiniz."
      );
      return;
    }

    const matchedAccount = findMatchingAccount(
      cpName,
      debitForm.accountId,
      [expectedAccountType]
    );

    const nextCodeForPrefix = (prefix: string) => {
      let maxNum = 0;
      for (const acc of accounts) {
        const m = new RegExp(`^${prefix}\\.(\\d+)$`).exec((acc.code || "").trim());
        if (m) {
          const n = Number(m[1]);
          if (Number.isFinite(n) && n > maxNum) maxNum = n;
        }
      }
      return `${prefix}.${String(maxNum + 1).padStart(3, "0")}`;
    };

    setSaving(true);
    try {
      const accountCode =
        matchedAccount?.code || nextCodeForPrefix(isCustomer ? "120" : "320");

      const voucherRes = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: isCreditMode ? "Alacaklandırma Fişi" : "Borçlandırma Fişi",
          fisNo: nextVoucherNo(vouchers.map((v) => v.fisNo), isCreditMode ? "ALC" : "BRC"),
          fisTarihi: debitForm.fisTarihi || todayIso(),
          borcluHesapKodu: isCreditMode ? "610.01" : accountCode,
          borcluHesapAdi: isCreditMode ? "İade / Alacaklandırma" : matchedAccount?.name || cpName,
          alacakliHesapKodu: isCreditMode ? accountCode : "600.01",
          alacakliHesapAdi: isCreditMode ? matchedAccount?.name || cpName : "Satış / Hizmet Gelirleri",
          musteriAdi: isCustomer ? cpName : "",
          firmaAdi: isCustomer ? "" : cpName,
          odemeCinsi: isCreditMode ? "Cari Alacaklandırma" : "Cari Borçlandırma",
          tutar: numericAmount,
          kdvTutari: 0,
          toplamTutar: numericAmount,
          aciklama:
            debitForm.aciklama.trim() ||
            (isCreditMode ? "Cari hesap alacaklandırma" : "Cari hesap borçlandırma"),
        }),
      });
      if (!voucherRes.ok) throw new Error("Fiş kaydedilemedi");

      if (matchedAccount) {
        const patchRes = await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isCreditMode
              ? { id: matchedAccount.id, credit: (matchedAccount.credit || 0) + numericAmount }
              : { id: matchedAccount.id, debit: (matchedAccount.debit || 0) + numericAmount }
          ),
        });
        if (!patchRes.ok) throw new Error("Cari hesap bakiyesi güncellenemedi");
      } else {
        const createAccRes = await fetch("/api/gaspro/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: expectedAccountType,
            code: accountCode,
            name: cpName,
            debit: isCreditMode ? 0 : numericAmount,
            credit: isCreditMode ? numericAmount : 0,
            currency: "TRY",
            aktif: true,
          }),
        });
        if (!createAccRes.ok) throw new Error("Cari hesap kartı oluşturulamadı");
      }

      if (isCreditMode && isCustomer) {
        await applyPaymentToCustomerSales(cpName, numericAmount);
      }

      closeDebitModal();
      setDebitForm(createInitialDebitForm());
      await refresh();
      showToast(
        isCreditMode
          ? `${cpName} hesabı ${formatCurrencyTR(numericAmount)} alacaklandırıldı.`
          : `${cpName} hesabı ${formatCurrencyTR(numericAmount)} borçlandırıldı.`
      );
    } catch {
      showToast("Cari işlem kaydedilirken bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInstrument = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseTurkishNumber(instrumentForm.tutar);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast("Lütfen geçerli bir tutar giriniz.");
      return;
    }
    if (!instrumentForm.counterparty.trim()) {
      showToast("Lütfen müşteri veya firma adını giriniz.");
      return;
    }

    setSaving(true);
    try {
      const isCek = instrumentForm.tur === "Çek";
      const fisTuru = isCek ? "Çek Girişi" : "Senet Girişi";
      const cp = instrumentForm.counterparty.trim();
      const matched = findMatchingAccount(cp, undefined, ["Müşteri", "Firma/Usta"]);

      const res = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru,
          fisNo: nextVoucherNo(vouchers.map((v) => v.fisNo), isCek ? "CEK" : "SNT"),
          fisTarihi: todayIso(),
          belgeNo: instrumentForm.belgeNo.trim() || "-",
          vade: instrumentForm.vade || todayIso(),
          banka: instrumentForm.banka.trim(),
          senetSubesi: instrumentForm.sube.trim(),
          borcluHesapKodu: isCek ? "101.01" : "121.01",
          borcluHesapAdi: isCek ? "Alınan Çekler Portföyü" : "Alacak Senetleri Portföyü",
          alacakliHesapKodu: matched?.code || "120.01",
          alacakliHesapAdi: matched?.name || cp,
          musteriAdi: matched?.type === "Firma/Usta" ? "" : cp,
          firmaAdi: matched?.type === "Firma/Usta" ? cp : "",
          odemeCinsi: instrumentForm.tur,
          tutar: numericAmount,
          kdvTutari: 0,
          toplamTutar: numericAmount,
          aciklama: instrumentForm.aciklama.trim(),
        }),
      });
      if (!res.ok) throw new Error("Çek/Senet kaydedilemedi");

      closeInstrumentModal();
      setInstrumentForm(createInitialInstrumentForm());
      setActiveTab("cek");
      await refresh();
      showToast(`${fisTuru} portföye başarıyla eklendi.`);
    } catch {
      showToast("Çek/Senet kaydedilirken bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCiro = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedVoucher = portfolioInstruments.find(
      (v) => String(v.id) === ciroForm.voucherId
    );
    if (!selectedVoucher) {
      showToast("Lütfen portföyden bir çek veya senet seçiniz.");
      return;
    }
    const targetFirma = ciroForm.targetFirma.trim();
    if (!targetFirma) {
      showToast("Lütfen ciro edilecek firma veya ustayı seçiniz.");
      return;
    }

    setSaving(true);
    try {
      const amount = selectedVoucher.toplamTutar || selectedVoucher.tutar || 0;
      const instType = getInstrumentType(selectedVoucher);
      const existingDesc = (selectedVoucher.aciklama || "").trim();
      const ciroTag = `[CİRO: ${targetFirma}]`;
      const updatedDesc = existingDesc ? `${existingDesc} ${ciroTag}` : ciroTag;

      // 1. Mark original instrument voucher as endorsed
      const patchRes = await fetch("/api/gaspro/accountVouchers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedVoucher.id,
          aciklama: updatedDesc,
        }),
      });
      if (!patchRes.ok) throw new Error("Belge ciro olarak işaretlenemedi");

      // 2. Create endorsement voucher
      const matchedFirma = findMatchingAccount(targetFirma, undefined, ["Firma/Usta"]);
      const postRes = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: "Çek/Senet Ciro Fişi",
          fisNo: nextVoucherNo(vouchers.map((v) => v.fisNo), "CIR"),
          fisTarihi: ciroForm.tarih || todayIso(),
          belgeNo: selectedVoucher.belgeNo || selectedVoucher.fisNo,
          vade: selectedVoucher.vade || "",
          banka: selectedVoucher.banka || "",
          senetSubesi: selectedVoucher.senetSubesi || "",
          borcluHesapKodu: matchedFirma?.code || "320.01",
          borcluHesapAdi: matchedFirma?.name || targetFirma,
          alacakliHesapKodu: instType === "Çek" ? "101.01" : "121.01",
          alacakliHesapAdi:
            instType === "Çek" ? "Alınan Çekler Portföyü" : "Alacak Senetleri Portföyü",
          musteriAdi: selectedVoucher.musteriAdi || "",
          firmaAdi: targetFirma,
          odemeCinsi: instType,
          tutar: amount,
          kdvTutari: 0,
          toplamTutar: amount,
          aciklama:
            ciroForm.aciklama.trim() ||
            `${selectedVoucher.belgeNo || selectedVoucher.fisNo} no'lu ${instType} ciro edildi → ${targetFirma}`,
        }),
      });
      if (!postRes.ok) throw new Error("Ciro fişi oluşturulamadı");

      // Update matched Firma/Usta debit if present
      if (matchedFirma) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: matchedFirma.id,
            debit: (matchedFirma.debit || 0) + amount,
          }),
        });
      }

      setCiroModalOpen(false);
      setCiroForm(createInitialCiroForm());
      await refresh();
      showToast(`${instType} başarıyla "${targetFirma}" adına ciro edildi.`);
    } catch {
      showToast("Ciro işlemi kaydedilirken bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleCollectInstrument = async (v: AccountVoucher) => {
    const amount = v.toplamTutar || v.tutar || 0;
    const instType = getInstrumentType(v);
    setSaving(true);
    try {
      const existingDesc = (v.aciklama || "").trim();
      const tag = "[TAHSİL EDİLDİ]";
      const updatedDesc = existingDesc ? `${existingDesc} ${tag}` : tag;

      const patchRes = await fetch("/api/gaspro/accountVouchers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: v.id,
          aciklama: updatedDesc,
        }),
      });
      if (!patchRes.ok) throw new Error("Belge güncellenemedi");

      const postRes = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: "Tahsilat Fişi",
          fisNo: nextVoucherNo(vouchers.map((item) => item.fisNo), "THS"),
          fisTarihi: todayIso(),
          belgeNo: v.belgeNo || v.fisNo,
          borcluHesapKodu: "102.01",
          borcluHesapAdi: "Banka Hesabı",
          alacakliHesapKodu: instType === "Çek" ? "101.01" : "121.01",
          alacakliHesapAdi: v.musteriAdi || v.firmaAdi || "Portföy Tahsilatı",
          musteriAdi: v.musteriAdi || "",
          firmaAdi: v.firmaAdi || "",
          odemeCinsi: instType,
          tutar: amount,
          kdvTutari: 0,
          toplamTutar: amount,
          aciklama: `${v.belgeNo || v.fisNo} no'lu ${instType} tahsil edildi`,
        }),
      });
      if (!postRes.ok) throw new Error("Tahsilat fişi oluşturulamadı");

      if (v.musteriAdi) {
        await applyPaymentToCustomerSales(v.musteriAdi, amount);
        const matchedCustAcc = findMatchingAccount(v.musteriAdi, undefined, ["Müşteri"]);
        if (matchedCustAcc) {
          await fetch("/api/gaspro/accounts", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: matchedCustAcc.id,
              credit: (matchedCustAcc.credit || 0) + amount,
            }),
          });
        }
      }

      await refresh();
      showToast(`${v.belgeNo || v.fisNo} no'lu ${instType} tahsil edildi.`);
    } catch {
      showToast("Tahsilat işlemi sırasında bir hata oluştu.");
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

  const handleExportActiveTab = useCallback(() => {
    if (activeTab === "cari") {
      exportRowsToCsv(
        `cari-hesaplar-${todayIso()}`,
        ["Kod", "Hesap Adı", "Tip", "Borç (₺)", "Alacak (₺)", "Net Bakiye (₺)"],
        filteredCariAccounts.map((a) => [
          a.code,
          a.name,
          a.type,
          a.debit || 0,
          a.credit || 0,
          (a.debit || 0) - (a.credit || 0),
        ])
      );
      showToast("Cari hesap listesi Excel (CSV) olarak indirildi.");
      return;
    }
    if (activeTab === "cek") {
      exportRowsToCsv(
        `cek-senet-portfoyu-${todayIso()}`,
        [
          "Belge No",
          "Fiş No",
          "Tür",
          "Vade",
          "Müşteri / Firma",
          "Banka / Şube",
          "Durum",
          "Ciro Hedefi",
          "Tutar (₺)",
        ],
        filteredInstruments.map((v) => {
          const { status, ciroTarget } = getInstrumentStatus(v);
          return [
            v.belgeNo || v.fisNo,
            v.fisNo,
            getInstrumentType(v),
            formatDateTR(v.vade || v.fisTarihi),
            v.musteriAdi || v.firmaAdi || "-",
            [v.banka, v.senetSubesi].filter(Boolean).join(" / ") || "-",
            status,
            ciroTarget || "-",
            v.toplamTutar || v.tutar || 0,
          ];
        })
      );
      showToast("Çek / Senet portföyü Excel (CSV) olarak indirildi.");
      return;
    }
    exportRowsToCsv(
      `on-muhasebe-hareketleri-${todayIso()}`,
      ["Tarih", "Fiş No", "Belge No", "Tür", "Müşteri / Firma", "Açıklama", "Ödeme Yöntemi", "Tutar (₺)"],
      filteredVouchers.map((v) => [
        formatDateTR(v.fisTarihi),
        v.fisNo,
        v.belgeNo || "-",
        v.fisTuru,
        v.musteriAdi || v.firmaAdi || "-",
        v.aciklama || "-",
        v.odemeCinsi || "-",
        v.toplamTutar || v.tutar || 0,
      ])
    );
    showToast("Ön muhasebe hareketleri Excel (CSV) olarak indirildi.");
  }, [activeTab, filteredCariAccounts, filteredInstruments, filteredVouchers, showToast]);

  useEffect(() => {
    registerHandlers({
      onNew: () => openVoucherModal("Tahsilat Fişi"),
      onExportCsv: handleExportActiveTab,
    });
    return () => registerHandlers({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleExportActiveTab]);

  const resolveCounterpartyHref = useCallback(
    (v: AccountVoucher): string | null => {
      const mNorm = (v.musteriAdi || "").trim().toLocaleLowerCase("tr-TR");
      if (mNorm) {
        const cust = customers.find(
          (c) => (c.fullName || "").trim().toLocaleLowerCase("tr-TR") === mNorm
        );
        if (cust) return `/musteriler?id=${cust.id}`;
      }
      const fNorm = (v.firmaAdi || "").trim().toLocaleLowerCase("tr-TR");
      if (fNorm) {
        const comp = companies.find(
          (co) => (co.unvan || "").trim().toLocaleLowerCase("tr-TR") === fNorm
        );
        if (comp) return `/firmalar?id=${comp.id}`;
      }
      return null;
    },
    [customers, companies]
  );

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
        v.toplamTutar || v.tutar || 0,
      ])
    );
  };

  const selectedDebitAccount = useMemo(
    () =>
      findMatchingAccount(debitForm.counterparty, debitForm.accountId, [
        "Müşteri",
        "Firma/Usta",
      ]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [debitForm.accountId, debitForm.counterparty, accounts]
  );

  const selectedCiroVoucher = useMemo(
    () => portfolioInstruments.find((v) => String(v.id) === ciroForm.voucherId) || null,
    [portfolioInstruments, ciroForm.voucherId]
  );

  return (
    <div className="space-y-6">
      {/* Header & 6 Finance Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-teal-100 border-l-4 border-l-teal-600 bg-gradient-to-r from-teal-50/85 via-white to-indigo-50/40 p-5 shadow-xs xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-blue-600 text-white shadow-sm">
            <Landmark className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Ön Muhasebe
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Tahsilat, ödeme, borçlandırma, alacaklandırma, çek, senet ve ciro işlemleri
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openVoucherModal("Tahsilat Fişi")}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
          >
            <ArrowDownLeft className="h-4 w-4" />+ Tahsilat
          </button>
          <button
            type="button"
            onClick={() => openVoucherModal("Ödeme Fişi")}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-rose-700"
          >
            <ArrowUpRight className="h-4 w-4" />- Ödeme
          </button>
          <button
            type="button"
            onClick={() => openDebitModal(undefined, "debit")}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-amber-700"
          >
            <PlusCircle className="h-4 w-4" />
            Borçlandırma
          </button>
          <button
            type="button"
            onClick={() => openDebitModal(undefined, "credit")}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-sky-700"
          >
            <PlusCircle className="h-4 w-4" />
            Alacaklandırma
          </button>
          <button
            type="button"
            onClick={openInstrumentModal}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <FileCheck2 className="h-4 w-4" />+ Çek / Senet
          </button>
          <button
            type="button"
            onClick={() => openCiroModal()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-violet-700"
          >
            <Repeat2 className="h-4 w-4" />
            Ciro Et
          </button>
        </div>
      </div>

      {/* Portfolio Çek / Senet Compact Summary Strip */}
      <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200/70 bg-gradient-to-r from-indigo-50/70 via-white to-violet-50/60 px-5 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <FileCheck2 className="h-5 w-5" />
          </span>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
              Portföydeki Çek &amp; Senet Özeti
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
              <span>
                Portföyde:{" "}
                <strong className="text-indigo-800">
                  {formatCurrencyTR(summary.portfoyTutar)}
                </strong>{" "}
                <span className="text-xs text-slate-500">({summary.portfoyAdet} adet)</span>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Ciro Edilen:{" "}
                <strong className="text-violet-700">{formatCurrencyTR(summary.ciroTutar)}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Tahsil Edilen:{" "}
                <strong className="text-emerald-700">
                  {formatCurrencyTR(summary.tahsilTutar)}
                </strong>
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab("cek")}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-50"
        >
          Çek &amp; Senet Portföyüne Git
        </button>
      </div>

      {/* Main Content Card with 4 Clean Tabs */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "hareketler", label: `Tüm İşlemler (${vouchers.length})` },
                { id: "cek", label: `Çek & Senet / Ciro (${instrumentVouchers.length})` },
                { id: "cari", label: `Cari Hesaplar (${cariAccounts.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  activeTab === tab.id
                    ? "bg-teal-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportActiveTab}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Excel (CSV)
          </button>
        </div>

        {/* TAB 1: KASA & BANKA */}
        {activeTab === "kasa" && (
          <div className="space-y-6 p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Tek Kasa Kartı */}
              <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/50 to-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      Nakit
                    </span>
                    <h3 className="mt-2 text-lg font-bold text-slate-900">Kasa</h3>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <Wallet className="h-5 w-5" />
                  </div>
                </div>

                <div className="mt-4 text-2xl font-bold text-slate-900">
                  {formatCurrencyTR(summary.nakitKasa)}
                </div>
                <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
                  <span>
                    Giriş: <strong className="text-emerald-700">{formatCurrencyTR(summary.kasaDebit)}</strong>
                  </span>
                  <span>
                    Çıkış: <strong className="text-rose-700">{formatCurrencyTR(summary.kasaCredit)}</strong>
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3">
                  <button
                    type="button"
                    onClick={() => openVoucherModal("Tahsilat Fişi")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <ArrowDownLeft className="h-3.5 w-3.5" />
                    Tahsilat
                  </button>
                  <button
                    type="button"
                    onClick={() => openVoucherModal("Ödeme Fişi")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    Ödeme
                  </button>
                </div>
              </div>

              {/* Tek Banka Kartı (banka adı olmadan) */}
              <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/50 to-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                      Banka Hesabı
                    </span>
                    <h3 className="mt-2 text-lg font-bold text-slate-900">Banka</h3>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <Landmark className="h-5 w-5" />
                  </div>
                </div>

                <div className="mt-4 text-2xl font-bold text-slate-900">
                  {formatCurrencyTR(summary.banka)}
                </div>
                <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
                  <span>
                    Giriş: <strong className="text-emerald-700">{formatCurrencyTR(summary.bankaDebit)}</strong>
                  </span>
                  <span>
                    Çıkış: <strong className="text-rose-700">{formatCurrencyTR(summary.bankaCredit)}</strong>
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3">
                  <button
                    type="button"
                    onClick={() => openVoucherModal("Tahsilat Fişi")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <ArrowDownLeft className="h-3.5 w-3.5" />
                    Tahsilat
                  </button>
                  <button
                    type="button"
                    onClick={() => openVoucherModal("Ödeme Fişi")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    Ödeme
                  </button>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Son Kasa &amp; Banka Hareketleri
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("hareketler")}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Tümünü Gör →
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-100/90 text-left text-xs font-semibold text-slate-600">
                      <th className="px-4 py-3 whitespace-nowrap">Tarih</th>
                      <th className="px-4 py-3 whitespace-nowrap">Tür</th>
                      <th className="px-4 py-3">Müşteri / Firma &amp; Açıklama</th>
                      <th className="px-4 py-3 whitespace-nowrap">Ödeme</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Tutar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {kasaBankVouchers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-400">
                          Henüz kasa veya banka hareketi kaydedilmemiş.
                        </td>
                      </tr>
                    ) : (
                      kasaBankVouchers.map((v) => {
                        const income = isIncomeVoucher(v.fisTuru);
                        const cp = v.musteriAdi || v.firmaAdi || v.borcluHesapAdi || "-";
                        return (
                          <tr key={v.id} className="hover:bg-slate-50/80">
                            <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-700">
                              {formatDateTR(v.fisTarihi)}
                              <div className="font-mono text-xs text-slate-400">{v.fisNo}</div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <VoucherTypeBadge fisTuru={v.fisTuru} />
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{cp}</div>
                              {v.aciklama && (
                                <div className="text-xs text-slate-500">{v.aciklama}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                                {v.odemeCinsi || "Peşin"}
                              </span>
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-bold whitespace-nowrap ${
                                income ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {income ? "+" : "-"}
                              {formatCurrencyTR(v.toplamTutar || v.tutar || 0)}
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
        )}

        {/* TAB 2: CARİ HESAPLAR */}
        {activeTab === "cari" && (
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
                  placeholder="Cari hesap adı veya kodu ara..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(["all", "Müşteri", "Firma/Usta"] as const).map((t) => (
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
                    className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600"
                  />
                  Yalnızca bakiyesi olanlar
                </label>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-100/90 text-left text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3 whitespace-nowrap">Kod</th>
                    <th className="px-4 py-3">Hesap Adı</th>
                    <th className="px-4 py-3 whitespace-nowrap">Tip</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Borç</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Alacak</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Net Bakiye</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedCariAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">
                        Kriterlere uygun cari hesap bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    paginatedCariAccounts.map((a) => {
                      const bal = (a.debit || 0) - (a.credit || 0);
                      const cleanName = a.name
                        .replace(/\s*\((Müşteri|Tedarikçi|Firma|Usta)\)\s*$/i, "")
                        .trim();
                      return (
                        <tr key={a.id} className="transition-colors hover:bg-slate-50/80">
                          <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                            {a.code}
                          </td>
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => setLedgerAccount(a)}
                              className="text-left font-semibold text-slate-900 hover:text-teal-700 hover:underline"
                            >
                              {a.name}
                            </button>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                a.type === "Müşteri"
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : "bg-rose-50 text-rose-800 border border-rose-200"
                              }`}
                            >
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
                                ? "text-amber-700"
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
                                onClick={() => openDebitModal(a)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-50 px-2.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
                              >
                                <PlusCircle className="h-3.5 w-3.5" />
                                Borçlandır
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openVoucherModal(
                                    a.type === "Müşteri" ? "Tahsilat Fişi" : "Ödeme Fişi",
                                    cleanName
                                  )
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                              >
                                <ArrowDownLeft className="h-3.5 w-3.5" />
                                {a.type === "Müşteri" ? "Tahsilat" : "Ödeme"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setLedgerAccount(a)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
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

            {filteredCariAccounts.length > PAGE_SIZE && (
              <PaginationBar
                total={filteredCariAccounts.length}
                page={currentAccPage}
                totalPages={accTotalPages}
                onPrev={() => setAccPage((p) => Math.max(1, p - 1))}
                onNext={() => setAccPage((p) => Math.min(accTotalPages, p + 1))}
              />
            )}
          </div>
        )}

        {/* TAB 3: ÇEK & SENET / CİRO */}
        {activeTab === "cek" && (
          <div>
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between sm:px-6">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={cekQuery}
                  onChange={(e) => setCekQuery(e.target.value)}
                  placeholder="Belge no, müşteri, banka veya ciro ara..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "Portföyde", "Ciro Edildi", "Tahsil Edildi"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCekStatusFilter(st)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      cekStatusFilter === st
                        ? "bg-indigo-700 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {st === "all" ? "Tümü" : st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-100/90 text-left text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3 whitespace-nowrap">Belge No</th>
                    <th className="px-4 py-3 whitespace-nowrap">Tür</th>
                    <th className="px-4 py-3 whitespace-nowrap">Vade</th>
                    <th className="px-4 py-3">Müşteri / Firma</th>
                    <th className="px-4 py-3">Banka / Şube</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Tutar</th>
                    <th className="px-4 py-3 whitespace-nowrap">Durum</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInstruments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-sm text-slate-400">
                        Seçili filtrelere uygun çek veya senet kaydı bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    filteredInstruments.map((v) => {
                      const instType = getInstrumentType(v);
                      const { status, ciroTarget } = getInstrumentStatus(v);
                      const isPortfoy = status === "Portföyde";
                      const cp = v.musteriAdi || v.firmaAdi || v.alacakliHesapAdi || "-";
                      const bankLabel = [v.banka, v.senetSubesi].filter(Boolean).join(" / ") || "-";

                      return (
                        <tr key={v.id} className="transition-colors hover:bg-slate-50/80">
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <div className="font-mono font-semibold text-slate-900">
                              {v.belgeNo || v.fisNo}
                            </div>
                            <div className="font-mono text-xs text-slate-400">{v.fisNo}</div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                instType === "Çek"
                                  ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                  : "bg-sky-50 text-sky-700 border border-sky-200"
                              }`}
                            >
                              {instType}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-medium text-slate-700">
                            {formatDateTR(v.vade || v.fisTarihi)}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-slate-900">
                              {(() => {
                                const cpHref = resolveCounterpartyHref(v);
                                return cpHref ? (
                                  <Link
                                    href={cpHref}
                                    className="hover:text-indigo-700 hover:underline"
                                  >
                                    {cp}
                                  </Link>
                                ) : (
                                  cp
                                );
                              })()}
                            </div>
                            {ciroTarget && (
                              <div className="mt-0.5 text-xs font-medium text-violet-700">
                                Ciro → {ciroTarget}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600">{bankLabel}</td>
                          <td className="px-4 py-3.5 text-right font-bold whitespace-nowrap text-slate-900">
                            {formatCurrencyTR(v.toplamTutar || v.tutar || 0)}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                status === "Portföyde"
                                  ? "border-amber-200 bg-amber-50 text-amber-800"
                                  : status === "Ciro Edildi"
                                    ? "border-violet-200 bg-violet-50 text-violet-700"
                                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {isPortfoy && (
                                <>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => openCiroModal(v)}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-violet-50 px-2.5 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-100 disabled:opacity-50"
                                  >
                                    <Repeat2 className="h-3.5 w-3.5" />
                                    Ciro Et
                                  </button>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleCollectInstrument(v)}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Tahsil Et
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteVoucher(v)}
                                aria-label={`${v.belgeNo || v.fisNo} kaydını sil`}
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
          </div>
        )}

        {/* TAB 4: TÜM HAREKETLER */}
        {activeTab === "hareketler" && (
          <div>
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between sm:px-6">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={voucherQuery}
                  onChange={(e) => {
                    setVoucherQuery(e.target.value);
                    setVoucherPage(1);
                  }}
                  placeholder="Müşteri, firma, fiş no, belge no veya açıklama ara..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: "Tümü" },
                  { id: "income", label: "Tahsilat / Gelir" },
                  { id: "expense", label: "Ödeme / Gider" },
                  { id: "debit", label: "Borçlandırma" },
                  { id: "cek", label: "Çek / Senet" },
                  { id: "ciro", label: "Ciro" },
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
                      const debit = isDebitVoucher(v.fisTuru);
                      const ciro = isCiroVoucher(v.fisTuru);
                      const counterparty =
                        v.musteriAdi || v.firmaAdi || v.borcluHesapAdi || v.alacakliHesapAdi || "-";
                      return (
                        <tr key={v.id} className="transition-colors hover:bg-slate-50/80">
                          <td className="px-5 py-3.5 whitespace-nowrap font-medium text-slate-700">
                            {formatDateTR(v.fisTarihi)}
                            {v.fisNo && (
                              <div className="font-mono text-xs text-slate-400">{v.fisNo}</div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <VoucherTypeBadge fisTuru={v.fisTuru} />
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-slate-900">
                              {(() => {
                                const cpHref = resolveCounterpartyHref(v);
                                return cpHref ? (
                                  <Link
                                    href={cpHref}
                                    className="hover:text-teal-700 hover:underline"
                                  >
                                    {counterparty}
                                  </Link>
                                ) : (
                                  counterparty
                                );
                              })()}
                            </div>
                            {(v.aciklama || v.satisNo || v.belgeNo) && (
                              <div className="mt-0.5 text-xs text-slate-500">
                                {v.belgeNo ? `Belge #${v.belgeNo}` : ""}
                                {v.belgeNo && (v.satisNo || v.aciklama) ? " • " : ""}
                                {v.satisNo ? (
                                  <Link
                                    href={`/satislar?ara=${encodeURIComponent(v.satisNo)}`}
                                    className="font-mono font-semibold text-blue-600 hover:underline"
                                  >
                                    Satış #{v.satisNo}
                                  </Link>
                                ) : (
                                  ""
                                )}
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
                              debit
                                ? "text-amber-700"
                                : ciro
                                  ? "text-violet-700"
                                  : income
                                    ? "text-emerald-700"
                                    : "text-rose-700"
                            }`}
                          >
                            {debit || ciro ? "" : income ? "+" : "-"}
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
      </div>

      {/* MODAL 1: TAHSİLAT / ÖDEME / GİDER / USTA HAKEDİŞİ */}
      {voucherModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={closeVoucherModal}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {isIncomeVoucher(voucherForm.fisTuru) ? "Tahsilat / Gelir Kaydı" : "Ödeme / Gider Kaydı"}
                </h2>
                <p className="text-xs text-slate-500">
                  Tahsilat, firma ödemesi, gider veya usta hakedişi kaydedin.
                </p>
              </div>
              <button
                type="button"
                onClick={closeVoucherModal}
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
                  value={voucherForm.fisTuru}
                  onChange={(e) =>
                    setVoucherForm((prev) => ({
                      ...prev,
                      fisTuru: e.target.value as VoucherKind,
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
                >
                  <option value="Tahsilat Fişi">Tahsilat Fişi (Müşteriden Giriş)</option>
                  <option value="Gelir Fişi">Gelir Fişi (Diğer Gelir)</option>
                  <option value="Ödeme Fişi">Ödeme Fişi (Firma / Tedarikçi)</option>
                  <option value="Gider Fişi">Gider Fişi (Genel Masraf)</option>
                  <option value="Usta Hakedişi Ödemesi">Usta Hakedişi Ödemesi</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {isIncomeVoucher(voucherForm.fisTuru) ? "Müşteri / Kaynak" : "Usta / Firma / Kime"}
                </label>
                <input
                  list="finance-counterparty-list"
                  value={voucherForm.counterparty}
                  onChange={(e) =>
                    setVoucherForm((prev) => ({ ...prev, counterparty: e.target.value }))
                  }
                  placeholder={
                    isIncomeVoucher(voucherForm.fisTuru)
                      ? "Müşteri adı seçin veya yazın..."
                      : "Usta, firma veya gider kalemi yazın..."
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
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
                    value={voucherForm.odemeCinsi}
                    onChange={(e) =>
                      setVoucherForm((prev) => ({ ...prev, odemeCinsi: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
                  >
                    {PAYMENT_METHODS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Tarih</label>
                  <input
                    type="date"
                    required
                    value={voucherForm.fisTarihi}
                    onChange={(e) =>
                      setVoucherForm((prev) => ({ ...prev, fisTarihi: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Tutar (₺) *
                </label>
                <MoneyInput
                  required
                  value={voucherForm.tutar}
                  onValueChange={(formatted) =>
                    setVoucherForm((prev) => ({ ...prev, tutar: formatted }))
                  }
                  placeholder="Örn: 48.000"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold text-slate-900 outline-none focus:border-teal-500"
                />
                {voucherForm.tutar.trim() &&
                  Number.isFinite(parseTurkishNumber(voucherForm.tutar)) &&
                  parseTurkishNumber(voucherForm.tutar) > 0 && (
                    <p className="mt-1 text-xs font-medium text-teal-700">
                      Tutar: {formatCurrencyTR(parseTurkishNumber(voucherForm.tutar))}
                    </p>
                  )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Açıklama</label>
                <input
                  value={voucherForm.aciklama}
                  onChange={(e) =>
                    setVoucherForm((prev) => ({ ...prev, aciklama: e.target.value }))
                  }
                  placeholder="Örn: Kombi montaj tahsilatı, ofis kira ödemesi..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeVoucherModal}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`h-10 rounded-xl px-5 text-sm font-semibold text-white shadow-xs transition-colors disabled:opacity-60 ${
                    isIncomeVoucher(voucherForm.fisTuru)
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {saving ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: BORÇLANDIRMA */}
      {debitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={closeDebitModal}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center justify-between border-b px-6 py-4 rounded-t-2xl ${debitForm.mode === "credit" ? "border-sky-100 bg-sky-50/50" : "border-amber-100 bg-amber-50/50"}`}>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {debitForm.mode === "credit" ? "Cari Hesap Alacaklandır" : "Cari Hesap Borçlandır"}
                </h2>
                <p className="text-xs text-slate-600">
                  {debitForm.mode === "credit"
                    ? "Müşteri veya firma cari hesabına alacak fişi işler ve bakiyeyi günceller."
                    : "Müşteri veya firma cari hesabına borç fişi işler ve bakiyeyi günceller."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDebitModal}
                aria-label="Modalı kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDebit} className="space-y-4 p-6">
              {/* Müşteri / Firma Seçici */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Borçlandırılacak Taraf
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDebitForm((prev) => ({
                        ...prev,
                        targetType: "Müşteri",
                        search: "",
                        accountId: "",
                        counterparty: "",
                      }))
                    }
                    className={`h-10 rounded-xl border text-sm font-semibold transition-colors ${
                      debitForm.targetType === "Müşteri"
                        ? "border-amber-500 bg-amber-600 text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Müşteri
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDebitForm((prev) => ({
                        ...prev,
                        targetType: "Firma",
                        search: "",
                        accountId: "",
                        counterparty: "",
                      }))
                    }
                    className={`h-10 rounded-xl border text-sm font-semibold transition-colors ${
                      debitForm.targetType === "Firma"
                        ? "border-amber-500 bg-amber-600 text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Firma Adı
                  </button>
                </div>
              </div>

              {/* Arama + Seçim Açılır Menüsü */}
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  {debitForm.targetType === "Müşteri" ? "Müşteri Ara ve Seç *" : "Firma Ara ve Seç *"}
                </label>
                <input
                  type="text"
                  value={debitForm.search}
                  onChange={(e) =>
                    setDebitForm((prev) => ({
                      ...prev,
                      search: e.target.value,
                    }))
                  }
                  placeholder={
                    debitForm.targetType === "Müşteri"
                      ? "Müşteri adı veya telefon ile ara..."
                      : "Firma ünvanı ile ara..."
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 outline-none focus:border-amber-500 focus:bg-white"
                />
                {(() => {
                  const q = debitForm.search.trim().toLocaleLowerCase("tr-TR");
                  if (debitForm.targetType === "Müşteri") {
                    const filteredCusts = customers
                      .filter((c) => {
                        if (!q) return true;
                        return (
                          (c.fullName || "").toLocaleLowerCase("tr-TR").includes(q) ||
                          (c.mobile || "").toLowerCase().includes(q) ||
                          (c.code || "").toLowerCase().includes(q)
                        );
                      })
                      .slice(0, 150);
                    return (
                      <select
                        required
                        aria-label="Müşteri seç"
                        value={debitForm.counterparty}
                        onChange={(e) =>
                          setDebitForm((prev) => ({
                            ...prev,
                            accountId: "",
                            counterparty: e.target.value,
                          }))
                        }
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-amber-500"
                      >
                        <option value="">
                          -- Müşteri seçiniz ({filteredCusts.length} kayıt) --
                        </option>
                        {debitForm.counterparty &&
                          !filteredCusts.some((c) => c.fullName === debitForm.counterparty) && (
                            <option value={debitForm.counterparty}>
                              {debitForm.counterparty}
                            </option>
                          )}
                        {filteredCusts.map((c) => (
                          <option key={c.id} value={c.fullName}>
                            {c.fullName}
                            {c.mobile ? ` — ${c.mobile}` : ""}
                          </option>
                        ))}
                      </select>
                    );
                  }
                  const filteredComps = companies
                    .filter((f) => {
                      if (!q) return true;
                      return (
                        (f.unvan || "").toLocaleLowerCase("tr-TR").includes(q) ||
                        (f.firmaTipi || "").toLocaleLowerCase("tr-TR").includes(q)
                      );
                    })
                    .slice(0, 150);
                  return (
                    <select
                      required
                      aria-label="Firma seç"
                      value={debitForm.counterparty}
                      onChange={(e) =>
                        setDebitForm((prev) => ({
                          ...prev,
                          accountId: "",
                          counterparty: e.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-amber-500"
                    >
                      <option value="">
                        -- Firma seçiniz ({filteredComps.length} kayıt) --
                      </option>
                      {debitForm.counterparty &&
                        !filteredComps.some((f) => f.unvan === debitForm.counterparty) && (
                          <option value={debitForm.counterparty}>
                            {debitForm.counterparty}
                          </option>
                        )}
                      {filteredComps.map((f) => (
                        <option key={f.id} value={f.unvan}>
                          {f.unvan}
                          {f.firmaTipi ? ` (${f.firmaTipi})` : ""}
                        </option>
                      ))}
                    </select>
                  );
                })()}
                {selectedDebitAccount && (
                  <p className="mt-1 text-xs font-medium text-amber-700">
                    Cari Kart: {selectedDebitAccount.code} • Mevcut Borç:{" "}
                    {formatCurrencyTR(selectedDebitAccount.debit || 0)} • Alacak:{" "}
                    {formatCurrencyTR(selectedDebitAccount.credit || 0)}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Borç Tutarı (₺) *
                  </label>
                  <MoneyInput
                    required
                    value={debitForm.tutar}
                    onValueChange={(formatted) =>
                      setDebitForm((prev) => ({ ...prev, tutar: formatted }))
                    }
                    placeholder="Örn: 48.000"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold text-slate-900 outline-none focus:border-amber-500"
                  />
                  {debitForm.tutar.trim() &&
                    Number.isFinite(parseTurkishNumber(debitForm.tutar)) &&
                    parseTurkishNumber(debitForm.tutar) > 0 && (
                      <p className="mt-1 text-xs font-medium text-amber-700">
                        Tutar: {formatCurrencyTR(parseTurkishNumber(debitForm.tutar))}
                      </p>
                    )}
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Tarih</label>
                  <input
                    type="date"
                    required
                    value={debitForm.fisTarihi}
                    onChange={(e) =>
                      setDebitForm((prev) => ({ ...prev, fisTarihi: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Açıklama</label>
                <input
                  value={debitForm.aciklama}
                  onChange={(e) => setDebitForm((prev) => ({ ...prev, aciklama: e.target.value }))}
                  placeholder="Örn: Ek tesisat malzeme bedeli, proje hizmet borcu..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeDebitModal}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`h-10 rounded-xl px-5 text-sm font-semibold text-white shadow-xs transition-colors disabled:opacity-60 ${
                    debitForm.mode === "credit"
                      ? "bg-sky-600 hover:bg-sky-700"
                      : "bg-amber-600 hover:bg-amber-700"
                  }`}
                >
                  {saving
                    ? "İşleniyor..."
                    : debitForm.mode === "credit"
                      ? "Alacaklandır"
                      : "Borçlandır"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ÇEK / SENET GİRİŞİ */}
      {instrumentModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={closeInstrumentModal}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-indigo-100 bg-indigo-50/50 px-6 py-4 rounded-t-2xl">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Yeni Çek / Senet Girişi</h2>
                <p className="text-xs text-slate-600">
                  Portföye yeni müşteri çeki veya alacak senedi ekleyin.
                </p>
              </div>
              <button
                type="button"
                onClick={closeInstrumentModal}
                aria-label="Modalı kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveInstrument} className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-2">
                {(["Çek", "Senet"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setInstrumentForm((prev) => ({ ...prev, tur: t }))}
                    className={`h-10 rounded-xl border text-sm font-semibold transition-colors ${
                      instrumentForm.tur === t
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {t} Girişi
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Belge No *
                  </label>
                  <input
                    required
                    value={instrumentForm.belgeNo}
                    onChange={(e) =>
                      setInstrumentForm((prev) => ({ ...prev, belgeNo: e.target.value }))
                    }
                    placeholder="Örn: CEK-004812"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Vade Tarihi *
                  </label>
                  <input
                    type="date"
                    required
                    value={instrumentForm.vade}
                    onChange={(e) =>
                      setInstrumentForm((prev) => ({ ...prev, vade: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Müşteri / Firma *
                </label>
                <input
                  list="inst-counterparty-list"
                  required
                  value={instrumentForm.counterparty}
                  onChange={(e) =>
                    setInstrumentForm((prev) => ({ ...prev, counterparty: e.target.value }))
                  }
                  placeholder="Keşideci müşteri veya firma adı..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                />
                <datalist id="inst-counterparty-list">
                  {allCounterpartySuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Banka Adı
                  </label>
                  <input
                    value={instrumentForm.banka}
                    onChange={(e) =>
                      setInstrumentForm((prev) => ({ ...prev, banka: e.target.value }))
                    }
                    placeholder="Örn: Ziraat Bankası"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Şube</label>
                  <input
                    value={instrumentForm.sube}
                    onChange={(e) =>
                      setInstrumentForm((prev) => ({ ...prev, sube: e.target.value }))
                    }
                    placeholder="Örn: Sivas Merkez"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Tutar (₺) *
                </label>
                <MoneyInput
                  required
                  value={instrumentForm.tutar}
                  onValueChange={(formatted) =>
                    setInstrumentForm((prev) => ({ ...prev, tutar: formatted }))
                  }
                  placeholder="Örn: 35.000"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold text-slate-900 outline-none focus:border-indigo-500"
                />
                {instrumentForm.tutar.trim() &&
                  Number.isFinite(parseTurkishNumber(instrumentForm.tutar)) &&
                  parseTurkishNumber(instrumentForm.tutar) > 0 && (
                    <p className="mt-1 text-xs font-medium text-indigo-700">
                      Tutar: {formatCurrencyTR(parseTurkishNumber(instrumentForm.tutar))}
                    </p>
                  )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Açıklama</label>
                <input
                  value={instrumentForm.aciklama}
                  onChange={(e) =>
                    setInstrumentForm((prev) => ({ ...prev, aciklama: e.target.value }))
                  }
                  placeholder="Opsiyonel not..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeInstrumentModal}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving ? "Kaydediliyor..." : "Portföye Ekle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: CİRO ET */}
      {ciroModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setCiroModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-violet-100 bg-violet-50/50 px-6 py-4 rounded-t-2xl">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Çek / Senet Ciro Et</h2>
                <p className="text-xs text-slate-600">
                  Portföydeki bir belgeyi seçilen firma veya ustaya devredin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCiroModalOpen(false)}
                aria-label="Modalı kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {portfolioInstruments.length === 0 ? (
              <div className="space-y-4 p-6 text-center">
                <p className="text-sm text-slate-600">
                  Portföyde ciro edilebilecek bekleyen çek veya senet bulunmamaktadır.
                </p>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCiroModalOpen(false)}
                    className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Kapat
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCiroModalOpen(false);
                      openInstrumentModal();
                    }}
                    className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    + Yeni Çek / Senet Ekle
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveCiro} className="space-y-4 p-6">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Portföydeki Belge *
                  </label>
                  <select
                    required
                    value={ciroForm.voucherId}
                    onChange={(e) =>
                      setCiroForm((prev) => ({ ...prev, voucherId: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-violet-500"
                  >
                    {portfolioInstruments.map((v) => (
                      <option key={v.id} value={String(v.id)}>
                        {getInstrumentType(v)} • {v.belgeNo || v.fisNo} •{" "}
                        {v.musteriAdi || v.firmaAdi || "-"} • Vade:{" "}
                        {formatDateTR(v.vade || v.fisTarihi)} •{" "}
                        {formatCurrencyTR(v.toplamTutar || v.tutar || 0)}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedCiroVoucher && (
                  <div className="rounded-xl border border-violet-200/70 bg-violet-50/40 p-3.5 text-xs text-slate-700">
                    <div className="flex items-center justify-between font-semibold text-violet-900">
                      <span>
                        {getInstrumentType(selectedCiroVoucher)} #{selectedCiroVoucher.belgeNo || selectedCiroVoucher.fisNo}
                      </span>
                      <span>
                        {formatCurrencyTR(
                          selectedCiroVoucher.toplamTutar || selectedCiroVoucher.tutar || 0
                        )}
                      </span>
                    </div>
                    <div className="mt-1 text-slate-600">
                      Keşideci: {selectedCiroVoucher.musteriAdi || selectedCiroVoucher.firmaAdi || "-"} •
                      Vade: {formatDateTR(selectedCiroVoucher.vade || selectedCiroVoucher.fisTarihi)}
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Ciro Edilecek Firma / Usta *
                  </label>
                  <input
                    list="ciro-firma-list"
                    required
                    value={ciroForm.targetFirma}
                    onChange={(e) =>
                      setCiroForm((prev) => ({ ...prev, targetFirma: e.target.value }))
                    }
                    placeholder="Tedarikçi firma veya usta seçin/yazın..."
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-violet-500"
                  />
                  <datalist id="ciro-firma-list">
                    {firmaSuggestions.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Ciro Tarihi
                    </label>
                    <input
                      type="date"
                      required
                      value={ciroForm.tarih}
                      onChange={(e) => setCiroForm((prev) => ({ ...prev, tarih: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Açıklama
                    </label>
                    <input
                      value={ciroForm.aciklama}
                      onChange={(e) =>
                        setCiroForm((prev) => ({ ...prev, aciklama: e.target.value }))
                      }
                      placeholder="Opsiyonel ciro notu..."
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-violet-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setCiroModalOpen(false)}
                    className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-10 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-violet-700 disabled:opacity-60"
                  >
                    {saving ? "Ciro Ediliyor..." : "Ciro Et"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 5: EKSTRE */}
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
                  {ledgerAccount.code} • {ledgerAccount.type} • Borç:{" "}
                  <strong className="text-slate-800">
                    {formatCurrencyTR(ledgerAccount.debit || 0)}
                  </strong>{" "}
                  • Alacak:{" "}
                  <strong className="text-slate-800">
                    {formatCurrencyTR(ledgerAccount.credit || 0)}
                  </strong>{" "}
                  • Net:{" "}
                  <strong className="text-teal-700">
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
                        const debit = isDebitVoucher(v.fisTuru);
                        return (
                          <tr key={v.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 whitespace-nowrap text-slate-700">
                              {formatDateTR(v.fisTarihi)}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                              {v.fisNo}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <VoucherTypeBadge fisTuru={v.fisTuru} />
                            </td>
                            <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                              {v.odemeCinsi || "-"}
                            </td>
                            <td className="px-4 py-2.5 text-slate-700">{v.aciklama || "-"}</td>
                            <td
                              className={`px-4 py-2.5 text-right font-bold whitespace-nowrap ${
                                debit
                                  ? "text-amber-700"
                                  : income
                                    ? "text-emerald-700"
                                    : "text-rose-700"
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

function VoucherTypeBadge({ fisTuru }: { fisTuru: string }) {
  if (isDebitVoucher(fisTuru)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <PlusCircle className="h-3 w-3" />
        {fisTuru}
      </span>
    );
  }
  if (isCiroVoucher(fisTuru)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-700">
        <Repeat2 className="h-3 w-3" />
        {fisTuru}
      </span>
    );
  }
  if (isUstaVoucher(fisTuru)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
        <Wrench className="h-3 w-3" />
        {fisTuru}
      </span>
    );
  }
  const income = isIncomeVoucher(fisTuru);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        income
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-rose-200 bg-rose-50 text-rose-700"
      }`}
    >
      {income ? <ArrowDownLeft className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}
      {fisTuru}
    </span>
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
          Ön muhasebe ve finans verileri yükleniyor...
        </div>
      }
    >
      <HesaplarContent />
    </Suspense>
  );
}
