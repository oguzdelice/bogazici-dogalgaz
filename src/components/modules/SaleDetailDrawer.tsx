"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Trash2,
  X,
} from "lucide-react";
import { useGasPro } from "@/components/GasProContext";
import { MoneyInput } from "@/components/MoneyInput";
import { getStepsForSaleCode, STANDARD_STEP_LIBRARY } from "@/lib/gaspro-menus";
import { formatMoneyTR, formatPhoneTR, formatTcKimlik } from "@/lib/input-format";
import type {
  AccountItem,
  Sale,
  SaleMaterialRow,
  SalePaymentRow,
  SaleStepRow,
} from "@/types/gaspro";

export interface ActiveStageDef {
  stageKey: number;
  label: string;
  fullLabel: string;
  dept: string;
  badgeClass: string;
  pillActiveClass: string;
}

export const ACTIVE_SALE_STAGES: readonly ActiveStageDef[] = [
  {
    stageKey: 2,
    label: "Evrak Kontrol",
    fullLabel: "Muhasebe Evrak Kontrol",
    dept: "Muhasebe",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100/80",
    pillActiveClass: "bg-amber-500 text-white border-amber-500 shadow-xs",
  },
  {
    stageKey: 1,
    label: "Malzeme Sevk",
    fullLabel: "Malzeme Sevk",
    dept: "Depo",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100/80",
    pillActiveClass: "bg-sky-600 text-white border-sky-600 shadow-xs",
  },
  {
    stageKey: 8,
    label: "Röleve",
    fullLabel: "Röleve Geliş",
    dept: "Proje / SİDAŞ",
    badgeClass:
      "bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100/80",
    pillActiveClass: "bg-indigo-600 text-white border-indigo-600 shadow-xs",
  },
  {
    stageKey: 18,
    label: "Gaz Açma",
    fullLabel: "SİDAŞ Gaz Açma",
    dept: "Proje / SİDAŞ",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100/80",
    pillActiveClass: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
  },
  {
    stageKey: 15,
    label: "Servis Yazdırma",
    fullLabel: "Servis Yazdırma Tarihi",
    dept: "Proje / SİDAŞ",
    badgeClass:
      "bg-cyan-50 text-cyan-800 border-cyan-300 hover:bg-cyan-100/80",
    pillActiveClass: "bg-cyan-600 text-white border-cyan-600 shadow-xs",
  },
  {
    stageKey: 29,
    label: "Fatura Kesme",
    fullLabel: "Fatura Kesme",
    dept: "Muhasebe",
    badgeClass:
      "bg-violet-50 text-violet-800 border-violet-300 hover:bg-violet-100/80",
    pillActiveClass: "bg-violet-600 text-white border-violet-600 shadow-xs",
  },
  {
    stageKey: 35,
    label: "Usta Hakediş",
    fullLabel: "Usta Hakediş",
    dept: "Muhasebe",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-300 hover:bg-teal-100/80",
    pillActiveClass: "bg-teal-600 text-white border-teal-600 shadow-xs",
  },
] as const;

const DEFAULT_JOB_TYPES = [
  { code: "100", name: "Kombi + Montaj + Proje" },
  { code: "120", name: "Kombi+Plastik Tesisat+Radyatör" },
  { code: "80", name: "Kombi Satış" },
  { code: "200", name: "Proje Yapımı" },
  { code: "90", name: "Kombi + Montaj" },
  { code: "20", name: "Daire İçi Doğalgaz" },
  { code: "70", name: "Şofben + Montaj + Proje" },
];

const INSTALLMENT_PAYMENT_OPTIONS = [
  "Senet",
  "Peşin",
  "Nakit",
  "Havale / EFT",
  "Kredi Kartı",
  "Çek",
] as const;

export const PAYMENT_METHODS = ["Senet"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

type DrawerTab =
  | "borclandirma_odeme"
  | "usta"
  | "malzeme"
  | "adimlar"
  | "fatura";

export function normalizePaymentMethod(val?: string | null): PaymentMethod {
  void val;
  return "Senet";
}

/**
 * Safely parses Turkish formatted numbers (e.g. "48.000" -> 48000, "8.000" -> 8000,
 * "48.000,50" -> 48000.5, "1.250.000" -> 1250000) as well as plain digits.
 */
export function parseAmount(raw: string | number | null | undefined): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.max(0, raw) : 0;
  }
  if (!raw) return 0;
  let str = String(raw).trim().replace(/[₺\s]|TL/gi, "");
  if (!str) return 0;

  const hasDot = str.includes(".");
  const hasComma = str.includes(",");

  if (hasDot && hasComma) {
    str = str.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    const parts = str.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      str = `${parts[0]}.${parts[1]}`;
    } else {
      str = str.replace(/,/g, "");
    }
  } else if (hasDot) {
    const parts = str.split(".");
    if (parts.length > 2) {
      str = str.replace(/\./g, "");
    } else if (parts[1].length === 3) {
      // Single dot followed by 3 digits in TR currency = thousands separator ("48.000" -> 48000)
      str = `${parts[0]}${parts[1]}`;
    }
  }

  str = str.replace(/[^0-9.]/g, "");
  const n = Number(str);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function formatAmountInput(n: number): string {
  return formatMoneyTR(n);
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatDateTR(val?: string | null): string {
  if (!val) return "-";
  const trimmed = val.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return trimmed;
}

function todayISO(): string {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function addMonthsISO(startIso: string, addMonths: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((startIso || "").trim());
  const baseYear = match ? Number(match[1]) : new Date().getFullYear();
  const baseMonth = match ? Number(match[2]) - 1 : new Date().getMonth();
  const baseDay = match ? Number(match[3]) : new Date().getDate();

  const targetMonthTotal = baseMonth + addMonths;
  const targetYear = baseYear + Math.floor(targetMonthTotal / 12);
  const targetMonth = ((targetMonthTotal % 12) + 12) % 12;
  const daysInTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(baseDay, daysInTargetMonth);

  const yyyy = String(targetYear);
  const mm = String(targetMonth + 1).padStart(2, "0");
  const dd = String(clampedDay).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function nextSaleNo(saleNos: string[]): string {
  let maxNum = 500;
  for (const code of saleNos) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `STS-${new Date().getFullYear()}-${maxNum + 1}`;
}

export function getStageDef(stageCode: number): ActiveStageDef {
  const active = ACTIVE_SALE_STAGES.find((s) => s.stageKey === stageCode);
  if (active) return active;
  const lib = STANDARD_STEP_LIBRARY.find((s) => s.stageKey === stageCode);
  if (lib) {
    return {
      stageKey: lib.stageKey,
      label: lib.label.replace(/\s+Tarihi$/i, ""),
      fullLabel: lib.label,
      dept: lib.dept,
      badgeClass:
        "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200/80",
      pillActiveClass: "bg-slate-700 text-white border-slate-700 shadow-xs",
    };
  }
  return ACTIVE_SALE_STAGES[0];
}

function normalizeCariName(name: string): string {
  return (name || "")
    .replace(/\s*\((Müşteri|Tedarikçi|Usta|Firma)\)\s*$/i, "")
    .trim()
    .toLocaleLowerCase("tr-TR");
}

function nextAccountCode(
  prefix: "120.01" | "320.01",
  list: AccountItem[]
): string {
  let maxSeq = 0;
  const re = new RegExp(`^${prefix.replace(".", "\\.")}\\.(\\d+)$`);
  for (const a of list) {
    const m = re.exec((a.code || "").trim());
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}.${String(maxSeq + 1).padStart(3, "0")}`;
}

function resolveCollectionAccount(
  method: string,
  list: AccountItem[]
): { account: AccountItem | null; code: string; name: string } {
  const lower = (method || "Senet").trim().toLocaleLowerCase("tr-TR");
  const isBank =
    lower.includes("banka") ||
    lower.includes("havale") ||
    lower.includes("eft") ||
    lower.includes("kart") ||
    lower.includes("pos");
  if (isBank) {
    const bankAcc =
      list.find((a) => (a.code || "").trim() === "102.01") ||
      list.find((a) => a.type === "Banka") ||
      null;
    return {
      account: bankAcc,
      code: bankAcc?.code || "102.01",
      name: bankAcc?.name || "Banka Hesabı",
    };
  }
  const kasaAcc =
    list.find((a) => (a.code || "").trim() === "100.01") ||
    list.find((a) => a.type === "Kasa") ||
    null;
  return {
    account: kasaAcc,
    code: kasaAcc?.code || "100.01",
    name: kasaAcc?.name || "Merkez TL Kasası",
  };
}

async function syncCariAccount(params: {
  accounts: AccountItem[];
  name: string;
  kind: "customer" | "usta";
  debitDelta?: number;
  creditDelta?: number;
}): Promise<{ code: string; name: string }> {
  const { accounts, name, kind, debitDelta = 0, creditDelta = 0 } = params;
  const trimmed = name.trim() || (kind === "customer" ? "Müşteri" : "Usta");
  const normTarget = normalizeCariName(trimmed);
  const codePrefix = kind === "customer" ? "120" : "320";
  const accountType = kind === "customer" ? "Müşteri" : "Firma/Usta";

  const existing = accounts.find(
    (a) =>
      (a.type === accountType || (a.code || "").startsWith(codePrefix)) &&
      normalizeCariName(a.name || "") === normTarget
  );

  if (existing) {
    const nextDebit = Math.max(0, (existing.debit || 0) + debitDelta);
    const nextCredit = Math.max(0, (existing.credit || 0) + creditDelta);
    if (debitDelta !== 0 || creditDelta !== 0) {
      await fetch("/api/gaspro/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: existing.id,
          debit: nextDebit,
          credit: nextCredit,
        }),
      });
    }
    return { code: existing.code, name: existing.name };
  }

  const newCode = nextAccountCode(
    kind === "customer" ? "120.01" : "320.01",
    accounts
  );
  const newName =
    kind === "customer" ? `${trimmed} (Müşteri)` : `${trimmed} (Usta)`;
  const res = await fetch("/api/gaspro/accounts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      aktif: true,
      code: newCode,
      name: newName,
      type: accountType,
      debit: Math.max(0, debitDelta),
      credit: Math.max(0, creditDelta),
      currency: "TRY",
    }),
  });
  if (res.ok) {
    const json = (await res.json()) as { item?: AccountItem };
    if (json.item) {
      return { code: json.item.code, name: json.item.name };
    }
  }
  return { code: newCode, name: newName };
}

export function computeNextActiveStage(steps: SaleStepRow[]): {
  stageCode: number;
  stageName: string;
  allCompleted: boolean;
} {
  const firstIncomplete = steps.find((s) => !s.tamamlandi);
  if (firstIncomplete) {
    const known = ACTIVE_SALE_STAGES.find((s) => s.stageKey === firstIncomplete.id);
    return {
      stageCode: firstIncomplete.id,
      stageName: known ? known.fullLabel : firstIncomplete.isTanimi,
      allCompleted: false,
    };
  }
  const lastStep = steps[steps.length - 1];
  return {
    stageCode: lastStep ? lastStep.id : 35,
    stageName: "Tamamlandı",
    allCompleted: true,
  };
}

function buildStepsForCode(
  saleCode: string,
  existingSteps: SaleStepRow[],
  defaultOwner: string,
  sale?: Sale | null,
  catalogs?: Array<{ catalogKey: string; name: string; description?: string; active?: boolean }>
): SaleStepRow[] {
  const template = getStepsForSaleCode(saleCode, catalogs);
  return template.map((st) => {
    const match = existingSteps.find(
      (row) =>
        row.id === st.stageKey ||
        row.isTanimi.toLowerCase().includes(st.label.toLowerCase()) ||
        st.label.toLowerCase().includes(row.isTanimi.toLowerCase())
    );
    if (match) {
      return {
        ...match,
        id: st.stageKey,
        isTanimi: st.label,
        sorumluBolum: match.sorumluBolum || st.dept,
      };
    }
    return {
      id: st.stageKey,
      isTanimi: st.label,
      sorumluBolum: st.dept,
      isiYapan: defaultOwner,
      tarih: sale && sale.stageCode === st.stageKey ? sale.saleDate || "" : "",
      terminTarihi: "",
      tamamlandi: false,
    };
  });
}

function buildInitialSteps(
  sale: Sale | null,
  initialCode?: string,
  catalogs?: Array<{ catalogKey: string; name: string; description?: string; active?: boolean }>
): SaleStepRow[] {
  const code = sale?.saleCode || initialCode || "100";
  const existing = sale?.steps || [];
  return buildStepsForCode(code, existing, sale?.ustasi || sale?.salesperson || "", sale, catalogs);
}

export interface SaleDetailDrawerProps {
  sale: Sale | null;
  initialCustomerId?: number | null;
  onClose: () => void;
}

export function SaleDetailDrawer({
  sale,
  initialCustomerId,
  onClose,
}: SaleDetailDrawerProps) {
  const { data, refresh, showToast, confirmDelete, currentUser } = useGasPro();

  const customers = useMemo(() => data?.customers || [], [data?.customers]);
  const sales = useMemo(() => data?.sales || [], [data?.sales]);
  const stocks = useMemo(() => data?.stocks || [], [data?.stocks]);
  const companies = useMemo(() => data?.companies || [], [data?.companies]);
  const catalogs = useMemo(() => data?.catalogs || [], [data?.catalogs]);
  const accounts = useMemo(() => data?.accounts || [], [data?.accounts]);
  const accountVouchers = useMemo(
    () => data?.accountVouchers || [],
    [data?.accountVouchers]
  );
  const stockVouchers = useMemo(
    () => data?.stockVouchers || [],
    [data?.stockVouchers]
  );

  // Track active sale record (starts null for New Job; becomes persisted Sale once created)
  const [activeSale, setActiveSale] = useState<Sale | null>(sale);
  const isNew = activeSale === null;

  // DEFAULT FIRST TAB: 1. Borçlandırma & Ödeme
  const [tab, setTab] = useState<DrawerTab>("borclandirma_odeme");
  const [saving, setSaving] = useState(false);

  // Catalog job types (`satis_kodlari`) — extract numeric code, put code first, sort 10, 20, 30...
  const jobTypeOptions = useMemo(() => {
    const extractJobType = (c: { name: string; description?: string }) => {
      const desc = (c.description || "").trim();
      const nm = (c.name || "").trim();
      const descCodeMatch = desc.match(/Kod:\s*(\d+)/i);
      const nameIsNum = /^\d+$/.test(nm);
      const code = descCodeMatch ? descCodeMatch[1] : nameIsNum ? nm : "";
      const numCode = code ? Number(code) : Number.MAX_SAFE_INTEGER;
      const rawTitle = nameIsNum
        ? desc.replace(/^Kod:\s*\d+\s*\|?\s*/i, "").trim() || nm
        : nm;
      const title = code
        ? rawTitle.replace(new RegExp(`^${code}\\s*[-—:|]\\s*`), "").trim() || rawTitle
        : rawTitle;
      const displayName = code ? `Kod: ${code} — ${title}` : title;
      return {
        code: code || nm,
        numCode,
        name: displayName,
        labelOnly: title,
      };
    };

    const sortByNum = <T extends { numCode: number; code: string }>(arr: T[]) =>
      [...arr].sort((a, b) =>
        a.numCode !== b.numCode
          ? a.numCode - b.numCode
          : a.code.localeCompare(b.code, "tr", { numeric: true, sensitivity: "base" })
      );

    const fromCatalog = catalogs
      .filter((c) => c.catalogKey === "satis_kodlari" && c.active !== false)
      .map(extractJobType);
    if (fromCatalog.length > 0) {
      const existingCodes = new Set(fromCatalog.map((f) => f.code));
      const missingDefaults = DEFAULT_JOB_TYPES.filter(
        (j) => !existingCodes.has(j.code)
      ).map((j) => ({
        code: j.code,
        numCode: Number(j.code) || Number.MAX_SAFE_INTEGER,
        name: `Kod: ${j.code} — ${j.name}`,
        labelOnly: j.name,
      }));
      return sortByNum([...fromCatalog, ...missingDefaults]);
    }
    return sortByNum(
      DEFAULT_JOB_TYPES.map((j) => ({
        code: j.code,
        numCode: Number(j.code) || Number.MAX_SAFE_INTEGER,
        name: `Kod: ${j.code} — ${j.name}`,
        labelOnly: j.name,
      }))
    );
  }, [catalogs]);

  // Usta / Company options (prioritize Ustalar first)
  const ustaOptions = useMemo(() => {
    const activeCompanies = companies.filter((c) => c.aktif !== false);
    const ustalar = activeCompanies.filter((c) =>
      c.firmaTipi.toLowerCase().includes("usta")
    );
    const others = activeCompanies.filter(
      (c) => !c.firmaTipi.toLowerCase().includes("usta")
    );
    return [...ustalar, ...others];
  }, [companies]);

  // TAB 1: Müşteri & Ödeme
  const defaultCustomerId =
    sale?.customerId || initialCustomerId || customers[0]?.id || 0;
  const initCustomer = useMemo(
    () => customers.find((c) => c.id === defaultCustomerId) || null,
    [customers, defaultCustomerId]
  );

  const [customerId, setCustomerId] = useState<number>(defaultCustomerId);
  const [customerQuery, setCustomerQuery] = useState("");
  const [saleNo, setSaleNo] = useState(sale?.saleNo || "");
  const [saleCode, setSaleCode] = useState(
    sale?.saleCode || jobTypeOptions[0]?.code || "100"
  );
  const [satisIsAdi, setSatisIsAdi] = useState(
    sale?.satisIsAdi || jobTypeOptions[0]?.labelOnly || "Kombi + Montaj + Proje"
  );
  const [ustasi, setUstasi] = useState(sale?.ustasi || "");
  const [ustaHakedis, setUstaHakedis] = useState<number>(
    sale?.dahiliGider || 0
  );
  const [ustaHakedisStr, setUstaHakedisStr] = useState<string>(() =>
    formatAmountInput(sale?.dahiliGider || 0)
  );
  const [igdasProjectCode, setIgdasProjectCode] = useState(
    sale?.igdasProjectCode || ""
  );
  const [aboneNo, setAboneNo] = useState(
    sale?.aboneNo || initCustomer?.aboneNo || ""
  );
  const [anlasmaTarihi, setAnlasmaTarihi] = useState(
    sale?.anlasmaTarihi || sale?.saleDate || todayISO()
  );
  const [imalatBaslangic, setImalatBaslangic] = useState(
    sale?.imalatBaslangic || ""
  );
  const [imalatBitis, setImalatBitis] = useState(sale?.imalatBitis || "");
  const [notes, setNotes] = useState(sale?.notes || "");
  const [closed, setClosed] = useState(sale?.closed || false);
  const [chargeToAccount, setChargeToAccount] = useState<boolean>(true);

  // Payment & Amount states (Senet-only workflow, TR dot-safe string inputs + exact numeric values)
  const initialTotal = sale?.totalAmount || 0;
  const initialPaid = sale?.paidAmount || 0;
  const paymentMethod: PaymentMethod = "Senet";

  const [totalAmount, setTotalAmount] = useState<number>(initialTotal);
  const [totalAmountStr, setTotalAmountStr] = useState<string>(() =>
    formatAmountInput(initialTotal)
  );
  const [paidAmount, setPaidAmount] = useState<number>(initialPaid);
  const [collectingRowId, setCollectingRowId] = useState<number | null>(null);

  const [payments, setPayments] = useState<SalePaymentRow[]>(() =>
    (sale?.payments || [])
      .filter((p) => (p.belgeNo || "").toUpperCase() !== "PEŞİNAT")
      .map((p) => ({
        ...p,
        cins: p.cins || "Senet",
      }))
  );
  const [ilkVade, setIlkVade] = useState(() => todayISO());
  const [vadeTipi, setVadeTipi] = useState<"aylik" | "serbest">("aylik");
  const [taksitSayisi, setTaksitSayisi] = useState<number>(
    sale?.taksitSayisi || 2
  );

  // TAB 2: Malzeme & Stok
  const [fiiliSevkTarihi, setFiiliSevkTarihi] = useState(
    sale?.fiiliSevkTarihi || ""
  );
  const [materials, setMaterials] = useState<SaleMaterialRow[]>(
    sale?.materials || []
  );
  const [stockSearch, setStockSearch] = useState("");
  const [stockWarningBanner, setStockWarningBanner] = useState<string | null>(
    null
  );
  const [dispatchStockAlert, setDispatchStockAlert] = useState<string | null>(
    null
  );
  const [newMat, setNewMat] = useState(() => ({
    stokKodu: "",
    adi: "",
    ozellikleri: "",
    miktar: 1,
    sevkTarihi: todayISO(),
    seriNo: "",
    konumu: "Mutfak",
    tutari: 0,
  }));
  const [malMaliyeti, setMalMaliyeti] = useState<number>(
    sale?.malMaliyeti || 0
  );
  const ekGider = sale?.hariciGider || 0;

  // TAB 3: İş Adımları (SİDAŞ)
  const [steps, setSteps] = useState<SaleStepRow[]>(() =>
    buildInitialSteps(sale, saleCode, catalogs)
  );
  const [stageCode, setStageCode] = useState<number>(() => {
    if (sale) return sale.stageCode || 2;
    return ACTIVE_SALE_STAGES[0].stageKey;
  });
  const [stageName, setStageName] = useState<string>(() => {
    if (sale?.stageName) return sale.stageName;
    return getStageDef(sale?.stageCode || 2).fullLabel;
  });

  // TAB 4: Fatura & PDF
  const [faturaNo, setFaturaNo] = useState(sale?.faturaNo || "");
  const [faturaTarihi, setFaturaTarihi] = useState(
    sale?.faturaTarihi || todayISO()
  );
  const [invoiceFullName, setInvoiceFullName] = useState(
    initCustomer?.fullName || sale?.customerName || ""
  );
  const [invoiceTcKimlikNo, setInvoiceTcKimlikNo] = useState(
    initCustomer?.tcKimlikNo || ""
  );
  const [invoicePhone, setInvoicePhone] = useState(
    initCustomer?.mobile || initCustomer?.phone || sale?.phone || ""
  );
  const [invoiceAddress, setInvoiceAddress] = useState(
    initCustomer?.address ||
      initCustomer?.neighborhood ||
      sale?.satisAdresi ||
      sale?.neighborhood ||
      ""
  );

  // Close on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || null,
    [customers, customerId]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    const list = !q
      ? customers.slice(0, 120)
      : customers
          .filter(
            (c) =>
              c.fullName.toLowerCase().includes(q) ||
              (c.mobile || "").toLowerCase().includes(q) ||
              (c.phone || "").toLowerCase().includes(q) ||
              (c.aboneNo || "").toLowerCase().includes(q) ||
              (c.tcKimlikNo || "").toLowerCase().includes(q) ||
              (c.neighborhood || "").toLowerCase().includes(q)
          )
          .slice(0, 120);
    if (selectedCustomer && !list.some((c) => c.id === selectedCustomer.id)) {
      return [selectedCustomer, ...list];
    }
    return list;
  }, [customers, customerQuery, selectedCustomer]);

  const selectedStockItem = useMemo(
    () =>
      newMat.stokKodu
        ? stocks.find((s) => s.code === newMat.stokKodu) || null
        : null,
    [stocks, newMat.stokKodu]
  );

  const filteredStocks = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    const list = !q
      ? stocks.slice(0, 120)
      : stocks
          .filter(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              s.code.toLowerCase().includes(q) ||
              (s.group1 || "").toLowerCase().includes(q)
          )
          .slice(0, 120);
    if (selectedStockItem && !list.some((s) => s.code === selectedStockItem.code)) {
      return [selectedStockItem, ...list];
    }
    return list;
  }, [stocks, stockSearch, selectedStockItem]);

  // Past collections & vouchers for this sale
  const saleVouchers = useMemo(() => {
    const targetNo = activeSale?.saleNo || saleNo;
    if (!targetNo) return [];
    return accountVouchers.filter(
      (v) => v.satisNo && v.satisNo.toLowerCase() === targetNo.toLowerCase()
    );
  }, [accountVouchers, activeSale?.saleNo, saleNo]);

  const customerSaleVouchers = useMemo(() => {
    const allowedTypes = new Set([
      "borçlandırma fişi",
      "tahsilat fişi",
      "alacaklandırma fişi",
      "çek girişi",
      "senet girişi",
    ]);
    return saleVouchers.filter((v) => {
      const tur = (v.fisTuru || "").toLocaleLowerCase("tr-TR").trim();
      if (
        tur.includes("usta") ||
        tur.includes("hakediş") ||
        tur.includes("hakedis") ||
        tur.includes("ödeme") ||
        tur.includes("odeme") ||
        tur.includes("gider")
      ) {
        return false;
      }
      return allowedTypes.has(tur);
    });
  }, [saleVouchers]);

  const ustaHakedisVouchers = useMemo(
    () =>
      saleVouchers.filter((v) => {
        const tur = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
        return (
          tur.includes("usta") ||
          tur.includes("hakediş") ||
          tur.includes("hakedis")
        );
      }),
    [saleVouchers]
  );

  // Calculations (entered material prices are KDV-included)
  const matGrand = useMemo(
    () => Math.round(materials.reduce((sum, m) => sum + m.miktar * m.tutari, 0)),
    [materials]
  );
  const matSubtotal = Math.round(matGrand / 1.2);
  const matKdv = matGrand - matSubtotal;
  const effectiveTotalAmount = totalAmount > 0 ? totalAmount : matGrand;
  const remainingAmount = Math.max(0, effectiveTotalAmount - paidAmount);
  const hasDebitVoucher = useMemo(
    () =>
      customerSaleVouchers.some((v) =>
        (v.fisTuru || "").toLocaleLowerCase("tr-TR").includes("borç")
      ),
    [customerSaleVouchers]
  );
  const completedStepsCount = steps.filter((s) => s.tamamlandi).length;
  const allStepsCompleted =
    steps.length > 0 && completedStepsCount === steps.length;
  const payPlanTotal = useMemo(
    () => payments.reduce((sum, p) => sum + p.tutar, 0),
    [payments]
  );

  const installmentAllocations = useMemo(() => {
    const explicitPaidSum = payments.reduce(
      (sum, p) => (p.odendi ? sum + Math.max(0, Math.round(p.tutar || 0)) : sum),
      0
    );
    let remainingPool = Math.max(0, Math.round(paidAmount) - explicitPaidSum);
    const result: Array<{
      paidPortion: number;
      remainingPortion: number;
      isFullyPaid: boolean;
      isPartiallyPaid: boolean;
    }> = [];

    for (const p of payments) {
      const rowAmount = Math.max(0, Math.round(p.tutar || 0));
      if (p.odendi) {
        result.push({
          paidPortion: rowAmount,
          remainingPortion: 0,
          isFullyPaid: true,
          isPartiallyPaid: false,
        });
        continue;
      }
      const paidPortion = Math.min(rowAmount, remainingPool);
      remainingPool = Math.max(0, remainingPool - paidPortion);
      const remainingPortion = Math.max(0, rowAmount - paidPortion);
      const isFullyPaid = rowAmount > 0 && remainingPortion === 0;
      const isPartiallyPaid = paidPortion > 0 && remainingPortion > 0;
      result.push({
        paidPortion,
        remainingPortion,
        isFullyPaid,
        isPartiallyPaid,
      });
    }

    return result;
  }, [payments, paidAmount]);

  const stripVoucherTags = (text?: string) =>
    (text || "")
      .replace(/\s*\[(?:CİRO|CIRO)\s*:[^\]]*\]/gi, "")
      .replace(/\s*\[(?:TAHSİL EDİLDİ|TAHSIL EDILDI)\]/gi, "")
      .trim();

  // Invoice line calculations (workmanship / no-material jobs have no KDV breakdown)
  const invoiceSummary = useMemo(() => {
    if (materials.length > 0) {
      const isWorkmanshipOnly = materials.every((m) =>
        (m.adi || "").toLocaleLowerCase("tr-TR").includes("işçilik")
      );
      if (isWorkmanshipOnly) {
        return {
          rows: materials.map((m) => ({
            code: m.stokKodu || "-",
            name: m.adi,
            qty: m.miktar,
            unitPrice: m.tutari,
            lineTotal: m.miktar * m.tutari,
          })),
          subtotal: matGrand,
          kdv: 0,
          grandTotal: matGrand,
        };
      }
      return {
        rows: materials.map((m) => {
          const lineGrand = m.miktar * m.tutari;
          const lineSub = lineGrand / 1.2;
          return {
            code: m.stokKodu || "-",
            name: m.adi,
            qty: m.miktar,
            unitPrice: m.tutari / 1.2,
            lineTotal: lineSub,
          };
        }),
        subtotal: matSubtotal,
        kdv: matKdv,
        grandTotal: matGrand,
      };
    }
    if (effectiveTotalAmount > 0) {
      return {
        rows: [
          {
            code: saleCode || "HZMT",
            name: satisIsAdi || "Doğalgaz Tesisat & Kombi Hizmeti",
            qty: 1,
            unitPrice: effectiveTotalAmount,
            lineTotal: effectiveTotalAmount,
          },
        ],
        subtotal: effectiveTotalAmount,
        kdv: 0,
        grandTotal: effectiveTotalAmount,
      };
    }
    return {
      rows: [],
      subtotal: 0,
      kdv: 0,
      grandTotal: 0,
    };
  }, [materials, matSubtotal, matKdv, matGrand, effectiveTotalAmount, saleCode, satisIsAdi]);

  const currentStageDef = getStageDef(stageCode);

  const handleCustomerChange = (newId: number) => {
    setCustomerId(newId);
    const found = customers.find((c) => c.id === newId);
    if (found) {
      if (found.aboneNo) setAboneNo(found.aboneNo);
      setInvoiceFullName(found.fullName || "");
      setInvoiceTcKimlikNo(found.tcKimlikNo || "");
      setInvoicePhone(found.mobile || found.phone || "");
      setInvoiceAddress(found.address || found.neighborhood || "");
    }
  };

  const handleJobTypeChange = (code: string) => {
    setSaleCode(code);
    const found = jobTypeOptions.find((j) => j.code === code);
    if (found) setSatisIsAdi(found.labelOnly);
    const nextSteps = buildStepsForCode(
      code,
      steps,
      ustasi || currentUser?.fullName || "",
      sale,
      catalogs
    );
    setSteps(nextSteps);
    const nextStage = computeNextActiveStage(nextSteps);
    setStageCode(nextStage.stageCode);
    setStageName(nextStage.stageName);
  };

  const handleTotalAmountInputChange = (formatted: string, amount: number) => {
    setTotalAmountStr(formatted);
    setTotalAmount(Math.max(0, amount));
  };

  const handleUstaHakedisInputChange = (formatted: string, amount: number) => {
    setUstaHakedisStr(formatted);
    setUstaHakedis(Math.max(0, amount));
  };

  // Toggle step completion + auto-advance to first INCOMPLETE stage (or last / Tamamlandı if all done)
  // When "Malzeme Sevk" (id=1) is activated/completed, check stock and deduct 1 (or material qty) from stock!
  const toggleStep = async (index: number) => {
    const target = steps[index];
    const nextDone = !target.tamamlandi;
    const isDispatchStep =
      target.id === 1 || target.isTanimi.toLowerCase().includes("malzeme sevk");
    const isUstaHakedisStep =
      target.id === 35 ||
      target.isTanimi.toLocaleLowerCase("tr-TR").includes("usta hakediş");
    const resolvedSaleNo = (activeSale?.saleNo || saleNo || "").trim();

    if (isDispatchStep && nextDone) {
      setDispatchStockAlert(null);
      const alreadyDispatched = stockVouchers.some(
        (sv) =>
          (sv.fisTipi || "").toLocaleLowerCase("tr-TR").includes("çıkış") &&
          ((sv.aciklama || "").includes(`${resolvedSaleNo} Malzeme Sevk`) ||
            ((sv.projeNo || "").trim() === resolvedSaleNo &&
              (sv.aciklama || "")
                .toLocaleLowerCase("tr-TR")
                .includes("malzeme sevk")))
      );
      if (alreadyDispatched) {
        showToast("Bu satış için Malzeme Sevk stok çıkışı zaten yapılmış.");
      } else if (materials.length > 0) {
        const missingItems: string[] = [];
        const bulkUpdates: Array<{ id: number; quantity: number }> = [];
        const voucherLines: Array<{
          id: number;
          stokKodu: string;
          stokAdi: string;
          seriNo: string;
          miktar: number;
          birimFiyat: number;
          iskontoOrani: number;
          kdvOrani: number;
          tutar: number;
          kdvTutari: number;
          toplamTutar: number;
        }> = [];
        let lineIdx = 1;

        for (const m of materials) {
          const reqQty = Math.max(1, Number(m.miktar) || 1);
          const stockCard = stocks.find(
            (s) =>
              (m.stokKodu && s.code === m.stokKodu) ||
              (s.name || "").trim().toLowerCase() === (m.adi || "").trim().toLowerCase()
          );
          if (!stockCard || (stockCard.quantity || 0) <= 0) {
            missingItems.push(`${m.adi || m.stokKodu} (Stokta 0)`);
          } else if ((stockCard.quantity || 0) < reqQty) {
            missingItems.push(
              `${m.adi || m.stokKodu} (Mevcut: ${stockCard.quantity}, Gerekli: ${reqQty})`
            );
          } else {
            const existingPatch = bulkUpdates.find((b) => b.id === stockCard.id);
            const currentQty = existingPatch ? existingPatch.quantity : stockCard.quantity;
            const nextQty = Math.max(0, currentQty - reqQty);
            if (existingPatch) {
              existingPatch.quantity = nextQty;
            } else {
              bulkUpdates.push({ id: stockCard.id, quantity: nextQty });
            }
            const unitPrice = m.tutari || stockCard.unitPrice || 0;
            const lineGrand = Math.round(reqQty * unitPrice * 100) / 100;
            const lineSub = Math.round((lineGrand / 1.2) * 100) / 100;
            const lineKdv = Math.round((lineGrand - lineSub) * 100) / 100;
            voucherLines.push({
              id: lineIdx++,
              stokKodu: stockCard.code,
              stokAdi: stockCard.name,
              seriNo: m.seriNo || "",
              miktar: reqQty,
              birimFiyat: unitPrice,
              iskontoOrani: 0,
              kdvOrani: stockCard.kdvOrani ?? 20,
              tutar: lineSub,
              kdvTutari: lineKdv,
              toplamTutar: lineGrand,
            });
          }
        }

        if (missingItems.length > 0) {
          const alertMsg = `Stokta bu malzeme yok! (${missingItems.join(", ")}) — Stok girişi yapmadan malzeme sevki yapılamaz.`;
          setDispatchStockAlert(alertMsg);
          showToast(alertMsg);
          return;
        }

        if (bulkUpdates.length > 0) {
          try {
            const patchRes = await fetch("/api/gaspro/stocks", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ bulkUpdates }),
            });
            if (!patchRes.ok) throw new Error("Stok düşümü yapılamadı.");

            const subTotal = voucherLines.reduce((acc, l) => acc + l.tutar, 0);
            const kdvTotal = voucherLines.reduce((acc, l) => acc + l.kdvTutari, 0);
            await fetch("/api/gaspro/stockVouchers", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                fisTipi: "Stok Çıkış Fişi",
                depo: "GENEL DEPO",
                tarih: todayISO(),
                musteriAdi: selectedCustomer?.fullName || activeSale?.customerName || "",
                projeNo: saleNo,
                aciklama: `${saleNo} Malzeme Sevk otomatik stok çıkışı`,
                lines: voucherLines,
                tutar: subTotal,
                iskonto: 0,
                kdv: kdvTotal,
                genelToplam: subTotal + kdvTotal,
                createdAt: todayISO(),
              }),
            });

            showToast("Malzeme sevk edildi ve stoktan otomatik düşüldü.");
          } catch (err) {
            showToast(err instanceof Error ? err.message : "Stok düşümünde hata oluştu.");
            return;
          }
        }
      }
    }

    if (isUstaHakedisStep && nextDone && ustaHakedis > 0 && ustasi.trim()) {
      const hasHakedisVoucher = accountVouchers.some(
        (v) =>
          (v.fisTuru === "Usta Hakediş Fişi" ||
            v.fisTuru === "Usta Hakedişi") &&
          (v.satisNo || "").trim() === resolvedSaleNo
      );
      if (!hasHakedisVoucher) {
        try {
          const ustaAccount = await syncCariAccount({
            accounts,
            name: ustasi.trim(),
            kind: "usta",
            creditDelta: ustaHakedis,
          });
          await fetch("/api/gaspro/accountVouchers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fisTuru: "Usta Hakediş Fişi",
              fisNo: `HKD-${resolvedSaleNo.replace(/[^A-Za-z0-9]/g, "").slice(-6) || accountVouchers.length + 1}`,
              fisTarihi: todayISO(),
              borcluHesapKodu: "740.01",
              borcluHesapAdi: "Hizmet Üretim Maliyeti (Usta Hakediş)",
              alacakliHesapKodu: ustaAccount.code,
              alacakliHesapAdi: ustaAccount.name,
              musteriAdi: ustasi.trim(),
              satisNo: resolvedSaleNo,
              odemeCinsi: "Hakediş",
              tutar: ustaHakedis,
              kdvTutari: 0,
              toplamTutar: ustaHakedis,
              aciklama: `${resolvedSaleNo} — ${ustasi.trim()} usta hakediş tahakkuku`,
              createdAt: new Date().toISOString(),
            }),
          });
          showToast(
            `${ustasi.trim()} için ${ustaHakedis.toLocaleString("tr-TR")} ₺ Usta Hakediş Fişi oluşturuldu.`
          );
        } catch {
          // Non-blocking usta hakedis accrual
        }
      }
    }

    const activeUserName = currentUser?.fullName || currentUser?.username || "";
    const nextSteps = steps.map((row, idx) =>
      idx === index
        ? {
            ...row,
            tamamlandi: nextDone,
            tarih: nextDone ? row.tarih || todayISO() : row.tarih,
            isiYapan: nextDone ? row.isiYapan.trim() || activeUserName : row.isiYapan,
          }
        : row
    );

    const nextStage = computeNextActiveStage(nextSteps);
    setSteps(nextSteps);
    setStageCode(nextStage.stageCode);
    setStageName(nextStage.stageName);

    // If this is an already persisted sale, sync immediately so top stage pills in satislar/page.tsx update live
    if (activeSale) {
      try {
        const res = await fetch("/api/gaspro/sales", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: activeSale.id,
            steps: nextSteps,
            stageCode: nextStage.stageCode,
            stageName: nextStage.stageName,
          }),
        });
        if (res.ok) {
          setActiveSale((prev) =>
            prev
              ? {
                  ...prev,
                  steps: nextSteps,
                  stageCode: nextStage.stageCode,
                  stageName: nextStage.stageName,
                }
              : prev
          );
          await refresh();
          if (nextStage.allCompleted) {
            showToast("Tüm SİDAŞ iş adımları tamamlandı!");
          } else if (nextDone) {
            showToast(
              `"${getStageDef(target.id).label}" tamamlandı → Sıradaki aşama: ${getStageDef(nextStage.stageCode).label}`
            );
          } else {
            showToast(
              `Aktif aşama "${getStageDef(nextStage.stageCode).label}" olarak güncellendi.`
            );
          }
        }
      } catch {
        // Keep local state updated; user can still click Kaydet
      }
    }
  };

  // Select stock for quick material add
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
      tutari: found.unitPrice || 0,
    }));
  };

  const addMaterial = () => {
    if (!newMat.adi.trim()) {
      showToast("Malzeme adı seçin veya yazın.");
      return;
    }
    const qty = Math.max(1, Number(newMat.miktar) || 1);
    const price = Math.max(0, parseAmount(newMat.tutari));
    const stockItem = stocks.find((s) => s.code === newMat.stokKodu);

    if (stockItem) {
      const unitLabel = stockItem.unit || "Adet";
      if (stockItem.quantity <= 0) {
        const msg = `Bu ürün stokta yok! (${stockItem.name} — Mevcut stok: 0 ${unitLabel})`;
        setStockWarningBanner(msg);
        showToast(msg);
      } else if (qty > stockItem.quantity) {
        const msg = `Yetersiz stok! Mevcut: ${stockItem.quantity} ${unitLabel}, İstenen: ${qty} ${unitLabel} (${stockItem.name})`;
        setStockWarningBanner(msg);
        showToast(msg);
      }
    }

    const nextRow: SaleMaterialRow = {
      ...newMat,
      id: Date.now(),
      miktar: qty,
      tutari: price,
    };
    const nextMaterials = [...materials, nextRow];
    setMaterials(nextMaterials);

    // Auto-estimate cost from stock purchase price if available
    const unitCost =
      stockItem?.sonAlisFiyati || stockItem?.ortalamaAlisFiyati || 0;
    if (unitCost > 0) {
      setMalMaliyeti((prev) => prev + Math.round(unitCost * qty));
    }

    // If totalAmount was 0, auto-update totalAmount with KDV-included material grand total
    if (totalAmount === 0 && price > 0) {
      const nextSub = nextMaterials.reduce(
        (sum, m) => sum + m.miktar * m.tutari,
        0
      );
      const nextGrand = Math.round(nextSub);
      setTotalAmount(nextGrand);
      setTotalAmountStr(formatAmountInput(nextGrand));
    }

    setNewMat({
      stokKodu: "",
      adi: "",
      ozellikleri: "",
      miktar: 1,
      sevkTarihi: todayISO(),
      seriNo: "",
      konumu: "Mutfak",
      tutari: 0,
    });
  };

  const generateInstallments = () => {
    const baseTotal = totalAmount > 0 ? totalAmount : matGrand;
    if (baseTotal <= 0) {
      showToast("Önce anlaşma toplam tutarını veya malzemeleri girin.");
      return;
    }
    const count = Math.max(1, Math.min(36, taksitSayisi || 1));
    const perInst = Math.floor(baseTotal / count);
    const startIso = ilkVade || todayISO();
    const nowId = Date.now();
    const rows: SalePaymentRow[] = [];

    for (let i = 0; i < count; i++) {
      const dueIso =
        vadeTipi === "aylik" ? addMonthsISO(startIso, i) : startIso;
      rows.push({
        id: nowId + i + 1,
        vade: dueIso,
        tutar:
          i === count - 1
            ? Math.max(0, Math.round(baseTotal - perInst * (count - 1)))
            : perInst,
        belgeNo: `SNT-${i + 1}`,
        aciklama: `${i + 1}. Taksit`,
        cins: "Senet",
        odendi: false,
      });
    }

    setTaksitSayisi(count);
    setPayments(rows);
    showToast(`${rows.length} taksitlik senet planı oluşturuldu.`);
  };

  const addManualInstallmentRow = () => {
    const nextIdx = payments.length + 1;
    const lastDate = payments[payments.length - 1]?.vade || ilkVade || todayISO();
    const nextDue =
      payments.length > 0 ? addMonthsISO(lastDate, 1) : lastDate;
    const diff = Math.max(0, Math.round(effectiveTotalAmount - payPlanTotal));
    setPayments((prev) => [
      ...prev,
      {
        id: Date.now() + nextIdx,
        vade: nextDue,
        tutar: diff,
        belgeNo: `SNT-${nextIdx}`,
        aciklama: `${nextIdx}. Taksit`,
        cins: "Senet",
        odendi: false,
      },
    ]);
    setTaksitSayisi(nextIdx);
  };

  const handleInstallmentAmountChange = (idx: number, rawAmount: number) => {
    const val = Math.max(0, Math.round(rawAmount));
    setPayments((prev) => {
      const next = prev.map((row, i) =>
        i === idx ? { ...row, tutar: val } : row
      );
      // Düzenlenen satırdan sonra henüz ödenmemiş bir son taksit varsa kalan tutarı otomatik ona yansıt (örn. 50.000 -> 20.000 / 30.000)
      if (effectiveTotalAmount > 0) {
        let lastUnpaidAfter = -1;
        for (let j = next.length - 1; j > idx; j--) {
          if (!next[j].odendi) {
            lastUnpaidAfter = j;
            break;
          }
        }
        if (lastUnpaidAfter > idx) {
          const sumOthers = next.reduce(
            (sum, r, i) => (i === lastUnpaidAfter ? sum : sum + (r.tutar || 0)),
            0
          );
          next[lastUnpaidAfter] = {
            ...next[lastUnpaidAfter],
            tutar: Math.max(0, Math.round(effectiveTotalAmount - sumOthers)),
          };
        }
      }
      return next;
    });
  };

  const balanceDifferenceToLastInstallment = () => {
    if (effectiveTotalAmount <= 0 || payments.length === 0) return;
    setPayments((prev) => {
      let targetIdx = -1;
      for (let j = prev.length - 1; j >= 0; j--) {
        if (!prev[j].odendi) {
          targetIdx = j;
          break;
        }
      }
      if (targetIdx === -1) return prev;
      const sumOthers = prev.reduce(
        (sum, r, i) => (i === targetIdx ? sum : sum + (r.tutar || 0)),
        0
      );
      return prev.map((r, i) =>
        i === targetIdx
          ? { ...r, tutar: Math.max(0, Math.round(effectiveTotalAmount - sumOthers)) }
          : r
      );
    });
  };

  // Persist Sale (POST for new, PATCH for existing) — returns saved Sale or null on error
  const persistSale = async (
    overridePaidAmount?: number
  ): Promise<Sale | null> => {
    const cust =
      customers.find((c) => c.id === customerId) ||
      (activeSale ? null : customers[0] || null);

    if (!cust && !activeSale) {
      showToast("Lütfen bir müşteri seçin veya hızlı müşteri ekleyin.");
      setTab("borclandirma_odeme");
      return null;
    }

    const wasNew = !activeSale;

    const stDef = getStageDef(stageCode);
    const resolvedStageName = allStepsCompleted
      ? "Tamamlandı"
      : stageName || stDef.fullLabel;
    const resolvedSaleNo =
      saleNo.trim() ||
      activeSale?.saleNo ||
      nextSaleNo(sales.map((s) => s.saleNo));
    const finalTotal = totalAmount > 0 ? totalAmount : matGrand;
    const finalPaid =
      overridePaidAmount !== undefined ? overridePaidAmount : paidAmount;
    const firstSerial =
      materials.find((m) => m.seriNo.trim() !== "")?.seriNo ||
      activeSale?.deviceSerialNo ||
      "";

    const payload = {
      ...(activeSale ? { id: activeSale.id } : {}),
      aktif: true,
      saleNo: resolvedSaleNo,
      customerId: cust?.id || activeSale?.customerId || 1,
      customerName:
        invoiceFullName.trim() ||
        cust?.fullName ||
        activeSale?.customerName ||
        "Müşteri",
      phone:
        invoicePhone.trim() ||
        cust?.mobile ||
        cust?.phone ||
        activeSale?.phone ||
        "",
      neighborhood: cust?.neighborhood || activeSale?.neighborhood || "",
      satisAdresi:
        invoiceAddress.trim() ||
        cust?.address ||
        cust?.neighborhood ||
        activeSale?.satisAdresi ||
        "",
      saleCode,
      satisIsAdi,
      saleDate: anlasmaTarihi || todayISO(),
      anlasmaTarihi: anlasmaTarihi || todayISO(),
      imalatBaslangic,
      imalatBitis,
      ustasi,
      aboneNo: aboneNo.trim(),
      igdasProjectCode: igdasProjectCode.trim(),
      meterType: activeSale?.meterType || "G4",
      deviceSerialNo: firstSerial,
      stageCode: stDef.stageKey,
      stageName: resolvedStageName,
      odemeSekli: "Senet",
      kabulOdemeSekli: "Vadeli" as const,
      faturaNo: faturaNo.trim(),
      faturaTarihi,
      fiiliSevkTarihi,
      steps,
      materials,
      payments: payments.map((p) => ({
        ...p,
        cins: p.cins || "Senet",
      })),
      totalAmount: finalTotal,
      paidAmount: finalPaid,
      pesinat: 0,
      taksitSayisi: payments.length > 0 ? payments.length : taksitSayisi,
      malMaliyeti,
      dahiliGider: ustaHakedis,
      hariciGider: ekGider,
      salesperson:
        activeSale?.salesperson || currentUser?.fullName || "Yönetici",
      closed,
      notes,
    };

    const res = await fetch("/api/gaspro/sales", {
      method: activeSale ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "İş kaydı kaydedilemedi.");
    }
    const json = (await res.json()) as { item?: Sale };
    const saved =
      json.item || (activeSale ? { ...activeSale, ...payload } : null);
    if (saved) {
      const prevTotal = activeSale?.totalAmount || 0;
      setActiveSale(saved);
      setSaleNo(saved.saleNo);
      setTotalAmount(saved.totalAmount);
      setTotalAmountStr(formatAmountInput(saved.totalAmount));

      const customerNameForVoucher =
        saved.customerName || cust?.fullName || "Müşteri";

      // Yeni işte "Kaydederken cariye borçlandır" açık ise Borçlandırma Fişi oluştur ve cariye borç yaz
      if (wasNew && chargeToAccount && finalTotal > 0) {
        try {
          const customerAccount = await syncCariAccount({
            accounts,
            name: customerNameForVoucher,
            kind: "customer",
            debitDelta: finalTotal,
          });
          await fetch("/api/gaspro/accountVouchers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fisTuru: "Borçlandırma Fişi",
              fisNo: `BRC-${Date.now().toString().slice(-6)}`,
              fisTarihi: anlasmaTarihi || todayISO(),
              borcluHesapKodu: customerAccount.code,
              borcluHesapAdi: customerAccount.name,
              alacakliHesapKodu: "600.01",
              alacakliHesapAdi: "Yurtiçi Satışlar",
              musteriAdi: customerNameForVoucher,
              satisNo: saved.saleNo,
              odemeCinsi: paymentMethod,
              tutar: finalTotal,
              kdvTutari: 0,
              toplamTutar: finalTotal,
              aciklama: `${saved.saleNo} — ${satisIsAdi || saleCode} müşteri borçlandırma`,
              createdAt: new Date().toISOString(),
            }),
          });
        } catch {
          // Non-blocking debit voucher creation
        }
      } else if (!wasNew) {
        // Mevcut satışta Borçlandırma Fişi varsa tutar değişiminde fiş & müşteri carisini delta kadar güncelle
        const existingDebitVoucher = accountVouchers.find(
          (v) =>
            v.fisTuru === "Borçlandırma Fişi" &&
            (v.satisNo || "").trim() === saved.saleNo.trim()
        );
        if (existingDebitVoucher) {
          const prevVoucherAmt = Number(
            existingDebitVoucher.toplamTutar ??
              existingDebitVoucher.tutar ??
              prevTotal
          );
          const delta = finalTotal - (Number.isFinite(prevVoucherAmt) ? prevVoucherAmt : prevTotal);
          if (delta !== 0) {
            try {
              await fetch("/api/gaspro/accountVouchers", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id: existingDebitVoucher.id,
                  tutar: finalTotal,
                  toplamTutar: finalTotal,
                }),
              });
              await syncCariAccount({
                accounts,
                name: customerNameForVoucher,
                kind: "customer",
                debitDelta: delta,
              });
            } catch {
              // Non-blocking delta sync
            }
          }
        }
      }
    }

    // If customer's T.C. Kimlik No was edited in Fatura tab, sync it back to customer card
    if (
      cust &&
      invoiceTcKimlikNo.trim() &&
      invoiceTcKimlikNo.trim() !== (cust.tcKimlikNo || "")
    ) {
      try {
        await fetch("/api/gaspro/customers", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: cust.id,
            tcKimlikNo: invoiceTcKimlikNo.trim(),
          }),
        });
      } catch {
        // Non-blocking customer TC sync
      }
    }

    return saved;
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const saved = await persistSale();
      if (!saved) return;
      await refresh();
      showToast(
        isNew
          ? `${saved.saleNo} yeni iş kaydı oluşturuldu.`
          : `${saved.saleNo} iş kaydı güncellendi.`
      );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "İş kaydı kaydedilirken hata oluştu."
      );
    } finally {
      setSaving(false);
    }
  };

  // Taksit / Senet satırından doğrudan tahsilat alma (ör. 1. taksiti bugünden tahsil etme)
  const handleCollectInstallment = async (idx: number) => {
    const row = payments[idx];
    const alloc = installmentAllocations[idx];
    if (!row || row.odendi || alloc?.isFullyPaid) return;
    const amount = alloc ? alloc.remainingPortion : Math.round(row.tutar || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Tahsil edilecek taksit tutarı 0'dan büyük olmalıdır.");
      return;
    }

    const resolvedTotal = Math.max(
      parseAmount(totalAmountStr),
      totalAmount,
      matGrand,
      payPlanTotal
    );

    setCollectingRowId(row.id);
    try {
      let targetSale = activeSale;
      if (!targetSale) {
        targetSale = await persistSale();
        if (!targetSale) {
          setCollectingRowId(null);
          return;
        }
      }

      const targetCustomerName =
        selectedCustomer?.fullName || targetSale.customerName || "Müşteri";
      const actualMethod = (
        row.cins ||
        targetSale.odemeSekli ||
        paymentMethod ||
        "Senet"
      ).trim();
      const collectionAcc = resolveCollectionAccount(actualMethod, accounts);

      const customerAccount = await syncCariAccount({
        accounts,
        name: targetCustomerName,
        kind: "customer",
        creditDelta: amount,
      });

      if (collectionAcc.account) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: collectionAcc.account.id,
            debit: Math.max(0, (collectionAcc.account.debit || 0) + amount),
          }),
        });
      }

      const today = todayISO();
      const vRes = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: "Tahsilat Fişi",
          fisNo: `THS-${Date.now().toString().slice(-6)}`,
          fisTarihi: today,
          belgeNo: row.belgeNo || `SNT-${idx + 1}`,
          vade: row.vade || today,
          borcluHesapKodu: collectionAcc.code,
          borcluHesapAdi: collectionAcc.name,
          alacakliHesapKodu: customerAccount.code,
          alacakliHesapAdi: customerAccount.name,
          musteriAdi: targetCustomerName,
          satisNo: targetSale.saleNo,
          odemeCinsi: actualMethod,
          tutar: amount,
          kdvTutari: 0,
          toplamTutar: amount,
          aciklama: `${targetSale.saleNo} — ${row.aciklama || `${idx + 1}. Taksit`} (${row.belgeNo || `SNT-${idx + 1}`}) ${actualMethod.toLocaleLowerCase("tr-TR")} tahsilatı`,
          createdAt: new Date().toISOString(),
        }),
      });
      if (!vRes.ok) {
        const err = await vRes.json().catch(() => ({}));
        throw new Error(err.error || "Tahsilat fişi oluşturulamadı.");
      }

      const nextPayments = payments.map((p, i) =>
        i === idx
          ? { ...p, cins: actualMethod, odendi: true, odemeTarihi: today }
          : { ...p, cins: p.cins || "Senet" }
      );
      const nextPaid = paidAmount + amount;
      const finalTotal = resolvedTotal > 0 ? resolvedTotal : targetSale.totalAmount;

      const sRes = await fetch("/api/gaspro/sales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: targetSale.id,
          totalAmount: finalTotal,
          paidAmount: nextPaid,
          payments: nextPayments,
          taksitSayisi: nextPayments.length,
          odemeSekli: actualMethod,
          kabulOdemeSekli: "Vadeli",
          pesinat: 0,
        }),
      });
      if (!sRes.ok) {
        const err = await sRes.json().catch(() => ({}));
        throw new Error(err.error || "Satış taksit tahsilatı güncellenemedi.");
      }

      setTotalAmount(finalTotal);
      setTotalAmountStr(formatAmountInput(finalTotal));
      setPaidAmount(nextPaid);
      setPayments(nextPayments);
      setActiveSale((prev) =>
        prev
          ? {
              ...prev,
              totalAmount: finalTotal,
              paidAmount: nextPaid,
              payments: nextPayments,
              odemeSekli: actualMethod,
              kabulOdemeSekli: "Vadeli",
            }
          : prev
      );
      const nextRemaining = Math.max(0, finalTotal - nextPaid);
      await refresh();
      showToast(
        `${row.aciklama || `${idx + 1}. Taksit`} (${amount.toLocaleString("tr-TR")} ₺) tahsil edildi. Kalan: ${nextRemaining.toLocaleString("tr-TR")} ₺`
      );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Taksit tahsilatı kaydedilirken hata oluştu."
      );
    } finally {
      setCollectingRowId(null);
    }
  };

  // Official A4 Invoice PDF Print / Download Window
  const handlePrintInvoicePdf = () => {
    const resolvedFaturaNo =
      faturaNo.trim() ||
      `FTR-${activeSale?.saleNo || saleNo || new Date().getFullYear()}`;
    const resolvedFaturaDate = formatDateTR(faturaTarihi || todayISO());
    const resolvedName =
      invoiceFullName.trim() ||
      selectedCustomer?.fullName ||
      activeSale?.customerName ||
      "-";
    const resolvedTc =
      invoiceTcKimlikNo.trim() || selectedCustomer?.tcKimlikNo || "-";
    const resolvedPhone =
      invoicePhone.trim() ||
      selectedCustomer?.mobile ||
      selectedCustomer?.phone ||
      activeSale?.phone ||
      "-";
    const resolvedAbone =
      aboneNo.trim() || selectedCustomer?.aboneNo || "-";
    const resolvedAddress =
      invoiceAddress.trim() ||
      selectedCustomer?.address ||
      selectedCustomer?.neighborhood ||
      activeSale?.neighborhood ||
      "-";
    const resolvedSaleNo = activeSale?.saleNo || saleNo || "Yeni İş";

    const rowsHtml =
      invoiceSummary.rows.length > 0
        ? invoiceSummary.rows
            .map(
              (r, idx) => `
            <tr>
              <td style="text-align:center;">${idx + 1}</td>
              <td style="font-family:monospace;">${escapeHtml(r.code)}</td>
              <td>${escapeHtml(r.name)}</td>
              <td style="text-align:center;">${r.qty}</td>
              <td style="text-align:right;">${Math.round(r.unitPrice).toLocaleString("tr-TR")} ₺</td>
              <td style="text-align:right;font-weight:700;">${Math.round(r.lineTotal).toLocaleString("tr-TR")} ₺</td>
            </tr>`
            )
            .join("")
        : `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:18px;">Kalem bulunmamaktadır.</td></tr>`;

    const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Fatura — ${escapeHtml(resolvedFaturaNo)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 24px;
      background: #f1f5f9;
    }
    .toolbar {
      max-width: 210mm;
      margin: 0 auto 14px;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .toolbar button {
      border: none;
      border-radius: 8px;
      padding: 10px 18px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-print { background: #1d4ed8; color: #fff; }
    .btn-close { background: #e2e8f0; color: #334155; }
    .sheet {
      max-width: 210mm;
      min-height: 270mm;
      margin: 0 auto;
      background: #fff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 28px 32px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #0f294a;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .company-name {
      font-size: 20px;
      font-weight: 800;
      color: #0f294a;
      letter-spacing: -0.02em;
    }
    .company-sub {
      font-size: 12px;
      color: #475569;
      margin-top: 4px;
      line-height: 1.5;
    }
    .invoice-badge {
      text-align: right;
    }
    .invoice-badge h1 {
      margin: 0;
      font-size: 22px;
      color: #1d4ed8;
      letter-spacing: 0.04em;
    }
    .meta-table {
      margin-top: 8px;
      font-size: 12px;
      border-collapse: collapse;
      margin-left: auto;
    }
    .meta-table td {
      padding: 2px 0 2px 12px;
    }
    .meta-label { color: #64748b; text-align: right; }
    .meta-val { font-weight: 700; color: #0f172a; text-align: right; }
    .customer-box {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 14px 16px;
      background: #f8fafc;
      margin-bottom: 20px;
    }
    .section-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #1d4ed8;
      margin-bottom: 8px;
    }
    .customer-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 20px;
      font-size: 13px;
    }
    .customer-grid .full { grid-column: 1 / -1; }
    .lbl { color: #64748b; font-weight: 600; margin-right: 6px; }
    .items-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
      margin-bottom: 20px;
    }
    .items-table th {
      background: #0f294a;
      color: #fff;
      font-weight: 600;
      padding: 9px 10px;
      text-align: left;
      border: 1px solid #0f294a;
    }
    .items-table td {
      padding: 9px 10px;
      border: 1px solid #e2e8f0;
    }
    .items-table tbody tr:nth-child(even) { background: #f8fafc; }
    .bottom-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      margin-top: 8px;
    }
    .payment-info {
      flex: 1;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 14px;
      font-size: 12.5px;
      line-height: 1.7;
    }
    .totals-box {
      width: 270px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      overflow: hidden;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 14px;
      font-size: 13px;
      border-bottom: 1px solid #e2e8f0;
    }
    .totals-row.grand {
      background: #0f294a;
      color: #fff;
      font-size: 15px;
      font-weight: 800;
      border-bottom: none;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
      margin-top: 40px;
      padding-top: 16px;
      border-top: 1px dashed #cbd5e1;
      font-size: 12px;
      color: #475569;
    }
    .sig-box {
      text-align: center;
      padding-top: 36px;
      border-top: 1px solid #94a3b8;
      margin-top: 36px;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { border: none; border-radius: 0; padding: 0; min-height: auto; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn-print" onclick="window.print()">PDF Kaydet / Yazdır</button>
    <button class="btn-close" onclick="window.close()">Kapat</button>
  </div>
  <div class="sheet">
    <div>
      <div class="header">
        <div>
          <div class="company-name">BOĞAZİÇİ DOĞALGAZ MÜHENDİSLİK</div>
          <div class="company-sub">
            Doğalgaz Tesisat • Kombi Satış &amp; Montaj • SİDAŞ Proje Hizmetleri<br />
            Sivas, Türkiye
          </div>
        </div>
        <div class="invoice-badge">
          <h1>SATIŞ FATURASI</h1>
          <table class="meta-table">
            <tr><td class="meta-label">Fatura No:</td><td class="meta-val">${escapeHtml(resolvedFaturaNo)}</td></tr>
            <tr><td class="meta-label">Fatura Tarihi:</td><td class="meta-val">${escapeHtml(resolvedFaturaDate)}</td></tr>
            <tr><td class="meta-label">İş / Satış No:</td><td class="meta-val">${escapeHtml(resolvedSaleNo)}</td></tr>
            <tr><td class="meta-label">Ödeme Şekli:</td><td class="meta-val">${escapeHtml(paymentMethod)}</td></tr>
          </table>
        </div>
      </div>

      <div class="customer-box">
        <div class="section-title">Sayın Müşteri Bilgileri</div>
        <div class="customer-grid">
          <div><span class="lbl">Ad Soyad:</span><strong>${escapeHtml(resolvedName)}</strong></div>
          <div><span class="lbl">T.C. Kimlik No:</span><strong>${escapeHtml(resolvedTc)}</strong></div>
          <div><span class="lbl">Telefon:</span>${escapeHtml(resolvedPhone)}</div>
          <div><span class="lbl">Abone No:</span>${escapeHtml(resolvedAbone)}</div>
          <div class="full"><span class="lbl">Adres:</span>${escapeHtml(resolvedAddress)}</div>
        </div>
      </div>

      <table class="items-table">
        <thead>
          <tr>
            <th style="width:42px;text-align:center;">#</th>
            <th style="width:110px;">Stok Kodu</th>
            <th>Malzeme / Hizmet Açıklaması</th>
            <th style="width:68px;text-align:center;">Miktar</th>
            <th style="width:115px;text-align:right;">Birim Fiyat</th>
            <th style="width:120px;text-align:right;">Tutar</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="bottom-grid">
        <div class="payment-info">
          <div class="section-title" style="margin-bottom:4px;">Ödeme &amp; Bakiye Özeti</div>
          <div><span class="lbl">Ödeme Şekli:</span><strong>${escapeHtml(paymentMethod)}</strong></div>
          <div><span class="lbl">Tahsil Edilen (Ödenen):</span><strong>${Math.round(paidAmount).toLocaleString("tr-TR")} ₺</strong></div>
          <div><span class="lbl">Kalan Bakiye:</span><strong>${Math.round(remainingAmount).toLocaleString("tr-TR")} ₺</strong></div>
          ${notes.trim() ? `<div style="margin-top:6px;"><span class="lbl">Not:</span>${escapeHtml(notes.trim())}</div>` : ""}
        </div>

        <div class="totals-box">
          ${
            invoiceSummary.kdv > 0
              ? `<div class="totals-row">
            <span>Ara Toplam</span>
            <strong>${Math.round(invoiceSummary.subtotal).toLocaleString("tr-TR")} ₺</strong>
          </div>
          <div class="totals-row">
            <span>KDV (%20)</span>
            <strong>${Math.round(invoiceSummary.kdv).toLocaleString("tr-TR")} ₺</strong>
          </div>`
              : ""
          }
          <div class="totals-row grand">
            <span>GENEL TOPLAM</span>
            <span>${Math.round(invoiceSummary.grandTotal).toLocaleString("tr-TR")} ₺</span>
          </div>
        </div>
      </div>
    </div>

    <div class="signatures">
      <div>
        <div><strong>Teslim Eden / Firma Yetkilisi</strong></div>
        <div class="sig-box">Kaşe &amp; İmza</div>
      </div>
      <div>
        <div><strong>Teslim Alan / Müşteri</strong> (${escapeHtml(resolvedName)})</div>
        <div class="sig-box">İmza</div>
      </div>
    </div>
  </div>
  <script>
    window.addEventListener("load", function() {
      setTimeout(function() { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=920,height=1040");
    if (!win) {
      showToast(
        "Açılır pencere engellendi. Lütfen tarayıcı izinlerinden pop-up izni verin."
      );
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Satış Listesine Dön
        </button>
        {selectedCustomer && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="font-semibold text-[#0f294a]">
              Müşteri Detay Ekranı: {selectedCustomer.fullName}
            </span>
            {(selectedCustomer.mobile || selectedCustomer.phone) && (
              <span className="font-mono">
                {selectedCustomer.mobile || selectedCustomer.phone}
              </span>
            )}
            {(selectedCustomer.neighborhood || selectedCustomer.address) && (
              <span>
                {[selectedCustomer.neighborhood, selectedCustomer.address].filter(Boolean).join(" — ")}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex w-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#0f294a] px-5 py-4 text-white sm:px-6">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="sale-detail-drawer-title"
                className="text-lg font-bold text-white"
              >
                {isNew
                  ? "Yeni İş & Satış Başlat"
                  : `${activeSale.saleNo} — ${selectedCustomer?.fullName || activeSale.customerName}`}
              </h2>
              {!isNew && (
                <>
                  <span
                    className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                      allStepsCompleted
                        ? "border-emerald-300 bg-emerald-600 text-white"
                        : currentStageDef.badgeClass
                    }`}
                  >
                    {allStepsCompleted ? "Tamamlandı" : currentStageDef.label}
                  </span>
                  <span className="inline-flex items-center rounded-md border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white">
                    {paymentMethod}
                  </span>
                  {closed && (
                    <span className="inline-flex items-center rounded-md border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white">
                      Kapandı
                    </span>
                  )}
                </>
              )}
            </div>
            {!isNew && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
                <span>
                  Tutar:{" "}
                  <strong className="text-white">
                    {effectiveTotalAmount.toLocaleString("tr-TR")} ₺
                  </strong>
                </span>
                <span>
                  Ödenen:{" "}
                  <strong className="text-emerald-300">
                    {paidAmount.toLocaleString("tr-TR")} ₺
                  </strong>
                </span>
                <span>
                  Kalan:{" "}
                  <strong
                    className={
                      remainingAmount > 0 ? "text-rose-200" : "text-emerald-300"
                    }
                  >
                    {remainingAmount.toLocaleString("tr-TR")} ₺
                  </strong>
                </span>
                <span>
                  SİDAŞ:{" "}
                  <strong className="text-white">
                    {completedStepsCount}/{steps.length}
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 5 Net Adımlı Satış Prosedürü */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 bg-slate-50 px-5 py-2.5 sm:px-6">
          {(
            [
              {
                id: "borclandirma_odeme",
                label: "1. Borçlandırma & Ödeme",
              },
              {
                id: "usta",
                label: "2. Usta Tanımlama",
              },
              {
                id: "malzeme",
                label: `3. Malzemeler & Stok (${materials.length})`,
              },
              {
                id: "adimlar",
                label: `4. İş Adımları (${completedStepsCount}/${steps.length})`,
              },
              {
                id: "fatura",
                label: "5. Fatura & PDF",
              },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center whitespace-nowrap rounded-md border px-3.5 py-2 text-sm font-semibold transition ${
                  active
                    ? "border-[#0f294a] bg-[#0f294a] text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* TAB 1: 1. BORÇLANDIRMA & ÖDEME (VARSAYILAN İLK SEKME) */}
          {tab === "borclandirma_odeme" && (
            <div className="space-y-5">
              {/* Customer Selection Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[#0f294a]">
                  Müşteri Bilgisi
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Müşteri Ara
                    </label>
                    <input
                      value={customerQuery}
                      onChange={(e) => setCustomerQuery(e.target.value)}
                      placeholder="Ad, telefon, T.C., abone no..."
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-7">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Seçili Müşteri
                    </label>
                    <select
                      aria-label="Müşteri seçimi"
                      value={customerId}
                      onChange={(e) =>
                        handleCustomerChange(Number(e.target.value))
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {filteredCustomers.length === 0 && !(!selectedCustomer && sale?.customerName && customerId === sale.customerId) && (
                        <option value={0}>Müşteri bulunamadı</option>
                      )}
                      {!selectedCustomer && sale?.customerName && customerId === sale.customerId && (
                        <option value={customerId}>{sale.customerName}</option>
                      )}
                      {filteredCustomers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName}
                          {c.mobile ? ` • ${c.mobile}` : ""}
                          {c.neighborhood ? ` (${c.neighborhood})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedCustomer && (
                  <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                    <span>
                      Telefon:{" "}
                      <strong className="text-slate-900">
                        {selectedCustomer.mobile ||
                          selectedCustomer.phone ||
                          "-"}
                      </strong>
                    </span>
                    <span>
                      T.C. No:{" "}
                      <strong className="font-mono text-slate-900">
                        {selectedCustomer.tcKimlikNo || "-"}
                      </strong>
                    </span>
                    <span>
                      Adres / Mahalle:{" "}
                      <strong className="text-slate-900">
                        {selectedCustomer.neighborhood ||
                          selectedCustomer.address ||
                          "-"}
                      </strong>
                    </span>
                    <span>
                      Abone No:{" "}
                      <strong className="text-slate-900">
                        {selectedCustomer.aboneNo || "-"}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Job Type Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[#0f294a]">
                  İş Tipi &amp; Satış Kodu
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      İş Tipi (Satış Kodu)
                    </label>
                    <select
                      aria-label="İş tipi"
                      value={saleCode}
                      onChange={(e) => handleJobTypeChange(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    >
                      {!jobTypeOptions.some((j) => j.code === saleCode) &&
                        saleCode && (
                          <option value={saleCode}>
                            {satisIsAdi &&
                            !saleCode.toLocaleLowerCase("tr-TR").includes(satisIsAdi.toLocaleLowerCase("tr-TR"))
                              ? `${saleCode} — ${satisIsAdi}`
                              : saleCode}
                          </option>
                        )}
                      {jobTypeOptions.map((j) => (
                        <option key={j.code} value={j.code}>
                          {j.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      İş / Satış No
                    </label>
                    <input
                      value={saleNo}
                      onChange={(e) => setSaleNo(e.target.value)}
                      placeholder="Otomatik verilir"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* MÜŞTERİYİ BORÇLANDIR & SENETLİ SATIŞ */}
              <div className="rounded-2xl border border-blue-200/80 border-t-4 border-t-blue-600 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0f294a]">
                    Müşteriyi Borçlandır &amp; Senetli Satış Tutarı
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">
                      Senetli / Vadeli Satış
                    </span>
                    {hasDebitVoucher && (
                      <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        Cariye borçlandırıldı
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-7">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Anlaşma Toplam Tutarı (₺)
                    </label>
                    <MoneyInput
                      value={totalAmountStr}
                      onValueChange={(formatted, amount) =>
                        handleTotalAmountInputChange(formatted, amount)
                      }
                      placeholder="Örn: 50.000"
                      className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-right text-base font-bold text-[#0f294a] focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Satış Şekli
                    </label>
                    <div className="flex h-11 items-center justify-center rounded-xl border border-[#0f294a] bg-[#0f294a] px-4 text-sm font-bold text-white shadow-xs">
                      Senetle Vadeli Satış
                    </div>
                  </div>
                </div>

                {isNew && (
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-blue-100 bg-blue-50/50 px-3.5 py-2.5 text-xs font-semibold text-[#0f294a]">
                    <input
                      type="checkbox"
                      checked={chargeToAccount}
                      onChange={(e) => setChargeToAccount(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <span>
                      Kaydederken cariye borçlandır{" "}
                      <span className="font-normal text-slate-500">
                        (Anlaşma tutarı kadar otomatik Borçlandırma Fişi kesilir)
                      </span>
                    </span>
                  </label>
                )}

                {/* 3 Large Summary Cards */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                  <div className="rounded-lg border border-slate-200 border-t-4 border-t-[#0f294a] bg-white p-4">
                    <div className="text-xs font-semibold text-[#0f294a]">
                      Anlaşma Toplam Tutarı
                    </div>
                    <div className="mt-1 text-2xl font-bold text-[#0f294a]">
                      {effectiveTotalAmount.toLocaleString("tr-TR")} ₺
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 border-t-4 border-t-emerald-600 bg-white p-4">
                    <div className="text-xs font-semibold text-emerald-700">
                      Ödenen (Tahsil Edilen)
                    </div>
                    <div className="mt-1 text-2xl font-bold text-emerald-800">
                      {paidAmount.toLocaleString("tr-TR")} ₺
                    </div>
                  </div>
                  <div
                    className={`rounded-lg border border-t-4 bg-white p-4 ${
                      remainingAmount > 0
                        ? "border-slate-200 border-t-rose-600"
                        : effectiveTotalAmount > 0
                          ? "border-slate-200 border-t-emerald-600"
                          : "border-slate-200 border-t-slate-400"
                    }`}
                  >
                    <div
                      className={`text-xs font-semibold ${
                        remainingAmount > 0
                          ? "text-rose-700"
                          : effectiveTotalAmount > 0
                            ? "text-emerald-700"
                            : "text-slate-600"
                      }`}
                    >
                      Kalan Bakiye
                    </div>
                    <div
                      className={`mt-1 text-2xl font-bold ${
                        remainingAmount > 0
                          ? "text-rose-700"
                          : effectiveTotalAmount > 0
                            ? "text-emerald-800"
                            : "text-slate-500"
                      }`}
                    >
                      {remainingAmount.toLocaleString("tr-TR")} ₺
                    </div>
                  </div>
                </div>
              </div>

              {/* Installment Plan (Senet / Taksit Planı — Peşinatsız, Esnek Tutarlı ve Doğrudan Tahsilatlı) */}
              <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0f294a]">
                    Taksit &amp; Senet Planı
                  </h3>
                  <button
                    type="button"
                    onClick={addManualInstallmentRow}
                    className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    + Manuel Satır Ekle
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-4">
                    <div className="mb-1 flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-600">
                        İlk Vade Tarihi
                      </label>
                      <button
                        type="button"
                        onClick={() => setIlkVade(todayISO())}
                        className="text-[11px] font-semibold text-blue-600 hover:underline"
                      >
                        Bugün Yap
                      </button>
                    </div>
                    <input
                      type="date"
                      value={ilkVade}
                      onChange={(e) => setIlkVade(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Vade Şekli
                    </label>
                    <select
                      aria-label="Vade planlama şekli"
                      value={vadeTipi}
                      onChange={(e) =>
                        setVadeTipi(
                          e.target.value === "serbest" ? "serbest" : "aylik"
                        )
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium"
                    >
                      <option value="aylik">Aylık Taksit</option>
                      <option value="serbest">Serbest Tarihli</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Taksit Sayısı
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={36}
                      value={taksitSayisi}
                      onChange={(e) =>
                        setTaksitSayisi(Math.max(1, Number(e.target.value) || 1))
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-[#0f294a]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      onClick={generateInstallments}
                      className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#0f294a] px-3.5 text-sm font-semibold text-white transition hover:bg-[#1a3a63]"
                    >
                      Plan Oluştur
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Vade Tarihi</th>
                        <th className="px-3 py-2.5">Ödeme Cinsi</th>
                        <th className="px-3 py-2.5">Senet / Belge No</th>
                        <th className="px-3 py-2.5">Açıklama</th>
                        <th className="px-3 py-2.5 text-right">Tutar (₺)</th>
                        <th className="px-3 py-2.5 text-center">Tahsilat</th>
                        <th className="px-3 py-2.5 text-center">Sil</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payments.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-7 text-center text-sm text-slate-400"
                          >
                            Henüz senet / taksit planı yok. Yukarıdan taksit
                            sayısını girip <strong>Plan Oluştur</strong>{" "}
                            butonuna tıklayın.
                          </td>
                        </tr>
                      ) : (
                        payments.map((p, idx) => {
                          const alloc = installmentAllocations[idx] ?? {
                            paidPortion: p.odendi ? Math.round(p.tutar || 0) : 0,
                            remainingPortion: p.odendi ? 0 : Math.round(p.tutar || 0),
                            isFullyPaid: Boolean(p.odendi),
                            isPartiallyPaid: false,
                          };
                          const isPaid = Boolean(p.odendi) || alloc.isFullyPaid;
                          const isBusy = collectingRowId === p.id;
                          return (
                            <tr
                              key={p.id}
                              className={
                                isPaid ? "bg-emerald-50/40" : "hover:bg-slate-50/60"
                              }
                            >
                              <td className="px-3 py-2">
                                <input
                                  type="date"
                                  disabled={isPaid}
                                  aria-label={`${p.belgeNo || idx + 1} vade`}
                                  value={p.vade}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPayments((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, vade: val } : row
                                      )
                                    );
                                  }}
                                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs disabled:bg-slate-100 disabled:text-slate-500"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <select
                                  disabled={isPaid}
                                  aria-label={`${p.belgeNo || idx + 1} ödeme cinsi`}
                                  value={p.cins || "Senet"}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPayments((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, cins: val } : row
                                      )
                                    );
                                  }}
                                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                  {INSTALLMENT_PAYMENT_OPTIONS.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  disabled={isPaid}
                                  aria-label="Belge no"
                                  value={p.belgeNo}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPayments((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? { ...row, belgeNo: val }
                                          : row
                                      )
                                    );
                                  }}
                                  className="h-8 w-24 rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs disabled:bg-slate-100"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  disabled={isPaid}
                                  aria-label="Açıklama"
                                  value={p.aciklama}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPayments((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? { ...row, aciklama: val }
                                          : row
                                      )
                                    );
                                  }}
                                  className="h-8 w-full min-w-[110px] rounded-lg border border-slate-200 bg-white px-2 text-xs disabled:bg-slate-100"
                                />
                              </td>
                              <td className="px-3 py-2 text-right">
                                <MoneyInput
                                  disabled={isPaid}
                                  aria-label="Taksit tutarı"
                                  value={p.tutar}
                                  onValueChange={(_formatted, amount) =>
                                    handleInstallmentAmountChange(idx, amount)
                                  }
                                  className="h-8 w-28 rounded-lg border border-slate-200 bg-white px-2 text-right text-xs font-bold text-[#0f294a] disabled:bg-slate-100"
                                />
                              </td>
                              <td className="px-3 py-2 text-center whitespace-nowrap">
                                {isPaid ? (
                                  <span
                                    title={
                                      p.odemeTarihi
                                        ? `Tahsil tarihi: ${formatDateTR(p.odemeTarihi)}`
                                        : "Tahsil edildi"
                                    }
                                    className="inline-flex items-center rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800"
                                  >
                                    Tahsil Edildi
                                  </span>
                                ) : (
                                  <div className="inline-flex flex-col items-center gap-1">
                                    {alloc.isPartiallyPaid && (
                                      <span className="inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                        Kısmi:{" "}
                                        {alloc.paidPortion.toLocaleString(
                                          "tr-TR"
                                        )}{" "}
                                        ₺ ödendi (Kalan:{" "}
                                        {alloc.remainingPortion.toLocaleString(
                                          "tr-TR"
                                        )}{" "}
                                        ₺)
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      disabled={
                                        isBusy || alloc.remainingPortion <= 0
                                      }
                                      onClick={() =>
                                        handleCollectInstallment(idx)
                                      }
                                      className="inline-flex h-8 items-center rounded-md bg-emerald-700 px-2.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                                    >
                                      {isBusy ? "İşleniyor..." : "Tahsil Et"}
                                    </button>
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2 text-center">
                                <button
                                  type="button"
                                  disabled={isPaid}
                                  aria-label={`${p.belgeNo || "Taksit"} satırını sil`}
                                  onClick={() =>
                                    confirmDelete(
                                      "Bu taksit satırını silmek istiyor musunuz?",
                                      () =>
                                        setPayments((prev) =>
                                          prev.filter((x) => x.id !== p.id)
                                        )
                                    )
                                  }
                                  className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 disabled:opacity-30"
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

                {payments.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-sm">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {effectiveTotalAmount > 0 &&
                        Math.round(payPlanTotal) !==
                          Math.round(effectiveTotalAmount) && (
                          <>
                            <span className="font-semibold text-amber-700">
                              Anlaşma tutarı ile fark:{" "}
                              {Math.round(
                                effectiveTotalAmount - payPlanTotal
                              ).toLocaleString("tr-TR")}{" "}
                              ₺
                            </span>
                            <button
                              type="button"
                              onClick={balanceDifferenceToLastInstallment}
                              className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                            >
                              Farkı Son Taksite Yansıt
                            </button>
                          </>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-bold text-[#0f294a]">
                      <span>
                        Toplam Plan:{" "}
                        {Math.round(payPlanTotal).toLocaleString("tr-TR")} ₺
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="text-emerald-700">
                        Ödenen:{" "}
                        {Math.round(paidAmount).toLocaleString("tr-TR")} ₺
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="text-amber-700">
                        Kalan:{" "}
                        {Math.max(
                          0,
                          Math.round(payPlanTotal - paidAmount)
                        ).toLocaleString("tr-TR")}{" "}
                        ₺
                      </span>
                    </div>
                  </div>
                )}

                {/* Cari & Tahsilat Fişleri Özeti */}
                {customerSaleVouchers.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <div className="mb-2 text-xs font-semibold text-slate-500">
                      Bu İş İçin Kesilen Cari &amp; Senet Tahsilat Fişleri (
                      {customerSaleVouchers.length})
                    </div>
                    <div className="space-y-1.5">
                      {customerSaleVouchers.slice(0, 8).map((v) => {
                        const isDebit = (v.fisTuru || "")
                          .toLocaleLowerCase("tr-TR")
                          .includes("borç");
                        return (
                          <div
                            key={v.id}
                            className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-mono text-slate-500">
                                {formatDateTR(v.fisTarihi)}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  isDebit
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-emerald-100 text-emerald-800"
                                }`}
                              >
                                {v.fisTuru}
                              </span>
                              <span className="font-semibold text-slate-800">
                                Senet
                              </span>
                              <span className="text-slate-500">
                                {stripVoucherTags(v.aciklama) || v.fisNo}
                              </span>
                            </div>
                            <span
                              className={`font-bold whitespace-nowrap ${
                                isDebit ? "text-amber-700" : "text-emerald-700"
                              }`}
                            >
                              {isDebit ? "" : "+"}
                              {v.toplamTutar.toLocaleString("tr-TR")} ₺
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* TAB 2: 2. USTA TANIMLAMA (AYRI NET SEKME) */}
          {tab === "usta" && (
            <div className="space-y-5">
              {/* Usta & Hakediş Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[#0f294a]">
                  Usta / Tesisat Ekibi Tanımlama
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      İşi Yapacak Usta / Ekip
                    </label>
                    <select
                      aria-label="Usta seçimi"
                      value={ustasi}
                      onChange={(e) => setUstasi(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">Usta seçilmedi</option>
                      {ustasi &&
                        !ustaOptions.some((u) => u.unvan === ustasi) && (
                          <option value={ustasi}>{ustasi}</option>
                        )}
                      {ustaOptions.map((u) => (
                        <option key={u.id} value={u.unvan}>
                          {u.unvan}
                          {u.firmaTipi ? ` (${u.firmaTipi})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Usta Hakediş Tutarı (₺)
                    </label>
                    <MoneyInput
                      value={ustaHakedisStr}
                      onValueChange={(formatted, amount) =>
                        handleUstaHakedisInputChange(formatted, amount)
                      }
                      placeholder="Örn: 5.000"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm font-bold text-[#0f294a] focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-1">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Anlaşma Tarihi
                    </label>
                    <input
                      type="date"
                      value={anlasmaTarihi}
                      onChange={(e) => setAnlasmaTarihi(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      İmalat Başlangıç Tarihi
                    </label>
                    <input
                      type="date"
                      value={imalatBaslangic}
                      onChange={(e) => setImalatBaslangic(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      İmalat Bitiş Tarihi
                    </label>
                    <input
                      type="date"
                      value={imalatBitis}
                      onChange={(e) => setImalatBitis(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      SİDAŞ Proje No
                    </label>
                    <input
                      value={igdasProjectCode}
                      onChange={(e) => setIgdasProjectCode(e.target.value)}
                      placeholder="Örn: SDS-2026-1042"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Abone No
                    </label>
                    <input
                      value={aboneNo}
                      onChange={(e) => setAboneNo(e.target.value)}
                      placeholder="SİDAŞ / Doğalgaz Abone No"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Usta Hakediş Fişleri (Ustaya Ödenecek Borç/Gider) */}
              {ustaHakedisVouchers.length > 0 && (
                <div className="rounded-2xl border border-rose-200/80 bg-white p-5 shadow-xs space-y-2.5">
                  <div className="text-xs font-bold text-rose-800">
                    Usta Hakediş Fişleri ({ustaHakedisVouchers.length})
                  </div>
                  <div className="space-y-1.5">
                    {ustaHakedisVouchers.map((v) => (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50/60 px-3.5 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-slate-500">
                            {formatDateTR(v.fisTarihi)}
                          </span>
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                            {v.fisTuru}
                          </span>
                          <span className="text-slate-600">
                            {stripVoucherTags(v.aciklama) || v.fisNo}
                          </span>
                        </div>
                        <span className="font-bold whitespace-nowrap text-rose-700">
                          Ustaya Ödenecek Hakediş: -
                          {v.toplamTutar.toLocaleString("tr-TR")} ₺
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Notes & Closed Status */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
                <label className="block text-xs font-semibold text-slate-600">
                  İş &amp; Usta Notları
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="İşle ilgili önemli notlar, usta talimatları, randevu veya adres detayları..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm focus:border-blue-500 focus:outline-none"
                />
                {!isNew && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-800">
                        İş Durumu
                      </div>
                      <div className="text-xs text-slate-500">
                        Tüm adımlar ve tahsilatlar bittiğinde işi
                        kapatabilirsiniz.
                      </div>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={closed}
                        onChange={(e) => setClosed(e.target.checked)}
                        className="h-4 w-4 rounded accent-blue-600"
                      />
                      Kapandı
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: 3. MALZEMELER & STOK */}
          {tab === "malzeme" && (
            <div className="space-y-5">
              {/* Stock Warning Banner if triggered */}
              {stockWarningBanner && (
                <div className="flex items-start justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
                    <span>{stockWarningBanner}</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Uyarıyı kapat"
                    onClick={() => setStockWarningBanner(null)}
                    className="rounded-lg p-1 text-rose-600 hover:bg-rose-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Malzeme Ekleme + Stok Kontrolü */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0f294a]">
                    Malzeme &amp; Stok Seçimi
                  </h3>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      aria-label="Fiili sevk tarihi"
                      title="Fiili Sevk Tarihi"
                      value={fiiliSevkTarihi}
                      onChange={(e) => setFiiliSevkTarihi(e.target.value)}
                      className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      value={stockSearch}
                      onChange={(e) => setStockSearch(e.target.value)}
                      placeholder="Stok kartı filtrele..."
                      className="h-9 w-48 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Quick Add Row */}
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Stok Kartı Seç (Mevcut Stok Adediyle)
                    </label>
                    <select
                      aria-label="Stok kartı seçimi"
                      value={newMat.stokKodu}
                      onChange={(e) => selectStockForMat(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-sm focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">Stok seçin...</option>
                      {filteredStocks.map((s) => (
                        <option key={s.id} value={s.code}>
                          {s.name} ({s.code}) — Stok: {s.quantity}{" "}
                          {s.unit || "Adet"}
                          {s.quantity <= 0 ? " [STOK YOK]" : ""} —{" "}
                          {s.unitPrice.toLocaleString("tr-TR")} ₺
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Malzeme Adı
                    </label>
                    <input
                      value={newMat.adi}
                      onChange={(e) =>
                        setNewMat((p) => ({ ...p, adi: e.target.value }))
                      }
                      placeholder="Ürün / hizmet adı"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Miktar
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newMat.miktar}
                      onChange={(e) =>
                        setNewMat((p) => ({
                          ...p,
                          miktar: Number(e.target.value),
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Birim Fiyat (₺)
                    </label>
                    <MoneyInput
                      aria-label="Birim fiyat"
                      value={newMat.tutari}
                      onValueChange={(_formatted, amount) =>
                        setNewMat((p) => ({
                          ...p,
                          tutari: Math.max(0, amount),
                        }))
                      }
                      placeholder="0"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-right text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={addMaterial}
                      className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#0f294a] px-3 text-sm font-semibold text-white transition hover:bg-[#1a3a63]"
                    >
                      + Ekle
                    </button>
                  </div>
                </div>

                {/* Live Stock Availability Alert Box for Selected Stock Item */}
                {selectedStockItem && selectedStockItem.quantity <= 0 && (
                  <div className="flex items-center gap-2.5 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-800">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
                    <span>
                      Bu ürün stokta yok! ({selectedStockItem.name} — Mevcut
                      stok: 0 {selectedStockItem.unit || "Adet"})
                    </span>
                  </div>
                )}

                {selectedStockItem &&
                  selectedStockItem.quantity > 0 &&
                  newMat.miktar > selectedStockItem.quantity && (
                    <div className="flex items-center gap-2.5 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-800">
                      <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
                      <span>
                        Yetersiz stok! Mevcut: {selectedStockItem.quantity}{" "}
                        {selectedStockItem.unit || "Adet"} (İstenen:{" "}
                        {newMat.miktar})
                      </span>
                    </div>
                  )}

                {/* Materials Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5">Kod</th>
                        <th className="px-3.5 py-2.5">Malzeme</th>
                        <th className="px-3.5 py-2.5 text-center">Miktar</th>
                        <th className="px-3.5 py-2.5 text-right">
                          Birim Fiyat
                        </th>
                        <th className="px-3.5 py-2.5 text-right">Tutar</th>
                        <th className="px-3.5 py-2.5 text-center">Sil</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {materials.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-8 text-center text-sm text-slate-400"
                          >
                            Henüz malzeme eklenmedi. Yukarıdan stok seçerek tek
                            tıkla ekleyebilirsiniz.
                          </td>
                        </tr>
                      ) : (
                        materials.map((m, idx) => {
                          const st = m.stokKodu
                            ? stocks.find((x) => x.code === m.stokKodu)
                            : null;
                          const outOfStock = st ? st.quantity <= 0 : false;
                          const lowStock = st
                            ? st.quantity > 0 && m.miktar > st.quantity
                            : false;
                          return (
                            <tr key={m.id} className="hover:bg-slate-50/70">
                              <td className="px-3.5 py-2.5 font-mono text-xs text-slate-500">
                                {m.stokKodu || "-"}
                              </td>
                              <td className="px-3.5 py-2.5 font-medium text-slate-900">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span>{m.adi}</span>
                                  {outOfStock && (
                                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                                      Stok yok!
                                    </span>
                                  )}
                                  {lowStock && st && (
                                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                                      Yetersiz stok (Mevcut: {st.quantity})
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5 text-center">
                                <input
                                  type="number"
                                  min={1}
                                  aria-label={`${m.adi} miktarı`}
                                  value={m.miktar}
                                  onChange={(e) => {
                                    const val = Math.max(
                                      1,
                                      Number(e.target.value) || 1
                                    );
                                    setMaterials((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? { ...row, miktar: val }
                                          : row
                                      )
                                    );
                                  }}
                                  className="h-8 w-16 rounded-lg border border-slate-200 px-2 text-center text-sm"
                                />
                              </td>
                              <td className="px-3.5 py-2.5 text-right">
                                <MoneyInput
                                  aria-label={`${m.adi} birim fiyatı`}
                                  value={m.tutari}
                                  onValueChange={(_formatted, amount) => {
                                    const val = Math.max(0, amount);
                                    setMaterials((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? { ...row, tutari: val }
                                          : row
                                      )
                                    );
                                  }}
                                  className="h-8 w-28 rounded-lg border border-slate-200 px-2 text-right text-sm"
                                />
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                                {(m.miktar * m.tutari).toLocaleString("tr-TR")}{" "}
                                ₺
                              </td>
                              <td className="px-3.5 py-2.5 text-center">
                                <button
                                  type="button"
                                  aria-label={`${m.adi} malzemesini sil`}
                                  onClick={() =>
                                    confirmDelete(
                                      "Bu malzeme satırını silmek istiyor musunuz?",
                                      () =>
                                        setMaterials((prev) =>
                                          prev.filter((x) => x.id !== m.id)
                                        )
                                    )
                                  }
                                  className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50"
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

                {/* Malzeme Toplam + KDV Şeridi */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                  <div className="flex flex-wrap gap-5 text-slate-700">
                    <span>
                      Ara Toplam:{" "}
                      <strong>
                        {Math.round(matSubtotal).toLocaleString("tr-TR")} ₺
                      </strong>
                    </span>
                    <span>
                      KDV (%20):{" "}
                      <strong>
                        {Math.round(matKdv).toLocaleString("tr-TR")} ₺
                      </strong>
                    </span>
                    <span className="text-[#0f294a]">
                      Malzeme Toplamı:{" "}
                      <strong>{matGrand.toLocaleString("tr-TR")} ₺</strong>
                    </span>
                  </div>
                  {matGrand > 0 && matGrand !== totalAmount && (
                    <button
                      type="button"
                      onClick={() => {
                        setTotalAmount(matGrand);
                        setTotalAmountStr(formatAmountInput(matGrand));
                        showToast(
                          `Anlaşma tutarı ${matGrand.toLocaleString("tr-TR")} ₺ olarak güncellendi.`
                        );
                      }}
                      className="rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      Anlaşma Tutarına Uygula ({matGrand.toLocaleString("tr-TR")}{" "}
                      ₺)
                    </button>
                  )}
                </div>
              </div>

            </div>
          )}

          {/* TAB 3: 3. İŞ ADIMLARI (SİDAŞ) */}
          {tab === "adimlar" && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-[#0f294a]">
                  SİDAŞ &amp; İş Adımları ({steps.length})
                </h3>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <span>İlerleme:</span>
                  <span
                    className={`rounded-full px-2.5 py-1 ${
                      allStepsCompleted
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-blue-50 text-blue-700"
                    }`}
                  >
                    {completedStepsCount} / {steps.length}
                    {allStepsCompleted ? " • Tamamlandı" : ""}
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    allStepsCompleted ? "bg-emerald-500" : "bg-[#0f294a]"
                  }`}
                  style={{
                    width: `${Math.round((completedStepsCount / Math.max(1, steps.length)) * 100)}%`,
                  }}
                />
              </div>

              {dispatchStockAlert && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800"
                >
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <span className="flex-1">{dispatchStockAlert}</span>
                  <button
                    type="button"
                    onClick={() => setDispatchStockAlert(null)}
                    aria-label="Uyarıyı kapat"
                    className="rounded p-0.5 text-rose-500 hover:bg-rose-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div className="space-y-2.5">
                {steps.map((st, idx) => {
                  const stageMeta = ACTIVE_SALE_STAGES.find(
                    (s) => s.stageKey === st.id
                  );
                  const isCurrentStage =
                    !allStepsCompleted && stageCode === st.id;
                  const isUstaHakedisStep =
                    st.id === 35 ||
                    st.isTanimi.toLocaleLowerCase("tr-TR").includes("usta hakediş");
                  return (
                    <div
                      key={st.id}
                      className={`flex flex-col gap-2.5 rounded-xl border p-3.5 transition ${
                        st.tamamlandi
                          ? "border-emerald-200 bg-emerald-50/50"
                          : isCurrentStage
                            ? "border-blue-300 bg-blue-50/40 ring-1 ring-blue-200"
                            : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <button
                            type="button"
                            onClick={() => toggleStep(idx)}
                            className={`inline-flex h-9 items-center rounded-md px-3.5 text-xs font-semibold transition ${
                              st.tamamlandi
                                ? "bg-emerald-700 text-white hover:bg-emerald-800"
                                : "border border-slate-300 bg-white text-slate-700 hover:border-[#0f294a] hover:text-[#0f294a]"
                            }`}
                          >
                            {st.tamamlandi ? "Tamamlandı" : "Tamamla"}
                          </button>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">
                                {stageMeta?.fullLabel || st.isTanimi}
                              </span>
                              {isCurrentStage && (
                                <span className="rounded-full bg-[#0f294a] px-2 py-0.5 text-[11px] font-semibold text-white">
                                  Sıradaki Aktif Aşama
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              {st.sorumluBolum}
                              {st.tarih ? ` • ${formatDateTR(st.tarih)}` : ""}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="date"
                            aria-label={`${st.isTanimi} tarihi`}
                            value={st.tarih}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSteps((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, tarih: val } : row
                                )
                              );
                            }}
                            className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                          />
                          <input
                            aria-label={`${st.isTanimi} sorumlusu`}
                            value={st.isiYapan}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSteps((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, isiYapan: val } : row
                                )
                              );
                            }}
                            placeholder="İşi yapan / sorumlu"
                            className="h-9 w-36 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      {isUstaHakedisStep && ustaHakedisVouchers.length > 0 && (
                        <div className="space-y-1.5 border-t border-rose-200/70 pt-2.5">
                          {ustaHakedisVouchers.map((v) => (
                            <div
                              key={v.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50/80 px-3 py-1.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-slate-500">
                                  {formatDateTR(v.fisTarihi)}
                                </span>
                                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                                  {v.fisTuru}
                                </span>
                                <span className="text-slate-600">
                                  {stripVoucherTags(v.aciklama) || v.fisNo}
                                </span>
                              </div>
                              <span className="font-bold whitespace-nowrap text-rose-700">
                                Ustaya Ödenecek Hakediş: -
                                {v.toplamTutar.toLocaleString("tr-TR")} ₺
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: 4. FATURA & PDF */}
          {tab === "fatura" && (
            <div className="space-y-5">
              {/* Invoice Header & Customer Info Card */}
              <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#0f294a]">
                    Fatura &amp; Müşteri Bilgileri
                  </h3>
                  <button
                    type="button"
                    onClick={handlePrintInvoicePdf}
                    className="inline-flex h-10 items-center rounded-lg bg-[#0f294a] px-4 text-sm font-semibold text-white transition hover:bg-[#1a3a63]"
                  >
                    PDF Fatura İndir / Yazdır
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Fatura No
                    </label>
                    <input
                      value={faturaNo}
                      onChange={(e) => setFaturaNo(e.target.value)}
                      placeholder="Örn: GIB2026000012"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Fatura Tarihi
                    </label>
                    <input
                      type="date"
                      value={faturaTarihi}
                      onChange={(e) => setFaturaTarihi(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Ödeme Şekli
                    </label>
                    <div className="flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-[#0f294a]">
                      {paymentMethod}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Müşteri Ad Soyad
                    </label>
                    <input
                      value={invoiceFullName}
                      onChange={(e) => setInvoiceFullName(e.target.value)}
                      placeholder="Ad Soyad"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      T.C. Kimlik No
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={11}
                      value={invoiceTcKimlikNo}
                      onChange={(e) =>
                        setInvoiceTcKimlikNo(formatTcKimlik(e.target.value))
                      }
                      placeholder="11 haneli T.C."
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm tracking-wide focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Telefon
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={14}
                      value={invoicePhone}
                      onChange={(e) => setInvoicePhone(formatPhoneTR(e.target.value))}
                      placeholder="0533 123 45 56"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm tracking-wide focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Abone No
                    </label>
                    <input
                      value={aboneNo}
                      onChange={(e) => setAboneNo(e.target.value)}
                      placeholder="SİDAŞ Abone No"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Adres
                    </label>
                    <input
                      value={invoiceAddress}
                      onChange={(e) => setInvoiceAddress(e.target.value)}
                      placeholder="Fatura / tesisat adresi"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Invoice Items & Totals Preview */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[#0f294a]">
                  Fatura Kalemleri &amp; KDV Özeti
                </h3>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5">Kod</th>
                        <th className="px-3.5 py-2.5">Malzeme / Hizmet</th>
                        <th className="px-3.5 py-2.5 text-center">Miktar</th>
                        <th className="px-3.5 py-2.5 text-right">
                          Birim Fiyat
                        </th>
                        <th className="px-3.5 py-2.5 text-right">Tutar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invoiceSummary.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-7 text-center text-sm text-slate-400"
                          >
                            Fatura kalemi yok. 1. sekmeden anlaşma tutarı veya
                            3. sekmeden malzeme ekleyebilirsiniz.
                          </td>
                        </tr>
                      ) : (
                        invoiceSummary.rows.map((r, i) => (
                          <tr key={`${r.code}-${i}`}>
                            <td className="px-3.5 py-2.5 font-mono text-xs text-slate-500">
                              {r.code}
                            </td>
                            <td className="px-3.5 py-2.5 font-medium text-slate-900">
                              {r.name}
                            </td>
                            <td className="px-3.5 py-2.5 text-center">
                              {r.qty}
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              {Math.round(r.unitPrice).toLocaleString("tr-TR")}{" "}
                              ₺
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-bold text-slate-900">
                              {Math.round(r.lineTotal).toLocaleString("tr-TR")}{" "}
                              ₺
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 p-4">
                  <div className="space-y-1 text-xs text-slate-600">
                    <div>
                      Ödeme Şekli:{" "}
                      <strong className="text-slate-900">
                        {paymentMethod}
                      </strong>
                    </div>
                    <div>
                      Ödenen:{" "}
                      <strong className="text-emerald-700">
                        {paidAmount.toLocaleString("tr-TR")} ₺
                      </strong>{" "}
                      • Kalan:{" "}
                      <strong className="text-rose-700">
                        {remainingAmount.toLocaleString("tr-TR")} ₺
                      </strong>
                    </div>
                  </div>
                  <div className="space-y-1 text-right text-sm">
                    {invoiceSummary.kdv > 0 && (
                      <>
                        <div className="text-slate-600">
                          Ara Toplam:{" "}
                          <strong className="text-slate-900">
                            {Math.round(invoiceSummary.subtotal).toLocaleString(
                              "tr-TR"
                            )}{" "}
                            ₺
                          </strong>
                        </div>
                        <div className="text-slate-600">
                          KDV (%20):{" "}
                          <strong className="text-slate-900">
                            {Math.round(invoiceSummary.kdv).toLocaleString("tr-TR")}{" "}
                            ₺
                          </strong>
                        </div>
                      </>
                    )}
                    <div className="text-base font-bold text-[#0f294a]">
                      Genel Toplam:{" "}
                      {Math.round(invoiceSummary.grandTotal).toLocaleString(
                        "tr-TR"
                      )}{" "}
                      ₺
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Save Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Satış Listesine Dön
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAll}
            className="inline-flex h-10 cursor-pointer items-center rounded-lg bg-emerald-700 px-6 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {saving ? "Kaydediliyor..." : isNew ? "İşi Oluştur" : "Kaydet"}
          </button>
        </div>
      </div>
    </div>
  );
}
