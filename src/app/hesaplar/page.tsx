"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Search, X } from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import { MoneyInput } from "@/components/MoneyInput";
import { SearchableCombobox, type ComboboxOption } from "@/components/SearchableCombobox";
import { formatMoneyTR } from "@/lib/input-format";
import type { AccountItem, AccountVoucher, SalePaymentRow } from "@/types/gaspro";

const PAGE_SIZE = 50;

function stripInternalTags(text?: string | null): string {
  return (text || "").replace(/\s*\[(?:CİRO:[^\]]*|TAHSİL EDİLDİ)\]/gi, "").trim();
}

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

interface EditVoucherFormState {
  id: number;
  fisTuru: string;
  fisNo: string;
  fisTarihi: string;
  targetType: "Müşteri" | "Firma";
  counterparty: string;
  odemeCinsi: string;
  belgeNo: string;
  vade: string;
  banka: string;
  senetSubesi: string;
  tutar: string;
  aciklama: string;
}

const EDITABLE_VOUCHER_TYPES = [
  "Tahsilat Fişi",
  "Gelir Fişi",
  "Ödeme Fişi",
  "Gider Fişi",
  "Usta Hakedişi Ödemesi",
  "Borçlandırma Fişi",
  "Alacaklandırma Fişi",
  "Çek Girişi",
  "Senet Girişi",
  "Çek/Senet Ciro Fişi",
] as const;

const EDITABLE_PAYMENT_METHODS = [
  "Peşin",
  "Nakit",
  "Havale / EFT",
  "Kredi Kartı",
  "Senet",
  "Çek",
  "Cari Borçlandırma",
  "Cari Alacaklandırma",
] as const;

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

function syncSalePaymentsWithPaidAmount(
  payments: SalePaymentRow[] | undefined,
  nextPaid: number,
  paymentDate: string
): SalePaymentRow[] | undefined {
  if (!payments || payments.length === 0) return undefined;
  let remaining = Math.max(0, nextPaid);
  return payments.map((p) => {
    const amt = Number(p.tutar) || 0;
    if (amt > 0 && remaining + 0.01 >= amt) {
      remaining = Math.max(0, remaining - amt);
      return {
        ...p,
        odendi: true,
        odemeTarihi: p.odemeTarihi || paymentDate,
      };
    }
    return {
      ...p,
      odendi: false,
      odemeTarihi: undefined,
    };
  });
}

function getVoucherLiquidEffect(v: {
  fisTuru: string;
  odemeCinsi?: string;
  borcluHesapKodu?: string;
  alacakliHesapKodu?: string;
  tutar?: number;
  toplamTutar?: number;
}): { code: "100.01" | "102.01"; field: "debit" | "credit"; amount: number } | null {
  const amount = Number(v.toplamTutar || v.tutar) || 0;
  if (amount <= 0) return null;
  const lower = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
  const isCash =
    (v.odemeCinsi || "").trim().toLocaleLowerCase("tr-TR") === "peşin" ||
    (v.odemeCinsi || "").trim().toLocaleLowerCase("tr-TR") === "nakit";

  if (lower.includes("tahsilat") || lower.includes("gelir")) {
    const code =
      v.borcluHesapKodu === "102.01"
        ? "102.01"
        : v.borcluHesapKodu === "100.01"
          ? "100.01"
          : isCash
            ? "100.01"
            : "102.01";
    return { code, field: "debit", amount };
  }

  if (
    lower.includes("ödeme") ||
    lower.includes("odeme") ||
    lower.includes("gider") ||
    lower.includes("hakediş")
  ) {
    const code =
      v.alacakliHesapKodu === "102.01"
        ? "102.01"
        : v.alacakliHesapKodu === "100.01"
          ? "100.01"
          : isCash
            ? "100.01"
            : "102.01";
    return { code, field: "credit", amount };
  }

  return null;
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
  const [editingVoucher, setEditingVoucher] = useState<AccountVoucher | null>(null);
  const [editVoucherForm, setEditVoucherForm] = useState<EditVoucherFormState | null>(null);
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

  const closeEditVoucherModal = useCallback(() => {
    setEditingVoucher(null);
    setEditVoucherForm(null);
  }, []);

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
      editingVoucher !== null ||
      ledgerAccount !== null;
    if (!hasOpenModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editingVoucher) closeEditVoucherModal();
        else if (ledgerAccount) setLedgerAccount(null);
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
    editingVoucher,
    ledgerAccount,
    closeEditVoucherModal,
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

  // Rich searchable options for counterparty inputs across all modals
  const accountByNorm = useMemo(() => {
    const map = new Map<string, AccountItem>();
    for (const a of cariAccounts) {
      const cleaned = a.name
        .replace(/\s*\((Müşteri|Tedarikçi|Firma|Usta|Firma\/Usta)\)\s*$/i, "")
        .trim()
        .toLocaleLowerCase("tr-TR");
      if (cleaned && !map.has(cleaned)) map.set(cleaned, a);
    }
    return map;
  }, [cariAccounts]);

  const customerComboboxOptions = useMemo<ComboboxOption[]>(() => {
    const seen = new Set<string>();
    const out: ComboboxOption[] = [];
    for (const c of customers) {
      const name = (c.fullName || "").trim();
      const key = name.toLocaleLowerCase("tr-TR");
      if (!name || seen.has(key)) continue;
      seen.add(key);
      const acc = accountByNorm.get(key);
      const bal = acc ? (acc.debit || 0) - (acc.credit || 0) : 0;
      out.push({
        value: name,
        label: name,
        badge: "Müşteri",
        badgeTone: "sky",
        sublabel: [c.mobile || c.phone, c.code].filter(Boolean).join(" • ") || undefined,
        meta: acc && Math.abs(bal) > 0.5 ? formatCurrencyTR(Math.abs(bal)) : undefined,
        keywords: [c.code, c.mobile, c.phone, c.tcKimlikNo].filter(Boolean).join(" "),
      });
    }
    return out;
  }, [customers, accountByNorm]);

  const companyComboboxOptions = useMemo<ComboboxOption[]>(() => {
    const seen = new Set<string>();
    const out: ComboboxOption[] = [];
    for (const co of companies) {
      const name = (co.unvan || "").trim();
      const key = name.toLocaleLowerCase("tr-TR");
      if (!name || seen.has(key)) continue;
      seen.add(key);
      const acc = accountByNorm.get(key);
      const bal = acc ? (acc.credit || 0) - (acc.debit || 0) : 0;
      out.push({
        value: name,
        label: name,
        badge: co.firmaTipi || "Firma",
        badgeTone: "amber",
        sublabel: [co.cepTel || co.telefon, co.kod, co.yetkili].filter(Boolean).join(" • ") || undefined,
        meta: acc && Math.abs(bal) > 0.5 ? formatCurrencyTR(Math.abs(bal)) : undefined,
        keywords: [co.kod, co.yetkili, co.cepTel, co.telefon].filter(Boolean).join(" "),
      });
    }
    return out;
  }, [companies, accountByNorm]);

  const counterpartyOptions = useMemo<ComboboxOption[]>(() => {
    const seen = new Set<string>();
    const out: ComboboxOption[] = [];
    const pushUnique = (opt: ComboboxOption) => {
      const key = opt.value.toLocaleLowerCase("tr-TR");
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(opt);
    };
    const preferCustomers = isIncomeVoucher(voucherForm.fisTuru);
    if (preferCustomers) {
      customerComboboxOptions.forEach(pushUnique);
      for (const a of cariAccounts) {
        if (a.type === "Müşteri") {
          pushUnique({ value: a.name, label: a.name, badge: "Müşteri Cari", badgeTone: "sky", sublabel: a.code });
        }
      }
      companyComboboxOptions.forEach(pushUnique);
    } else {
      companyComboboxOptions.forEach(pushUnique);
      for (const a of cariAccounts) {
        if (a.type === "Firma/Usta") {
          pushUnique({ value: a.name, label: a.name, badge: "Firma Cari", badgeTone: "amber", sublabel: a.code });
        }
      }
      customerComboboxOptions.forEach(pushUnique);
    }
    return out;
  }, [customerComboboxOptions, companyComboboxOptions, cariAccounts, voucherForm.fisTuru]);

  const firmaOptions = useMemo<ComboboxOption[]>(() => {
    const seen = new Set<string>();
    const out: ComboboxOption[] = [];
    const pushUnique = (opt: ComboboxOption) => {
      const key = opt.value.toLocaleLowerCase("tr-TR");
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(opt);
    };
    companyComboboxOptions.forEach(pushUnique);
    for (const a of cariAccounts) {
      if (a.type === "Firma/Usta") {
        const clean = a.name.replace(/\s*\((Tedarikçi|Firma|Usta|Firma\/Usta)\)\s*$/i, "").trim();
        pushUnique({ value: clean, label: clean, badge: "Firma Cari", badgeTone: "amber", sublabel: a.code });
      }
    }
    return out;
  }, [companyComboboxOptions, cariAccounts]);

  const allCounterpartyOptions = useMemo<ComboboxOption[]>(() => {
    const seen = new Set<string>();
    const out: ComboboxOption[] = [];
    const pushUnique = (opt: ComboboxOption) => {
      const key = opt.value.toLocaleLowerCase("tr-TR");
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(opt);
    };
    customerComboboxOptions.forEach(pushUnique);
    companyComboboxOptions.forEach(pushUnique);
    for (const a of cariAccounts) {
      const clean = a.name.replace(/\s*\((Müşteri|Tedarikçi|Firma|Usta|Firma\/Usta)\)\s*$/i, "").trim();
      pushUnique({
        value: clean,
        label: clean,
        badge: a.type,
        badgeTone: a.type === "Müşteri" ? "sky" : "amber",
        sublabel: a.code,
      });
    }
    return out;
  }, [customerComboboxOptions, companyComboboxOptions, cariAccounts]);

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

  const openEditVoucherModal = (v: AccountVoucher) => {
    const lowerType = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
    const isAlacaklandirma =
      lowerType.includes("alacaklandır") || lowerType.includes("alacaklandir");
    let targetType: "Müşteri" | "Firma" = "Müşteri";
    if (v.firmaAdi && !v.musteriAdi) {
      targetType = "Firma";
    } else if (v.musteriAdi) {
      targetType = "Müşteri";
    } else if (
      (v.borcluHesapKodu || "").trim().startsWith("320") ||
      (v.alacakliHesapKodu || "").trim().startsWith("320") ||
      isUstaVoucher(v.fisTuru) ||
      isCiroVoucher(v.fisTuru) ||
      lowerType.includes("ödeme") ||
      lowerType.includes("odeme") ||
      lowerType.includes("gider")
    ) {
      targetType = "Firma";
    }

    let rawCp = (v.musteriAdi || v.firmaAdi || "").trim();
    if (!rawCp) {
      const fallbackAccName = isDebitVoucher(v.fisTuru)
        ? v.borcluHesapAdi
        : isAlacaklandirma
          ? v.alacakliHesapAdi
          : "";
      rawCp = (fallbackAccName || "")
        .replace(/\s*\((Müşteri|Tedarikçi|Firma|Usta|Firma\/Usta)\)\s*$/i, "")
        .trim();
    }

    setEditingVoucher(v);
    setEditVoucherForm({
      id: v.id,
      fisTuru: v.fisTuru || "Tahsilat Fişi",
      fisNo: v.fisNo || "",
      fisTarihi: (v.fisTarihi || todayIso()).slice(0, 10),
      targetType,
      counterparty: rawCp,
      odemeCinsi: v.odemeCinsi || "Peşin",
      belgeNo: v.belgeNo || v.makbuzNo || "",
      vade: (v.vade || "").slice(0, 10),
      banka: v.banka || "",
      senetSubesi: v.senetSubesi || "",
      tutar: formatMoneyTR(v.toplamTutar || v.tutar || 0),
      aciklama: v.aciklama || "",
    });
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
    const bulkUpdates: Array<{ id: number; paidAmount: number; payments?: SalePaymentRow[] }> = [];
    const paymentDate = todayIso();
    for (const s of openSales) {
      if (left <= 0) break;
      const rem = Math.max(0, (s.totalAmount || 0) - (s.paidAmount || 0));
      const applied = Math.min(rem, left);
      if (applied > 0) {
        const nextPaid = Math.round(((s.paidAmount || 0) + applied) * 100) / 100;
        const nextPayments = syncSalePaymentsWithPaidAmount(s.payments, nextPaid, paymentDate);
        bulkUpdates.push(
          nextPayments ? { id: s.id, paidAmount: nextPaid, payments: nextPayments } : { id: s.id, paidAmount: nextPaid }
        );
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

  // Reverse previously applied customer payment across paid sales (LIFO) when a voucher is reduced or reassigned
  const reversePaymentFromCustomerSales = async (counterpartyName: string, amount: number) => {
    const cleanName = counterpartyName.trim().toLocaleLowerCase("tr-TR");
    if (!cleanName || amount <= 0) return;

    const allSales = data?.sales || [];
    const matchedCust = customers.find(
      (c) => (c.fullName || "").trim().toLocaleLowerCase("tr-TR") === cleanName
    );

    const paidSales = allSales
      .filter((s) => {
        if (s.iptal) return false;
        if ((s.paidAmount || 0) <= 0) return false;
        if (matchedCust && s.customerId === matchedCust.id) return true;
        return (s.customerName || "").trim().toLocaleLowerCase("tr-TR") === cleanName;
      })
      .sort((a, b) => (b.saleDate || "").localeCompare(a.saleDate || "") || b.id - a.id);

    let left = amount;
    const bulkUpdates: Array<{ id: number; paidAmount: number; payments?: SalePaymentRow[] }> = [];
    const paymentDate = todayIso();
    for (const s of paidSales) {
      if (left <= 0) break;
      const currentPaid = Math.max(0, s.paidAmount || 0);
      const deducted = Math.min(currentPaid, left);
      if (deducted > 0) {
        const nextPaid = Math.max(0, Math.round((currentPaid - deducted) * 100) / 100);
        const nextPayments = syncSalePaymentsWithPaidAmount(s.payments, nextPaid, paymentDate);
        bulkUpdates.push(
          nextPayments ? { id: s.id, paidAmount: nextPaid, payments: nextPayments } : { id: s.id, paidAmount: nextPaid }
        );
        left = Math.round((left - deducted) * 100) / 100;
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

  const getVoucherCariEffect = (v: {
    fisTuru: string;
    musteriAdi?: string;
    firmaAdi?: string;
    borcluHesapAdi?: string;
    alacakliHesapAdi?: string;
    tutar: number;
  }): {
    counterparty: string;
    allowedTypes: Array<AccountItem["type"]>;
    field: "debit" | "credit";
    amount: number;
    affectsCustomerSales: boolean;
  } | null => {
    const amount = Number(v.tutar) || 0;
    if (amount <= 0) return null;
    const lower = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
    const hasFirmaOnly = Boolean(v.firmaAdi && !v.musteriAdi);
    const hasMusteriOnly = Boolean(v.musteriAdi && !v.firmaAdi);

    if (lower.includes("tahsilat")) {
      const cp = (v.musteriAdi || v.firmaAdi || "").trim();
      if (!cp) return null;
      return {
        counterparty: cp,
        allowedTypes: hasFirmaOnly ? ["Firma/Usta", "Müşteri"] : ["Müşteri", "Firma/Usta"],
        field: "credit",
        amount,
        affectsCustomerSales: !hasFirmaOnly,
      };
    }

    if (lower.includes("alacaklandır") || lower.includes("alacaklandir")) {
      const cp = (v.musteriAdi || v.firmaAdi || v.alacakliHesapAdi || "").trim();
      if (!cp) return null;
      return {
        counterparty: cp,
        allowedTypes: hasFirmaOnly ? ["Firma/Usta"] : ["Müşteri", "Firma/Usta"],
        field: "credit",
        amount,
        affectsCustomerSales: Boolean(v.musteriAdi),
      };
    }

    if (isDebitVoucher(v.fisTuru)) {
      const cp = (v.musteriAdi || v.firmaAdi || v.borcluHesapAdi || "").trim();
      if (!cp) return null;
      return {
        counterparty: cp,
        allowedTypes: hasFirmaOnly ? ["Firma/Usta"] : ["Müşteri", "Firma/Usta"],
        field: "debit",
        amount,
        affectsCustomerSales: false,
      };
    }

    if (
      lower.includes("ödeme") ||
      lower.includes("odeme") ||
      isUstaVoucher(v.fisTuru) ||
      isCiroVoucher(v.fisTuru)
    ) {
      const cp = (v.firmaAdi || v.musteriAdi || "").trim();
      if (!cp) return null;
      return {
        counterparty: cp,
        allowedTypes: hasMusteriOnly ? ["Müşteri", "Firma/Usta"] : ["Firma/Usta", "Müşteri"],
        field: "debit",
        amount,
        affectsCustomerSales: false,
      };
    }

    return null;
  };

  const findLiquidAccount = (code: "100.01" | "102.01"): AccountItem | undefined => {
    const targetType = code === "100.01" ? "Kasa" : "Banka";
    return (
      accounts.find((a) => (a.code || "").trim() === code) ||
      accounts.find((a) => a.type === targetType)
    );
  };

  const adjustLiquidAccount = async (
    code: "100.01" | "102.01",
    field: "debit" | "credit",
    delta: number
  ) => {
    if (Math.abs(delta) < 0.001) return;
    const acc = findLiquidAccount(code);
    if (acc) {
      const nextVal = Math.max(0, Math.round(((acc[field] || 0) + delta) * 100) / 100);
      await fetch("/api/gaspro/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: acc.id, [field]: nextVal }),
      });
    } else if (delta > 0) {
      await fetch("/api/gaspro/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: code === "100.01" ? "Kasa" : "Banka",
          code,
          name: code === "100.01" ? "Merkez TL Kasası" : "Banka Hesabı",
          debit: field === "debit" ? Math.round(delta * 100) / 100 : 0,
          credit: field === "credit" ? Math.round(delta * 100) / 100 : 0,
          currency: "TRY",
          aktif: true,
        }),
      });
    }
  };

  const nextAccountCode = (prefix: string): string => {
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

  const handleUpdateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVoucher || !editVoucherForm) return;

    const numericAmount = parseTurkishNumber(editVoucherForm.tutar);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast("Lütfen geçerli bir tutar giriniz.");
      return;
    }

    const fisNoTrimmed = editVoucherForm.fisNo.trim() || editingVoucher.fisNo;
    const cp = editVoucherForm.counterparty.trim();
    const isFirma = editVoucherForm.targetType === "Firma";
    const fisTuru = editVoucherForm.fisTuru.trim() || editingVoucher.fisTuru;
    const odemeCinsi = editVoucherForm.odemeCinsi.trim() || "Peşin";
    const lowerType = fisTuru.toLocaleLowerCase("tr-TR");
    const isAlacaklandirma =
      lowerType.includes("alacaklandır") || lowerType.includes("alacaklandir");

    const matchedAcc = cp
      ? findMatchingAccount(
          cp,
          undefined,
          isFirma ? ["Firma/Usta", "Müşteri"] : ["Müşteri", "Firma/Usta"]
        )
      : undefined;

    let borcluHesapKodu = editingVoucher.borcluHesapKodu || "";
    let borcluHesapAdi = editingVoucher.borcluHesapAdi || "";
    let alacakliHesapKodu = editingVoucher.alacakliHesapKodu || "";
    let alacakliHesapAdi = editingVoucher.alacakliHesapAdi || "";
    let musteriAdi = isFirma ? "" : cp;
    let firmaAdi = isFirma ? cp : "";

    const standardKinds: ReadonlyArray<string> = [
      "Tahsilat Fişi",
      "Gelir Fişi",
      "Ödeme Fişi",
      "Gider Fişi",
      "Usta Hakedişi Ödemesi",
    ];

    if (standardKinds.includes(fisTuru)) {
      const mapped = buildAccountMapping(fisTuru as VoucherKind, odemeCinsi, cp);
      borcluHesapKodu = mapped.borcluHesapKodu;
      borcluHesapAdi = mapped.borcluHesapAdi;
      alacakliHesapKodu = mapped.alacakliHesapKodu;
      alacakliHesapAdi = mapped.alacakliHesapAdi;
      musteriAdi = isFirma ? "" : cp;
      firmaAdi = isFirma ? cp : "";
    } else if (isDebitVoucher(fisTuru)) {
      const accountCode = matchedAcc?.code || (isFirma ? "320.01" : "120.01");
      borcluHesapKodu = accountCode;
      borcluHesapAdi = matchedAcc?.name || cp || "Cari Hesap";
      alacakliHesapKodu = "600.01";
      alacakliHesapAdi = "Satış / Hizmet Gelirleri";
    } else if (isAlacaklandirma) {
      const accountCode = matchedAcc?.code || (isFirma ? "320.01" : "120.01");
      borcluHesapKodu = "610.01";
      borcluHesapAdi = "İade / Alacaklandırma";
      alacakliHesapKodu = accountCode;
      alacakliHesapAdi = matchedAcc?.name || cp || "Cari Hesap";
    } else if (lowerType.includes("çek girişi") || lowerType.includes("senet girişi")) {
      const isCek = lowerType.includes("çek");
      borcluHesapKodu = isCek ? "101.01" : "121.01";
      borcluHesapAdi = isCek ? "Alınan Çekler Portföyü" : "Alacak Senetleri Portföyü";
      alacakliHesapKodu = matchedAcc?.code || (isFirma ? "320.01" : "120.01");
      alacakliHesapAdi = matchedAcc?.name || cp || "Cari Hesap";
    } else if (isCiroVoucher(fisTuru)) {
      const isSenet = odemeCinsi.toLocaleLowerCase("tr-TR").includes("senet");
      borcluHesapKodu = matchedAcc?.code || "320.01";
      borcluHesapAdi = matchedAcc?.name || cp || "Firma / Usta";
      alacakliHesapKodu = isSenet ? "121.01" : "101.01";
      alacakliHesapAdi = isSenet ? "Alacak Senetleri Portföyü" : "Alınan Çekler Portföyü";
      musteriAdi = editingVoucher.musteriAdi || "";
      firmaAdi = cp;
    }

    setSaving(true);
    try {
      const patchPayload = {
        id: editingVoucher.id,
        fisTuru,
        fisNo: fisNoTrimmed,
        fisTarihi: editVoucherForm.fisTarihi || todayIso(),
        borcluHesapKodu,
        borcluHesapAdi,
        alacakliHesapKodu,
        alacakliHesapAdi,
        musteriAdi,
        firmaAdi,
        odemeCinsi,
        belgeNo: editVoucherForm.belgeNo.trim(),
        vade: editVoucherForm.vade.trim(),
        banka: editVoucherForm.banka.trim(),
        senetSubesi: editVoucherForm.senetSubesi.trim(),
        tutar: numericAmount,
        toplamTutar: numericAmount,
        aciklama: editVoucherForm.aciklama.trim(),
      };

      const res = await fetch("/api/gaspro/accountVouchers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patchPayload),
      });
      if (!res.ok) throw new Error("Fiş güncellenemedi");

      // Reconcile Cari Account balances (reverse old voucher effect, apply updated voucher effect)
      const oldAmount = editingVoucher.toplamTutar || editingVoucher.tutar || 0;
      const oldEffect = getVoucherCariEffect({
        fisTuru: editingVoucher.fisTuru,
        musteriAdi: editingVoucher.musteriAdi,
        firmaAdi: editingVoucher.firmaAdi,
        borcluHesapAdi: editingVoucher.borcluHesapAdi,
        alacakliHesapAdi: editingVoucher.alacakliHesapAdi,
        tutar: oldAmount,
      });
      const newEffect = getVoucherCariEffect({
        fisTuru,
        musteriAdi,
        firmaAdi,
        borcluHesapAdi,
        alacakliHesapAdi,
        tutar: numericAmount,
      });

      const accountDeltas = new Map<
        number,
        { acc: AccountItem; debitDelta: number; creditDelta: number }
      >();
      const recordDelta = (acc: AccountItem, field: "debit" | "credit", delta: number) => {
        const entry = accountDeltas.get(acc.id) || { acc, debitDelta: 0, creditDelta: 0 };
        if (field === "debit") entry.debitDelta += delta;
        else entry.creditDelta += delta;
        accountDeltas.set(acc.id, entry);
      };

      if (oldEffect) {
        const oldAcc = findMatchingAccount(
          oldEffect.counterparty,
          undefined,
          oldEffect.allowedTypes
        );
        if (oldAcc) recordDelta(oldAcc, oldEffect.field, -oldEffect.amount);
      }
      if (newEffect) {
        const newAcc = findMatchingAccount(
          newEffect.counterparty,
          undefined,
          newEffect.allowedTypes
        );
        if (newAcc) recordDelta(newAcc, newEffect.field, newEffect.amount);
      }

      const oldLiquid = getVoucherLiquidEffect(editingVoucher);
      const newLiquid = getVoucherLiquidEffect({
        fisTuru,
        odemeCinsi,
        borcluHesapKodu,
        alacakliHesapKodu,
        tutar: numericAmount,
      });
      if (oldLiquid) {
        const oldLiqAcc = findLiquidAccount(oldLiquid.code);
        if (oldLiqAcc) recordDelta(oldLiqAcc, oldLiquid.field, -oldLiquid.amount);
      }
      if (newLiquid) {
        const newLiqAcc = findLiquidAccount(newLiquid.code);
        if (newLiqAcc) {
          recordDelta(newLiqAcc, newLiquid.field, newLiquid.amount);
        } else {
          await adjustLiquidAccount(newLiquid.code, newLiquid.field, newLiquid.amount);
        }
      }

      for (const { acc, debitDelta, creditDelta } of accountDeltas.values()) {
        if (Math.abs(debitDelta) < 0.001 && Math.abs(creditDelta) < 0.001) continue;
        const nextDebit = Math.max(0, Math.round(((acc.debit || 0) + debitDelta) * 100) / 100);
        const nextCredit = Math.max(0, Math.round(((acc.credit || 0) + creditDelta) * 100) / 100);
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: acc.id,
            debit: nextDebit,
            credit: nextCredit,
          }),
        });
        if (ledgerAccount && ledgerAccount.id === acc.id) {
          setLedgerAccount({ ...acc, debit: nextDebit, credit: nextCredit });
        }
      }

      // Reconcile Customer Sales paidAmount if applicable
      const oldSaleCredit = oldEffect?.affectsCustomerSales ? oldEffect.amount : 0;
      const newSaleCredit = newEffect?.affectsCustomerSales ? newEffect.amount : 0;

      if (editingVoucher.satisNo && (oldSaleCredit > 0 || newSaleCredit > 0)) {
        const linkedSale = (data?.sales || []).find(
          (s) => s.saleNo === editingVoucher.satisNo
        );
        if (linkedSale) {
          const saleDelta = newSaleCredit - oldSaleCredit;
          if (Math.abs(saleDelta) >= 0.01) {
            const nextPaid = Math.max(
              0,
              Math.round(((linkedSale.paidAmount || 0) + saleDelta) * 100) / 100
            );
            const nextPayments = syncSalePaymentsWithPaidAmount(
              linkedSale.payments,
              nextPaid,
              editVoucherForm.fisTarihi || todayIso()
            );
            await fetch("/api/gaspro/sales", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                nextPayments
                  ? { id: linkedSale.id, paidAmount: nextPaid, payments: nextPayments }
                  : { id: linkedSale.id, paidAmount: nextPaid }
              ),
            });
          }
        }
      } else if (oldSaleCredit > 0 || newSaleCredit > 0) {
        const oldCpNorm = (oldEffect?.counterparty || "").trim().toLocaleLowerCase("tr-TR");
        const newCpNorm = (newEffect?.counterparty || "").trim().toLocaleLowerCase("tr-TR");
        if (oldCpNorm && oldCpNorm === newCpNorm) {
          const diff = Math.round((newSaleCredit - oldSaleCredit) * 100) / 100;
          if (diff > 0) {
            await applyPaymentToCustomerSales(newEffect!.counterparty, diff);
          } else if (diff < 0) {
            await reversePaymentFromCustomerSales(oldEffect!.counterparty, Math.abs(diff));
          }
        } else {
          if (oldSaleCredit > 0 && oldEffect) {
            await reversePaymentFromCustomerSales(oldEffect.counterparty, oldSaleCredit);
          }
          if (newSaleCredit > 0 && newEffect) {
            await applyPaymentToCustomerSales(newEffect.counterparty, newSaleCredit);
          }
        }
      }

      closeEditVoucherModal();
      await refresh();
      showToast(`"${fisNoTrimmed}" numaralı fiş başarıyla güncellendi.`);
    } catch {
      showToast("Fiş güncellenirken bir hata oluştu.");
    } finally {
      setSaving(false);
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

      // Sync Kasa (100.01) or Banka (102.01) account balance
      const liquidEffect = getVoucherLiquidEffect({
        fisTuru: voucherForm.fisTuru,
        odemeCinsi: voucherForm.odemeCinsi,
        borcluHesapKodu: mapping.borcluHesapKodu,
        alacakliHesapKodu: mapping.alacakliHesapKodu,
        tutar: numericAmount,
      });
      if (liquidEffect) {
        await adjustLiquidAccount(liquidEffect.code, liquidEffect.field, liquidEffect.amount);
      }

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
                credit: Math.round(((matched.credit || 0) + numericAmount) * 100) / 100,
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
                debit: Math.round(((matched.debit || 0) + numericAmount) * 100) / 100,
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

      // Credit customer 120.xx (or matched counterparty) account on Çek/Senet Girişi
      if (matched) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: matched.id,
            credit: Math.round(((matched.credit || 0) + numericAmount) * 100) / 100,
          }),
        });
      }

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
      const firmaCode = matchedFirma?.code || nextAccountCode("320");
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
          borcluHesapKodu: firmaCode,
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

      // Update matched Firma/Usta debit, or create a 320.xx account record if missing
      if (matchedFirma) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: matchedFirma.id,
            debit: Math.round(((matchedFirma.debit || 0) + amount) * 100) / 100,
          }),
        });
      } else {
        await fetch("/api/gaspro/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "Firma/Usta",
            code: firmaCode,
            name: targetFirma,
            debit: Math.round(amount * 100) / 100,
            credit: 0,
            currency: "TRY",
            aktif: true,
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

      // Update 102.01 Banka account balance on collection
      await adjustLiquidAccount("102.01", "debit", amount);

      if (v.musteriAdi) {
        await applyPaymentToCustomerSales(v.musteriAdi, amount);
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

          const amt = Number(v.toplamTutar || v.tutar) || 0;
          if (amt > 0) {
            // 1. Reverse Kasa (100.01) or Banka (102.01)
            const liquidEffect = getVoucherLiquidEffect(v);
            if (liquidEffect) {
              await adjustLiquidAccount(liquidEffect.code, liquidEffect.field, -liquidEffect.amount);
            }

            // 2. Reverse Cari account balance
            const lowerType = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
            const isPortfolioCollection =
              lowerType.includes("tahsilat") &&
              (v.alacakliHesapKodu === "101.01" || v.alacakliHesapKodu === "121.01");

            if (lowerType.includes("çek girişi") || lowerType.includes("senet girişi")) {
              const cp = (v.musteriAdi || v.firmaAdi || v.alacakliHesapAdi || "").trim();
              const matched = cp
                ? findMatchingAccount(cp, undefined, ["Müşteri", "Firma/Usta"])
                : undefined;
              if (matched) {
                await fetch("/api/gaspro/accounts", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    id: matched.id,
                    credit: Math.max(0, Math.round(((matched.credit || 0) - amt) * 100) / 100),
                  }),
                });
              }
            } else if (!isPortfolioCollection) {
              const cariEffect = getVoucherCariEffect({
                fisTuru: v.fisTuru,
                musteriAdi: v.musteriAdi,
                firmaAdi: v.firmaAdi,
                borcluHesapAdi: v.borcluHesapAdi,
                alacakliHesapAdi: v.alacakliHesapAdi,
                tutar: amt,
              });
              if (cariEffect) {
                const matched = findMatchingAccount(
                  cariEffect.counterparty,
                  undefined,
                  cariEffect.allowedTypes
                );
                if (matched) {
                  const prevVal = matched[cariEffect.field] || 0;
                  await fetch("/api/gaspro/accounts", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      id: matched.id,
                      [cariEffect.field]: Math.max(0, Math.round((prevVal - cariEffect.amount) * 100) / 100),
                    }),
                  });
                }
              }
            }

            // 3. Reverse sale.paidAmount + payments[i].odendi for customer collection/credit vouchers
            const affectsSales =
              lowerType.includes("tahsilat") ||
              lowerType.includes("alacaklandır") ||
              lowerType.includes("alacaklandir");
            if (affectsSales) {
              if (v.satisNo) {
                const linkedSale = (data?.sales || []).find((s) => s.saleNo === v.satisNo);
                if (linkedSale) {
                  const nextPaid = Math.max(
                    0,
                    Math.round(((linkedSale.paidAmount || 0) - amt) * 100) / 100
                  );
                  const nextPayments = syncSalePaymentsWithPaidAmount(
                    linkedSale.payments,
                    nextPaid,
                    todayIso()
                  );
                  await fetch("/api/gaspro/sales", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(
                      nextPayments
                        ? { id: linkedSale.id, paidAmount: nextPaid, payments: nextPayments }
                        : { id: linkedSale.id, paidAmount: nextPaid }
                    ),
                  });
                }
              } else if (v.musteriAdi) {
                await reversePaymentFromCustomerSales(v.musteriAdi, amt);
              }
            }
          }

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

  const showMainHesaplar =
    !voucherModalOpen &&
    !debitModalOpen &&
    !instrumentModalOpen &&
    !ciroModalOpen &&
    !ledgerAccount &&
    !(editingVoucher && editVoucherForm);

  return (
    <div className="space-y-6">
      {showMainHesaplar && (
        <>
      {/* Header & 6 Finance Actions */}
      <div className="flex flex-col gap-4 rounded-lg border border-slate-200 border-l-4 border-l-[#0f294a] bg-white p-5 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Ön Muhasebe
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Tahsilat, ödeme, borçlandırma, alacaklandırma, çek, senet ve ciro işlemleri
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openVoucherModal("Tahsilat Fişi")}
            className="inline-flex h-9 items-center whitespace-nowrap rounded-md bg-emerald-700 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
          >
            + Tahsilat
          </button>
          <button
            type="button"
            onClick={() => openVoucherModal("Ödeme Fişi")}
            className="inline-flex h-9 items-center whitespace-nowrap rounded-md bg-rose-700 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-rose-800"
          >
            - Ödeme
          </button>
          <button
            type="button"
            onClick={() => openDebitModal(undefined, "debit")}
            className="inline-flex h-9 items-center whitespace-nowrap rounded-md bg-amber-700 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-amber-800"
          >
            Borçlandırma
          </button>
          <button
            type="button"
            onClick={() => openDebitModal(undefined, "credit")}
            className="inline-flex h-9 items-center whitespace-nowrap rounded-md bg-sky-700 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
          >
            Alacaklandırma
          </button>
          <button
            type="button"
            onClick={openInstrumentModal}
            className="inline-flex h-9 items-center whitespace-nowrap rounded-md bg-[#0f294a] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#173a66]"
          >
            + Çek / Senet
          </button>
          <button
            type="button"
            onClick={() => openCiroModal()}
            className="inline-flex h-9 items-center whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Ciro Et
          </button>
        </div>
      </div>

      {/* Portfolio Çek / Senet Compact Summary Strip */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Portföydeki Çek &amp; Senet Özeti
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
            <span>
              Portföyde:{" "}
              <strong className="text-slate-900">
                {formatCurrencyTR(summary.portfoyTutar)}
              </strong>{" "}
              <span className="text-xs text-slate-500">({summary.portfoyAdet} adet)</span>
            </span>
            <span className="text-slate-300">|</span>
            <span>
              Ciro Edilen:{" "}
              <strong className="text-slate-900">{formatCurrencyTR(summary.ciroTutar)}</strong>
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
        <button
          type="button"
          onClick={() => setActiveTab("cek")}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
        >
          Çek &amp; Senet Portföyüne Git
        </button>
      </div>

      {/* Main Content Card with 4 Clean Tabs */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 sm:px-6">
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
                className={`rounded-md px-3.5 py-2 text-sm font-semibold transition-colors ${
                  activeTab === tab.id
                    ? "bg-[#0f294a] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportActiveTab}
            className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Excel (CSV)
          </button>
        </div>

        {/* TAB 1: KASA & BANKA */}
        {activeTab === "kasa" && (
          <div className="space-y-6 p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Tek Kasa Kartı */}
              <div className="rounded-lg border border-slate-200 border-t-4 border-t-emerald-600 bg-white p-5">
                <div>
                  <span className="inline-flex rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                    Nakit
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">Kasa</h3>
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

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    onClick={() => openVoucherModal("Tahsilat Fişi")}
                    className="inline-flex h-8 items-center rounded border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    + Tahsilat
                  </button>
                  <button
                    type="button"
                    onClick={() => openVoucherModal("Ödeme Fişi")}
                    className="inline-flex h-8 items-center rounded border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    - Ödeme
                  </button>
                </div>
              </div>

              {/* Tek Banka Kartı (banka adı olmadan) */}
              <div className="rounded-lg border border-slate-200 border-t-4 border-t-[#0f294a] bg-white p-5">
                <div>
                  <span className="inline-flex rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    Banka Hesabı
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">Banka</h3>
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

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    onClick={() => openVoucherModal("Tahsilat Fişi")}
                    className="inline-flex h-8 items-center rounded border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    + Tahsilat
                  </button>
                  <button
                    type="button"
                    onClick={() => openVoucherModal("Ödeme Fişi")}
                    className="inline-flex h-8 items-center rounded border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    - Ödeme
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
                      <th className="px-4 py-3 text-right whitespace-nowrap">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {kasaBankVouchers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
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
                              {stripInternalTags(v.aciklama) && (
                                <div className="text-xs text-slate-500">{stripInternalTags(v.aciklama)}</div>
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
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditVoucherModal(v)}
                                aria-label={`${v.fisNo} fişini düzenle`}
                                className="inline-flex h-7 items-center rounded border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                              >
                                Düzenle
                              </button>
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
                                className="inline-flex h-7 items-center rounded border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
                              >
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
                                className="inline-flex h-7 items-center rounded border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                              >
                                {a.type === "Müşteri" ? "Tahsilat" : "Ödeme"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setLedgerAccount(a)}
                                className="inline-flex h-7 items-center rounded border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                              >
                                Ekstre
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAccount(a)}
                                aria-label={`${a.name} hesabını sil`}
                                title="Sil"
                                className="inline-flex h-7 items-center rounded border border-slate-200 px-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50"
                              >
                                Sil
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
                                    className="inline-flex h-7 items-center rounded border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                                  >
                                    Ciro Et
                                  </button>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleCollectInstrument(v)}
                                    className="inline-flex h-7 items-center rounded border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                                  >
                                    Tahsil Et
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditVoucherModal(v)}
                                aria-label={`${v.belgeNo || v.fisNo} kaydını düzenle`}
                                className="inline-flex h-7 items-center rounded border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                              >
                                Düzenle
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteVoucher(v)}
                                aria-label={`${v.belgeNo || v.fisNo} kaydını sil`}
                                title="Sil"
                                className="inline-flex h-7 items-center rounded border border-slate-200 px-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50"
                              >
                                Sil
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
                            {(() => {
                              const cleanAciklama = stripInternalTags(v.aciklama);
                              return (cleanAciklama || v.satisNo || v.belgeNo) ? (
                                <div className="mt-0.5 text-xs text-slate-500">
                                  {v.belgeNo ? `Belge #${v.belgeNo}` : ""}
                                  {v.belgeNo && (v.satisNo || cleanAciklama) ? " • " : ""}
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
                                  {v.satisNo && cleanAciklama ? " • " : ""}
                                  {cleanAciklama}
                                </div>
                              ) : null;
                            })()}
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
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditVoucherModal(v)}
                                aria-label={`${v.fisNo} hareketini düzenle`}
                                className="inline-flex h-7 items-center rounded border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                              >
                                Düzenle
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteVoucher(v)}
                                aria-label={`${v.fisNo} hareketini sil`}
                                title="Sil"
                                className="inline-flex h-7 items-center rounded border border-slate-200 px-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50"
                              >
                                Sil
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
        </>
      )}

      {/* DEDICATED PAGE 1: TAHSİLAT / ÖDEME / GİDER / USTA HAKEDİŞİ */}
      {voucherModalOpen && !(editingVoucher && editVoucherForm) && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={closeVoucherModal}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Ön Muhasebeye Dön
            </button>
          </div>
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                <SearchableCombobox
                  value={voucherForm.counterparty}
                  onChange={(val) =>
                    setVoucherForm((prev) => ({ ...prev, counterparty: val }))
                  }
                  options={counterpartyOptions}
                  accent="teal"
                  ariaLabel={isIncomeVoucher(voucherForm.fisTuru) ? "Müşteri veya kaynak ara" : "Usta, firma veya gider kalemi ara"}
                  placeholder={
                    isIncomeVoucher(voucherForm.fisTuru)
                      ? "Müşteri adı, telefon veya kod ile ara..."
                      : "Usta, firma, telefon veya gider kalemi ara..."
                  }
                />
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

      {/* DEDICATED PAGE 2: BORÇLANDIRMA / ALACAKLANDIRMA */}
      {debitModalOpen && !(editingVoucher && editVoucherForm) && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={closeDebitModal}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Ön Muhasebeye Dön
            </button>
          </div>
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-xs">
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

              {/* Arama + Seçim */}
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">
                  {debitForm.targetType === "Müşteri" ? "Müşteri Ara ve Seç *" : "Firma Ara ve Seç *"}
                </label>
                <SearchableCombobox
                  required
                  value={debitForm.counterparty}
                  onChange={(val) =>
                    setDebitForm((prev) => ({
                      ...prev,
                      accountId: "",
                      counterparty: val,
                    }))
                  }
                  options={
                    debitForm.targetType === "Müşteri"
                      ? customerComboboxOptions
                      : companyComboboxOptions
                  }
                  accent="amber"
                  ariaLabel={debitForm.targetType === "Müşteri" ? "Müşteri ara ve seç" : "Firma ara ve seç"}
                  placeholder={
                    debitForm.targetType === "Müşteri"
                      ? "Müşteri adı, telefon veya kod ile ara..."
                      : "Firma ünvanı, yetkili veya telefon ile ara..."
                  }
                />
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

      {/* DEDICATED PAGE 3: ÇEK / SENET GİRİŞİ */}
      {instrumentModalOpen && !(editingVoucher && editVoucherForm) && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={closeInstrumentModal}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Ön Muhasebeye Dön
            </button>
          </div>
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                        ? "border-[#0f294a] bg-[#0f294a] text-white"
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
                <SearchableCombobox
                  required
                  value={instrumentForm.counterparty}
                  onChange={(val) =>
                    setInstrumentForm((prev) => ({ ...prev, counterparty: val }))
                  }
                  options={allCounterpartyOptions}
                  accent="indigo"
                  ariaLabel="Keşideci müşteri veya firma ara"
                  placeholder="Keşideci müşteri, firma veya telefon ara..."
                />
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
                  className="h-10 rounded-xl bg-[#0f294a] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1a3a63] disabled:opacity-60"
                >
                  {saving ? "Kaydediliyor..." : "Portföye Ekle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DEDICATED PAGE 4: CİRO ET */}
      {ciroModalOpen && !(editingVoucher && editVoucherForm) && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCiroModalOpen(false)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Ön Muhasebeye Dön
            </button>
          </div>
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                    className="h-10 rounded-xl bg-[#0f294a] px-4 text-sm font-semibold text-white hover:bg-[#1a3a63]"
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
                  <SearchableCombobox
                    required
                    value={ciroForm.targetFirma}
                    onChange={(val) =>
                      setCiroForm((prev) => ({ ...prev, targetFirma: val }))
                    }
                    options={firmaOptions}
                    accent="violet"
                    ariaLabel="Ciro edilecek firma veya usta ara"
                    placeholder="Tedarikçi firma, usta veya telefon ara..."
                  />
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

      {/* DEDICATED PAGE 5: EKSTRE */}
      {ledgerAccount && !(editingVoucher && editVoucherForm) && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setLedgerAccount(null)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Ön Muhasebeye Dön
            </button>
          </div>
          <div className="flex w-full flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                  className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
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
                        <th className="px-4 py-2.5 text-right">İşlem</th>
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
                            <td className="px-4 py-2.5 text-slate-700">{stripInternalTags(v.aciklama) || "-"}</td>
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
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditVoucherModal(v)}
                                aria-label={`${v.fisNo} fişini düzenle`}
                                className="inline-flex h-7 items-center rounded border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                              >
                                Düzenle
                              </button>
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

      {/* DEDICATED PAGE 6: FİŞ DÜZENLE */}
      {editingVoucher && editVoucherForm && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={closeEditVoucherModal}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Geri Dön
            </button>
          </div>
          <div className="flex w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Fiş Düzenle — {editingVoucher.fisNo}
                </h2>
                <p className="text-xs text-slate-500">
                  Fiş bilgilerini güncelleyin; cari hesap bakiyesi otomatik senkronize edilir.
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditVoucherModal}
                aria-label="Düzenleme formunu kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateVoucher} className="space-y-4 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Fiş Türü
                  </label>
                  <select
                    value={editVoucherForm.fisTuru}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      const lower = nextType.toLocaleLowerCase("tr-TR");
                      setEditVoucherForm((prev) => {
                        if (!prev) return prev;
                        let nextTarget = prev.targetType;
                        let nextPay = prev.odemeCinsi;
                        if (nextType === "Tahsilat Fişi" || nextType === "Gelir Fişi") {
                          nextTarget = "Müşteri";
                        } else if (
                          nextType === "Ödeme Fişi" ||
                          nextType === "Gider Fişi" ||
                          nextType === "Usta Hakedişi Ödemesi" ||
                          isCiroVoucher(nextType)
                        ) {
                          nextTarget = "Firma";
                        }
                        if (isDebitVoucher(nextType)) {
                          nextPay = "Cari Borçlandırma";
                        } else if (
                          lower.includes("alacaklandır") ||
                          lower.includes("alacaklandir")
                        ) {
                          nextPay = "Cari Alacaklandırma";
                        } else if (nextType === "Çek Girişi") {
                          nextPay = "Çek";
                        } else if (nextType === "Senet Girişi") {
                          nextPay = "Senet";
                        }
                        return {
                          ...prev,
                          fisTuru: nextType,
                          targetType: nextTarget,
                          odemeCinsi: nextPay,
                        };
                      });
                    }}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
                  >
                    {!EDITABLE_VOUCHER_TYPES.includes(
                      editVoucherForm.fisTuru as (typeof EDITABLE_VOUCHER_TYPES)[number]
                    ) && (
                      <option value={editVoucherForm.fisTuru}>{editVoucherForm.fisTuru}</option>
                    )}
                    {EDITABLE_VOUCHER_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Fiş No
                  </label>
                  <input
                    required
                    value={editVoucherForm.fisNo}
                    onChange={(e) =>
                      setEditVoucherForm((prev) =>
                        prev ? { ...prev, fisNo: e.target.value } : prev
                      )
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-sm text-slate-900 outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-sm font-medium text-slate-700">
                    Cari Taraf ({editVoucherForm.targetType === "Müşteri" ? "Müşteri" : "Firma / Usta"})
                  </label>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
                    {(["Müşteri", "Firma"] as const).map((tt) => (
                      <button
                        key={tt}
                        type="button"
                        onClick={() =>
                          setEditVoucherForm((prev) =>
                            prev ? { ...prev, targetType: tt } : prev
                          )
                        }
                        className={`rounded-md px-2.5 py-1 transition-colors ${
                          editVoucherForm.targetType === tt
                            ? "bg-white text-teal-700 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {tt === "Müşteri" ? "Müşteri" : "Firma / Usta"}
                      </button>
                    ))}
                  </div>
                </div>
                <SearchableCombobox
                  value={editVoucherForm.counterparty}
                  onChange={(val) =>
                    setEditVoucherForm((prev) => {
                      if (!prev) return prev;
                      const norm = val.trim().toLocaleLowerCase("tr-TR");
                      const isKnownCustomer = customers.some(
                        (c) => (c.fullName || "").trim().toLocaleLowerCase("tr-TR") === norm
                      );
                      const isKnownCompany = companies.some(
                        (co) => (co.unvan || "").trim().toLocaleLowerCase("tr-TR") === norm
                      );
                      let nextTarget = prev.targetType;
                      if (isKnownCustomer && !isKnownCompany) nextTarget = "Müşteri";
                      else if (isKnownCompany && !isKnownCustomer) nextTarget = "Firma";
                      return { ...prev, counterparty: val, targetType: nextTarget };
                    })
                  }
                  options={allCounterpartyOptions}
                  accent="teal"
                  ariaLabel="Cari müşteri veya firma seç"
                  placeholder="Müşteri, firma veya usta ara..."
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Ödeme Yöntemi
                  </label>
                  <select
                    value={editVoucherForm.odemeCinsi}
                    onChange={(e) =>
                      setEditVoucherForm((prev) =>
                        prev ? { ...prev, odemeCinsi: e.target.value } : prev
                      )
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
                  >
                    {editVoucherForm.odemeCinsi &&
                      !EDITABLE_PAYMENT_METHODS.includes(
                        editVoucherForm.odemeCinsi as (typeof EDITABLE_PAYMENT_METHODS)[number]
                      ) && (
                        <option value={editVoucherForm.odemeCinsi}>
                          {editVoucherForm.odemeCinsi}
                        </option>
                      )}
                    {EDITABLE_PAYMENT_METHODS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Fiş Tarihi *
                  </label>
                  <input
                    type="date"
                    required
                    value={editVoucherForm.fisTarihi}
                    onChange={(e) =>
                      setEditVoucherForm((prev) =>
                        prev ? { ...prev, fisTarihi: e.target.value } : prev
                      )
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tutar (₺) *
                  </label>
                  <MoneyInput
                    required
                    value={editVoucherForm.tutar}
                    onValueChange={(formatted) =>
                      setEditVoucherForm((prev) =>
                        prev ? { ...prev, tutar: formatted } : prev
                      )
                    }
                    placeholder="Örn: 25.000"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold text-slate-900 outline-none focus:border-teal-500"
                  />
                  {editVoucherForm.tutar.trim() &&
                    Number.isFinite(parseTurkishNumber(editVoucherForm.tutar)) &&
                    parseTurkishNumber(editVoucherForm.tutar) > 0 && (
                      <p className="mt-1 text-xs font-medium text-teal-700">
                        Tutar: {formatCurrencyTR(parseTurkishNumber(editVoucherForm.tutar))}
                      </p>
                    )}
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Belge / Makbuz No
                  </label>
                  <input
                    value={editVoucherForm.belgeNo}
                    onChange={(e) =>
                      setEditVoucherForm((prev) =>
                        prev ? { ...prev, belgeNo: e.target.value } : prev
                      )
                    }
                    placeholder="Opsiyonel belge veya makbuz no"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {(isInstrumentRecord({
                ...editingVoucher,
                fisTuru: editVoucherForm.fisTuru,
                odemeCinsi: editVoucherForm.odemeCinsi,
              }) ||
                isCiroVoucher(editVoucherForm.fisTuru) ||
                Boolean(
                  editVoucherForm.vade || editVoucherForm.banka || editVoucherForm.senetSubesi
                )) && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Vade Tarihi
                    </label>
                    <input
                      type="date"
                      value={editVoucherForm.vade}
                      onChange={(e) =>
                        setEditVoucherForm((prev) =>
                          prev ? { ...prev, vade: e.target.value } : prev
                        )
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Banka
                    </label>
                    <input
                      value={editVoucherForm.banka}
                      onChange={(e) =>
                        setEditVoucherForm((prev) =>
                          prev ? { ...prev, banka: e.target.value } : prev
                        )
                      }
                      placeholder="Banka adı"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Şube
                    </label>
                    <input
                      value={editVoucherForm.senetSubesi}
                      onChange={(e) =>
                        setEditVoucherForm((prev) =>
                          prev ? { ...prev, senetSubesi: e.target.value } : prev
                        )
                      }
                      placeholder="Şube"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Açıklama
                </label>
                <input
                  value={editVoucherForm.aciklama}
                  onChange={(e) =>
                    setEditVoucherForm((prev) =>
                      prev ? { ...prev, aciklama: e.target.value } : prev
                    )
                  }
                  placeholder="Fiş açıklaması..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeEditVoucherModal}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-xl bg-teal-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-700 disabled:opacity-60"
                >
                  {saving ? "Güncelleniyor..." : "Değişiklikleri Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function VoucherTypeBadge({ fisTuru }: { fisTuru: string }) {
  if (isDebitVoucher(fisTuru)) {
    return (
      <span className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
        {fisTuru}
      </span>
    );
  }
  if (isCiroVoucher(fisTuru)) {
    return (
      <span className="inline-flex items-center rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
        {fisTuru}
      </span>
    );
  }
  if (isUstaVoucher(fisTuru)) {
    return (
      <span className="inline-flex items-center rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
        {fisTuru}
      </span>
    );
  }
  const income = isIncomeVoucher(fisTuru);
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${
        income
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-rose-200 bg-rose-50 text-rose-700"
      }`}
    >
      {income ? "+" : "-"} {fisTuru}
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
