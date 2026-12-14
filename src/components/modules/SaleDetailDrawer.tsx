"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Calculator,
  Check,
  CheckCircle2,
  ClipboardList,
  Package,
  Plus,
  Save,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useGasPro } from "@/components/GasProContext";
import type {
  Customer,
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
    badgeClass: "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100/80",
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
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100/80",
    pillActiveClass: "bg-indigo-600 text-white border-indigo-600 shadow-xs",
  },
  {
    stageKey: 18,
    label: "Gaz Açma",
    fullLabel: "SİDAŞ Gaz Açma",
    dept: "Proje / SİDAŞ",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100/80",
    pillActiveClass: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
  },
  {
    stageKey: 29,
    label: "Fatura Kesme",
    fullLabel: "Fatura Kesme",
    dept: "Muhasebe",
    badgeClass: "bg-violet-50 text-violet-800 border-violet-300 hover:bg-violet-100/80",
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
  { code: "80", name: "Kombi Satış" },
  { code: "200", name: "Proje Yapımı" },
  { code: "90", name: "Kombi + Montaj" },
  { code: "20", name: "Daire İçi Doğalgaz" },
  { code: "70", name: "Şofben + Montaj + Proje" },
];

const PAYMENT_METHODS = [
  "Peşin",
  "Kredi Kartı",
  "Havale / EFT",
  "Senet",
] as const;

type DrawerTab = "genel" | "adimlar" | "malzeme" | "odeme";

export function formatDateTR(val?: string | null): string {
  if (!val) return "-";
  const trimmed = val.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return trimmed;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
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

function nextCustomerCode(codes: string[]): string {
  let maxNum = 1000;
  for (const code of codes) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `MST-${maxNum + 1}`;
}

export function getStageDef(stageCode: number): ActiveStageDef {
  return (
    ACTIVE_SALE_STAGES.find((s) => s.stageKey === stageCode) ||
    ACTIVE_SALE_STAGES[0]
  );
}

function buildInitialSteps(sale: Sale | null): SaleStepRow[] {
  const existing = sale?.steps || [];
  return ACTIVE_SALE_STAGES.map((st) => {
    const match = existing.find(
      (row) =>
        row.id === st.stageKey ||
        row.isTanimi.toLowerCase().includes(st.label.toLowerCase()) ||
        row.isTanimi.toLowerCase().includes(st.fullLabel.toLowerCase())
    );
    if (match) {
      return {
        ...match,
        id: st.stageKey,
        isTanimi: st.fullLabel,
        sorumluBolum: match.sorumluBolum || st.dept,
      };
    }
    return {
      id: st.stageKey,
      isTanimi: st.fullLabel,
      sorumluBolum: st.dept,
      isiYapan: sale?.ustasi || sale?.salesperson || "",
      tarih: sale && sale.stageCode === st.stageKey ? sale.saleDate || "" : "",
      terminTarihi: "",
      tamamlandi: false,
    };
  });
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
  const accountVouchers = useMemo(
    () => data?.accountVouchers || [],
    [data?.accountVouchers]
  );

  // Track active sale record (starts null for New Job; becomes persisted Sale once created)
  const [activeSale, setActiveSale] = useState<Sale | null>(sale);
  const isNew = activeSale === null;

  const [tab, setTab] = useState<DrawerTab>("genel");
  const [saving, setSaving] = useState(false);

  // Catalog job types (`satis_kodlari`)
  const jobTypeOptions = useMemo(() => {
    const fromCatalog = catalogs
      .filter((c) => c.catalogKey === "satis_kodlari" && c.active !== false)
      .map((c) => ({
        code: c.name,
        name: c.description ? `${c.name} — ${c.description}` : c.name,
        labelOnly: c.description || c.name,
      }));
    if (fromCatalog.length > 0) return fromCatalog;
    return DEFAULT_JOB_TYPES.map((j) => ({
      code: j.code,
      name: `${j.code} — ${j.name}`,
      labelOnly: j.name,
    }));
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

  // TAB 1: Genel & Müşteri
  const defaultCustomerId =
    sale?.customerId || initialCustomerId || customers[0]?.id || 0;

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
  const [igdasProjectCode, setIgdasProjectCode] = useState(
    sale?.igdasProjectCode || ""
  );
  const [aboneNo, setAboneNo] = useState(() => {
    if (sale?.aboneNo) return sale.aboneNo;
    const initCust = customers.find((c) => c.id === defaultCustomerId);
    return initCust?.aboneNo || "";
  });
  const [anlasmaTarihi, setAnlasmaTarihi] = useState(
    sale?.anlasmaTarihi || sale?.saleDate || todayISO()
  );
  const [notes, setNotes] = useState(sale?.notes || "");
  const [closed, setClosed] = useState(sale?.closed || false);

  // Inline "+ Hızlı Müşteri Ekle" state
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [quickCustSaving, setQuickCustSaving] = useState(false);
  const [quickCust, setQuickCust] = useState({
    fullName: "",
    mobile: "",
    neighborhood: "",
    aboneNo: "",
  });

  // TAB 2: İş & SİDAŞ Adımları
  const [stageCode, setStageCode] = useState<number>(sale?.stageCode || 2);
  const [steps, setSteps] = useState<SaleStepRow[]>(() =>
    buildInitialSteps(sale)
  );

  // TAB 3: Malzeme & Fatura
  const [faturaNo, setFaturaNo] = useState(sale?.faturaNo || "");
  const [faturaTarihi, setFaturaTarihi] = useState(sale?.faturaTarihi || "");
  const [fiiliSevkTarihi, setFiiliSevkTarihi] = useState(
    sale?.fiiliSevkTarihi || ""
  );
  const [materials, setMaterials] = useState<SaleMaterialRow[]>(
    sale?.materials || []
  );
  const [stockSearch, setStockSearch] = useState("");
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
  const [totalAmount, setTotalAmount] = useState<number>(
    sale?.totalAmount || 0
  );
  const [malMaliyeti, setMalMaliyeti] = useState<number>(
    sale?.malMaliyeti || 0
  );
  const [ekGider, setEkGider] = useState<number>(
    (sale?.dahiliGider || 0) + (sale?.hariciGider || 0)
  );

  // TAB 4: Ödeme & Tahsilat
  const [paidAmount, setPaidAmount] = useState<number>(sale?.paidAmount || 0);
  const [collectAmount, setCollectAmount] = useState<string>(() => {
    const rem = Math.max(0, (sale?.totalAmount || 0) - (sale?.paidAmount || 0));
    return rem > 0 ? String(rem) : "";
  });
  const [collectMethod, setCollectMethod] =
    useState<(typeof PAYMENT_METHODS)[number]>("Peşin");
  const [collectNote, setCollectNote] = useState("");
  const [collecting, setCollecting] = useState(false);

  const [payments, setPayments] = useState<SalePaymentRow[]>(
    sale?.payments || []
  );
  const [pesinatTutar, setPesinatTutar] = useState<number>(
    sale?.pesinat || sale?.paidAmount || 0
  );
  const [ilkVade, setIlkVade] = useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [taksitSayisi, setTaksitSayisi] = useState<number>(
    sale?.taksitSayisi || 6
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
    if (!q) return customers.slice(0, 120);
    return customers
      .filter(
        (c) =>
          c.fullName.toLowerCase().includes(q) ||
          (c.mobile || "").toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q) ||
          (c.aboneNo || "").toLowerCase().includes(q) ||
          (c.neighborhood || "").toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [customers, customerQuery]);

  const filteredStocks = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    if (!q) return stocks.slice(0, 120);
    return stocks
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          (s.group1 || "").toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [stocks, stockSearch]);

  // Past collections for this sale
  const saleVouchers = useMemo(() => {
    const targetNo = activeSale?.saleNo || saleNo;
    if (!targetNo) return [];
    return accountVouchers.filter(
      (v) => v.satisNo && v.satisNo.toLowerCase() === targetNo.toLowerCase()
    );
  }, [accountVouchers, activeSale?.saleNo, saleNo]);

  // Calculations
  const matSubtotal = useMemo(
    () => materials.reduce((sum, m) => sum + m.miktar * m.tutari, 0),
    [materials]
  );
  const matKdv = matSubtotal * 0.2;
  const matGrand = Math.round(matSubtotal + matKdv);
  const remainingAmount = Math.max(0, totalAmount - paidAmount);
  const netProfit = totalAmount - malMaliyeti - ekGider;
  const completedStepsCount = steps.filter((s) => s.tamamlandi).length;
  const payPlanTotal = useMemo(
    () => payments.reduce((sum, p) => sum + p.tutar, 0),
    [payments]
  );

  const currentStageDef = getStageDef(stageCode);

  const handleCustomerChange = (newId: number) => {
    setCustomerId(newId);
    const found = customers.find((c) => c.id === newId);
    if (found && !aboneNo.trim() && found.aboneNo) {
      setAboneNo(found.aboneNo);
    }
  };

  const handleJobTypeChange = (code: string) => {
    setSaleCode(code);
    const found = jobTypeOptions.find((j) => j.code === code);
    if (found) setSatisIsAdi(found.labelOnly);
  };

  // Inline "+ Hızlı Müşteri Ekle"
  const handleQuickCustomerSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCust.fullName.trim()) {
      showToast("Müşteri adı soyadı zorunludur.");
      return;
    }
    setQuickCustSaving(true);
    try {
      const payload: Partial<Customer> = {
        code: nextCustomerCode(customers.map((c) => c.code)),
        fullName: quickCust.fullName.trim(),
        aktif: true,
        source: "Doğrudan",
        musteriTipi: "Bireysel",
        mobile: quickCust.mobile.trim(),
        phone: quickCust.mobile.trim(),
        neighborhood: quickCust.neighborhood.trim(),
        address: quickCust.neighborhood.trim(),
        street: "",
        avenue: "",
        siteName: "",
        apartment: "",
        aboneNo: quickCust.aboneNo.trim(),
        riskType: "Normal",
        notes: "",
        createdAt: todayISO(),
      };
      const res = await fetch("/api/gaspro/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Müşteri eklenemedi.");
      }
      const json = (await res.json()) as { item?: Customer };
      await refresh();
      if (json.item?.id) {
        setCustomerId(json.item.id);
        if (json.item.aboneNo) setAboneNo(json.item.aboneNo);
      }
      setQuickCust({ fullName: "", mobile: "", neighborhood: "", aboneNo: "" });
      setShowQuickCustomer(false);
      showToast(`"${payload.fullName}" eklendi ve seçildi.`);
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Hızlı müşteri eklenirken hata oluştu."
      );
    } finally {
      setQuickCustSaving(false);
    }
  };

  // Toggle step completion + auto sync stageCode/stageName
  const toggleStep = (index: number) => {
    const target = steps[index];
    const nextDone = !target.tamamlandi;
    const nextSteps = steps.map((row, idx) =>
      idx === index
        ? {
            ...row,
            tamamlandi: nextDone,
            tarih: nextDone ? row.tarih || todayISO() : row.tarih,
          }
        : row
    );
    setSteps(nextSteps);

    if (nextDone) {
      setStageCode(target.id);
    } else {
      const lastCompleted = [...nextSteps].reverse().find((s) => s.tamamlandi);
      setStageCode(lastCompleted ? lastCompleted.id : ACTIVE_SALE_STAGES[0].stageKey);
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
    const price = Math.max(0, Number(newMat.tutari) || 0);
    const nextRow: SaleMaterialRow = {
      ...newMat,
      id: Date.now(),
      miktar: qty,
      tutari: price,
    };
    const nextMaterials = [...materials, nextRow];
    setMaterials(nextMaterials);

    // Auto-estimate cost from stock purchase price if available
    const stockItem = stocks.find((s) => s.code === newMat.stokKodu);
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
      setTotalAmount(Math.round(nextSub * 1.2));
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
      showToast("Önce iş toplam tutarını veya malzemeleri girin.");
      return;
    }
    const rows: SalePaymentRow[] = [];
    const nowId = Date.now();
    if (pesinatTutar > 0) {
      rows.push({
        id: nowId,
        vade: todayISO(),
        tutar: Math.round(pesinatTutar),
        belgeNo: "PEŞİNAT",
        aciklama: "Sözleşme peşinatı",
        cins: "Peşin",
      });
    }
    const rem = Math.max(0, baseTotal - pesinatTutar);
    const count = Math.max(1, Math.min(36, taksitSayisi || 1));
    if (rem > 0) {
      const perInst = Math.round(rem / count);
      const startDt = new Date(ilkVade || Date.now());
      for (let i = 0; i < count; i++) {
        const d = new Date(startDt);
        d.setMonth(d.getMonth() + i);
        rows.push({
          id: nowId + i + 1,
          vade: d.toISOString().slice(0, 10),
          tutar:
            i === count - 1
              ? Math.max(0, rem - perInst * (count - 1))
              : perInst,
          belgeNo: `TKS-${i + 1}`,
          aciklama: `${i + 1}. Taksit`,
          cins: "Senet",
        });
      }
    }
    setPayments(rows);
    showToast(`${rows.length} satırlık taksit planı oluşturuldu.`);
  };

  // Persist Sale (POST for new, PATCH for existing) — returns saved Sale or null on error
  const persistSale = async (
    overridePaidAmount?: number
  ): Promise<Sale | null> => {
    const cust =
      customers.find((c) => c.id === customerId) ||
      (activeSale
        ? null
        : customers[0] || null);

    if (!cust && !activeSale) {
      showToast("Lütfen bir müşteri seçin veya hızlı müşteri ekleyin.");
      setTab("genel");
      return null;
    }

    const stDef = getStageDef(stageCode);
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
      customerName: cust?.fullName || activeSale?.customerName || "Müşteri",
      phone: cust?.mobile || cust?.phone || activeSale?.phone || "",
      neighborhood: cust?.neighborhood || activeSale?.neighborhood || "",
      saleCode,
      satisIsAdi,
      saleDate: anlasmaTarihi || todayISO(),
      anlasmaTarihi: anlasmaTarihi || todayISO(),
      ustasi,
      aboneNo: aboneNo.trim(),
      igdasProjectCode: igdasProjectCode.trim(),
      meterType: activeSale?.meterType || "G4",
      deviceSerialNo: firstSerial,
      stageCode: stDef.stageKey,
      stageName: stDef.fullLabel,
      faturaNo: faturaNo.trim(),
      faturaTarihi,
      fiiliSevkTarihi,
      steps,
      materials,
      payments,
      totalAmount: finalTotal,
      paidAmount: finalPaid,
      pesinat: pesinatTutar,
      taksitSayisi,
      malMaliyeti,
      dahiliGider: ekGider,
      hariciGider: 0,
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
    const saved = json.item || (activeSale ? { ...activeSale, ...payload } : null);
    if (saved) {
      setActiveSale(saved);
      setSaleNo(saved.saleNo);
      setTotalAmount(saved.totalAmount);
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

  // Instant Collection ("Anında Tahsilat Al")
  const handleQuickCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(collectAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Geçerli bir tahsilat tutarı girin.");
      return;
    }

    setCollecting(true);
    try {
      // Ensure sale exists first
      let targetSale = activeSale;
      if (!targetSale) {
        targetSale = await persistSale();
        if (!targetSale) {
          setCollecting(false);
          return;
        }
      }

      const targetCustomerName =
        selectedCustomer?.fullName || targetSale.customerName || "Müşteri";

      const isBank =
        collectMethod === "Kredi Kartı" || collectMethod === "Havale / EFT";
      const isSenet = collectMethod === "Senet";
      const borcluKod = isSenet ? "121.01" : isBank ? "102.01" : "100.01";
      const borcluAd = isSenet
        ? "Alacak Senetleri"
        : isBank
          ? "Banka Hesabı TL"
          : "Merkez Kasa TL";
      const fisTuru =
        collectMethod === "Kredi Kartı"
          ? "Kredi Kartıyla Tahsilat Fişi"
          : "Tahsilat Fişi";

      // 1. Create account voucher
      const vRes = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru,
          fisNo: `THS-${Date.now().toString().slice(-6)}`,
          fisTarihi: todayISO(),
          borcluHesapKodu: borcluKod,
          borcluHesapAdi: borcluAd,
          alacakliHesapKodu: "120.01",
          alacakliHesapAdi: "Müşteri Alacakları",
          musteriAdi: targetCustomerName,
          satisNo: targetSale.saleNo,
          odemeCinsi: collectMethod,
          tutar: amount,
          kdvTutari: 0,
          toplamTutar: amount,
          aciklama:
            collectNote.trim() ||
            `${targetSale.saleNo} — ${collectMethod} tahsilatı`,
          createdAt: new Date().toISOString(),
        }),
      });
      if (!vRes.ok) {
        const err = await vRes.json().catch(() => ({}));
        throw new Error(err.error || "Tahsilat fişi oluşturulamadı.");
      }

      // 2. Immediately increment sale paidAmount
      const nextPaid = paidAmount + amount;
      const sRes = await fetch("/api/gaspro/sales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: targetSale.id,
          paidAmount: nextPaid,
        }),
      });
      if (!sRes.ok) {
        const err = await sRes.json().catch(() => ({}));
        throw new Error(err.error || "Satış ödenen tutarı güncellenemedi.");
      }

      setPaidAmount(nextPaid);
      setActiveSale((prev) =>
        prev ? { ...prev, paidAmount: nextPaid } : prev
      );
      const nextRemaining = Math.max(0, totalAmount - nextPaid);
      setCollectAmount(nextRemaining > 0 ? String(nextRemaining) : "");
      setCollectNote("");
      await refresh();
      showToast(
        `${amount.toLocaleString("tr-TR")} ₺ tahsilat alındı (${collectMethod}).`
      );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Tahsilat kaydedilirken hata oluştu."
      );
    } finally {
      setCollecting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-detail-drawer-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-4xl flex-col bg-slate-50 shadow-2xl"
      >
        {/* Sticky Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-900/20 bg-gradient-to-r from-[#16325c] to-[#1d4ed8] px-5 py-4 text-white sm:px-6">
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
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold shadow-xs ${currentStageDef.badgeClass}`}
              >
                {currentStageDef.label}
              </span>
              {closed && (
                <span className="inline-flex items-center rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white">
                  Kapandı
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-blue-100/90">
              <span>
                Tutar:{" "}
                <strong className="text-white">
                  {totalAmount.toLocaleString("tr-TR")} ₺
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
                SİDAŞ: <strong className="text-white">{completedStepsCount}/6</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAll}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Kaydediliyor..." : isNew ? "İşi Oluştur" : "Kaydet"}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Paneli kapat"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white transition hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 4 Clean Navigation Tabs */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-blue-100 bg-gradient-to-r from-blue-50/70 via-slate-50 to-white px-5 py-2.5 sm:px-6">
          {(
            [
              { id: "genel", label: "1. Genel & Müşteri", icon: Users },
              {
                id: "adimlar",
                label: `2. İş & SİDAŞ (${completedStepsCount}/6)`,
                icon: ClipboardList,
              },
              {
                id: "malzeme",
                label: `3. Malzeme & Fatura (${materials.length})`,
                icon: Package,
              },
              {
                id: "odeme",
                label: "4. Ödeme & Tahsilat",
                icon: Banknote,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl border-b-2 px-3.5 py-2 text-sm font-semibold transition ${
                  active
                    ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                    : "border-transparent bg-white/80 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* TAB 1: GENEL & MÜŞTERİ */}
          {tab === "genel" && (
            <div className="space-y-5">
              {/* Customer Selection Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0f294a]">
                      Müşteri Bilgisi
                    </h3>
                    <p className="text-xs text-slate-500">
                      Kayıtlı müşteriyi seçin veya sayfadan ayrılmadan hızlıca
                      yeni müşteri ekleyin.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQuickCustomer((v) => !v)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                  >
                    <UserPlus className="h-4 w-4" />
                    {showQuickCustomer ? "Vazgeç" : "+ Hızlı Müşteri Ekle"}
                  </button>
                </div>

                {/* Inline Quick Customer Form */}
                {showQuickCustomer && (
                  <form
                    onSubmit={handleQuickCustomerSave}
                    className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3"
                  >
                    <div className="text-xs font-bold text-blue-900">
                      Hızlı Müşteri Kaydı
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Ad Soyad *
                        </label>
                        <input
                          required
                          value={quickCust.fullName}
                          onChange={(e) =>
                            setQuickCust((p) => ({
                              ...p,
                              fullName: e.target.value,
                            }))
                          }
                          placeholder="Örn: Ahmet Yılmaz"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Cep Telefonu
                        </label>
                        <input
                          value={quickCust.mobile}
                          onChange={(e) =>
                            setQuickCust((p) => ({
                              ...p,
                              mobile: e.target.value,
                            }))
                          }
                          placeholder="05XX XXX XX XX"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Mahalle / Adres
                        </label>
                        <input
                          value={quickCust.neighborhood}
                          onChange={(e) =>
                            setQuickCust((p) => ({
                              ...p,
                              neighborhood: e.target.value,
                            }))
                          }
                          placeholder="Mahalle, sokak, daire..."
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Abone No
                        </label>
                        <input
                          value={quickCust.aboneNo}
                          onChange={(e) =>
                            setQuickCust((p) => ({
                              ...p,
                              aboneNo: e.target.value,
                            }))
                          }
                          placeholder="SİDAŞ abone no"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowQuickCustomer(false)}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        İptal
                      </button>
                      <button
                        type="submit"
                        disabled={quickCustSaving}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        <Check className="h-4 w-4" />
                        {quickCustSaving
                          ? "Kaydediliyor..."
                          : "Kaydet ve Seç"}
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Müşteri Ara
                    </label>
                    <input
                      value={customerQuery}
                      onChange={(e) => setCustomerQuery(e.target.value)}
                      placeholder="Ad, telefon, abone no..."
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
                      {filteredCustomers.length === 0 && (
                        <option value={0}>Müşteri bulunamadı</option>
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
                      Adres / Mahalle:{" "}
                      <strong className="text-slate-900">
                        {selectedCustomer.neighborhood ||
                          selectedCustomer.address ||
                          "-"}
                      </strong>
                    </span>
                    <span>
                      Müşteri Abone No:{" "}
                      <strong className="text-slate-900">
                        {selectedCustomer.aboneNo || "-"}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Job Details Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[#0f294a]">
                  İş & Proje Bilgileri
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
                            {saleCode}
                            {satisIsAdi ? ` — ${satisIsAdi}` : ""}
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
                      Usta / Tesisat Ekibi
                    </label>
                    <select
                      aria-label="Usta seçimi"
                      value={ustasi}
                      onChange={(e) => setUstasi(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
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
                      SİDAŞ Proje No
                    </label>
                    <input
                      value={igdasProjectCode}
                      onChange={(e) => setIgdasProjectCode(e.target.value)}
                      placeholder="Örn: SDS-2026-1042"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Abone No
                    </label>
                    <input
                      value={aboneNo}
                      onChange={(e) => setAboneNo(e.target.value)}
                      placeholder="Abone numarası"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>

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
                      İş / Satış No
                    </label>
                    <input
                      value={saleNo}
                      onChange={(e) => setSaleNo(e.target.value)}
                      placeholder="Boş bırakılırsa otomatik verilir"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Notlar
                    </label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="İşle ilgili önemli notlar, randevu veya adres detayları..."
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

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

          {/* TAB 2: İŞ & SİDAŞ ADIMLARI */}
          {tab === "adimlar" && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0f294a]">
                    6 Aktif SİDAŞ & İş Adımı
                  </h3>
                  <p className="text-xs text-slate-500">
                    Adımları tek tıkla tamamlandı işaretleyin; işin aktif
                    aşaması otomatik güncellenir.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <span>İlerleme:</span>
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700">
                    {completedStepsCount} / {steps.length}
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-300"
                  style={{
                    width: `${Math.round((completedStepsCount / Math.max(1, steps.length)) * 100)}%`,
                  }}
                />
              </div>

              <div className="space-y-2.5">
                {steps.map((st, idx) => {
                  const stageMeta = ACTIVE_SALE_STAGES[idx];
                  const isCurrentStage = stageCode === st.id;
                  return (
                    <div
                      key={st.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                        st.tamamlandi
                          ? "border-emerald-200 bg-emerald-50/50"
                          : isCurrentStage
                            ? "border-blue-200 bg-blue-50/30"
                            : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <button
                          type="button"
                          onClick={() => toggleStep(idx)}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                            st.tamamlandi
                              ? "bg-emerald-600 text-white hover:bg-emerald-700"
                              : "border border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700"
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {st.tamamlandi ? "Tamamlandı" : "Tamamla"}
                        </button>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {stageMeta?.label || st.isTanimi}
                            </span>
                            {isCurrentStage && (
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                                Aktif Aşama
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
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: MALZEME & FATURA */}
          {tab === "malzeme" && (
            <div className="space-y-5">
              {/* Fatura Bilgileri */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-[#0f294a]">
                  Fatura & Sevk Bilgileri
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Fatura No
                    </label>
                    <input
                      value={faturaNo}
                      onChange={(e) => setFaturaNo(e.target.value)}
                      placeholder="Örn: GIB2026000012"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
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
                      Fiili Sevk Tarihi
                    </label>
                    <input
                      type="date"
                      value={fiiliSevkTarihi}
                      onChange={(e) => setFiiliSevkTarihi(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Malzeme Ekleme + Liste */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0f294a]">
                    Malzemeler
                  </h3>
                  <input
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder="Stok kartı filtrele..."
                    className="h-9 w-52 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Quick Add Row */}
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Stok Kartı Seç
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
                          {s.name} ({s.code}) —{" "}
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
                    <input
                      type="number"
                      min={0}
                      value={newMat.tutari}
                      onChange={(e) =>
                        setNewMat((p) => ({
                          ...p,
                          tutari: Number(e.target.value),
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-right text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={addMaterial}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                    >
                      <Plus className="h-4 w-4" /> Ekle
                    </button>
                  </div>
                </div>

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
                        materials.map((m, idx) => (
                          <tr key={m.id} className="hover:bg-slate-50/70">
                            <td className="px-3.5 py-2.5 font-mono text-xs text-slate-500">
                              {m.stokKodu || "-"}
                            </td>
                            <td className="px-3.5 py-2.5 font-medium text-slate-900">
                              {m.adi}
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
                                      i === idx ? { ...row, miktar: val } : row
                                    )
                                  );
                                }}
                                className="h-8 w-16 rounded-lg border border-slate-200 px-2 text-center text-sm"
                              />
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              <input
                                type="number"
                                min={0}
                                aria-label={`${m.adi} birim fiyatı`}
                                value={m.tutari}
                                onChange={(e) => {
                                  const val = Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  );
                                  setMaterials((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, tutari: val } : row
                                    )
                                  );
                                }}
                                className="h-8 w-28 rounded-lg border border-slate-200 px-2 text-right text-sm"
                              />
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                              {(m.miktar * m.tutari).toLocaleString("tr-TR")} ₺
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
                        ))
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
                      onClick={() => setTotalAmount(matGrand)}
                      className="rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      İş Tutarına Uygula ({matGrand.toLocaleString("tr-TR")} ₺)
                    </button>
                  )}
                </div>
              </div>

              {/* Maliyet & Net Kâr Özeti */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[#0f294a]">
                  Tutar, Maliyet & Net Kâr Özeti
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      İş Toplam Tutarı (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(Number(e.target.value))}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Mal Maliyeti (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={malMaliyeti}
                      onChange={(e) => setMalMaliyeti(Number(e.target.value))}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Usta / Ek Giderler (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={ekGider}
                      onChange={(e) => setEkGider(Number(e.target.value))}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div
                    className={`flex flex-col justify-center rounded-xl border px-4 py-2 ${
                      netProfit >= 0
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : "border-rose-200 bg-rose-50 text-rose-900"
                    }`}
                  >
                    <span className="text-xs font-semibold opacity-80">
                      Tahmini Net Kâr
                    </span>
                    <span className="text-lg font-bold">
                      {netProfit.toLocaleString("tr-TR")} ₺
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ÖDEME & TAHSİLAT */}
          {tab === "odeme" && (
            <div className="space-y-5">
              {/* 3 Large Summary Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-blue-200/80 border-t-4 border-t-blue-600 bg-gradient-to-b from-blue-50/70 to-white p-4 shadow-xs">
                  <div className="text-xs font-semibold text-blue-700">
                    Toplam Tutar
                  </div>
                  <div className="mt-1 text-2xl font-bold text-[#0f294a]">
                    {totalAmount.toLocaleString("tr-TR")} ₺
                  </div>
                </div>
                <div className="rounded-2xl border border-emerald-200 border-t-4 border-t-emerald-500 bg-gradient-to-b from-emerald-50/80 to-white p-4 shadow-xs">
                  <div className="text-xs font-semibold text-emerald-700">
                    Ödenen (Tahsil Edilen)
                  </div>
                  <div className="mt-1 text-2xl font-bold text-emerald-800">
                    {paidAmount.toLocaleString("tr-TR")} ₺
                  </div>
                </div>
                <div
                  className={`rounded-2xl border border-t-4 p-4 shadow-xs ${
                    remainingAmount > 0
                      ? "border-rose-200 border-t-rose-500 bg-gradient-to-b from-rose-50/80 to-white"
                      : "border-emerald-200 border-t-emerald-500 bg-gradient-to-b from-emerald-50/80 to-white"
                  }`}
                >
                  <div
                    className={`text-xs font-semibold ${
                      remainingAmount > 0 ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    Kalan Bakiye
                  </div>
                  <div
                    className={`mt-1 text-2xl font-bold ${
                      remainingAmount > 0 ? "text-rose-700" : "text-emerald-800"
                    }`}
                  >
                    {remainingAmount.toLocaleString("tr-TR")} ₺
                  </div>
                </div>
              </div>

              {/* Instant Collection Form */}
              <form
                onSubmit={handleQuickCollect}
                className="rounded-2xl border border-emerald-200 border-t-4 border-t-emerald-500 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0f294a]">
                      Anında Tahsilat Al
                    </h3>
                    <p className="text-xs text-slate-500">
                      Tahsilat fişi otomatik kesilir ve bu işin ödenen tutarı
                      anında güncellenir.
                    </p>
                  </div>
                  {remainingAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => setCollectAmount(String(remainingAmount))}
                      className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      Kalanın Tamamını Yaz (
                      {remainingAmount.toLocaleString("tr-TR")} ₺)
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Tahsilat Tutarı (₺)
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={collectAmount}
                      onChange={(e) => setCollectAmount(e.target.value)}
                      placeholder="0"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm font-bold focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Ödeme Cinsi
                    </label>
                    <select
                      aria-label="Tahsilat ödeme cinsi"
                      value={collectMethod}
                      onChange={(e) =>
                        setCollectMethod(
                          e.target.value as (typeof PAYMENT_METHODS)[number]
                        )
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Açıklama
                    </label>
                    <input
                      value={collectNote}
                      onChange={(e) => setCollectNote(e.target.value)}
                      placeholder="Örn: Peşinat / 1. taksit"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={collecting}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Banknote className="h-4 w-4" />
                      {collecting ? "İşleniyor..." : "Tahsilat Al"}
                    </button>
                  </div>
                </div>

                {/* Recent Collections for this Sale */}
                {saleVouchers.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <div className="mb-2 text-xs font-semibold text-slate-500">
                      Bu İş İçin Alınan Tahsilatlar ({saleVouchers.length})
                    </div>
                    <div className="space-y-1.5">
                      {saleVouchers.slice(0, 6).map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs"
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-slate-500">
                              {formatDateTR(v.fisTarihi)}
                            </span>
                            <span className="font-semibold text-slate-800">
                              {v.odemeCinsi || v.fisTuru}
                            </span>
                            <span className="text-slate-500">
                              {v.aciklama || v.fisNo}
                            </span>
                          </div>
                          <span className="font-bold text-emerald-700">
                            +{v.toplamTutar.toLocaleString("tr-TR")} ₺
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </form>

              {/* Installment Plan */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[#0f294a]">
                  Taksit Planı & Otomatik Taksitlendirme
                </h3>

                <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-4 items-end">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Peşinat (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={pesinatTutar}
                      onChange={(e) => setPesinatTutar(Number(e.target.value))}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      İlk Vade Tarihi
                    </label>
                    <input
                      type="date"
                      value={ilkVade}
                      onChange={(e) => setIlkVade(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Taksit Sayısı
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={36}
                      value={taksitSayisi}
                      onChange={(e) => setTaksitSayisi(Number(e.target.value))}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={generateInstallments}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0f294a] px-3.5 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    <Calculator className="h-4 w-4" /> Plan Oluştur
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Vade</th>
                        <th className="px-3 py-2.5">Ödeme Cinsi</th>
                        <th className="px-3 py-2.5">Belge No</th>
                        <th className="px-3 py-2.5">Açıklama</th>
                        <th className="px-3 py-2.5 text-right">Tutar (₺)</th>
                        <th className="px-3 py-2.5 text-center">Sil</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payments.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-7 text-center text-sm text-slate-400"
                          >
                            Henüz taksit planı yok. Yukarıdan otomatik
                            taksitlendirme yapabilirsiniz.
                          </td>
                        </tr>
                      ) : (
                        payments.map((p, idx) => (
                          <tr key={p.id}>
                            <td className="px-3 py-2">
                              <input
                                type="date"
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
                                className="h-8 rounded-lg border border-slate-200 px-2 text-xs"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <select
                                aria-label={`${p.belgeNo || idx + 1} cins`}
                                value={p.cins}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setPayments((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, cins: val } : row
                                    )
                                  );
                                }}
                                className="h-8 rounded-lg border border-slate-200 px-2 text-xs"
                              >
                                <option value="Peşin">Peşin</option>
                                <option value="Senet">Senet</option>
                                <option value="Kredi Kartı">Kredi Kartı</option>
                                <option value="Havale / EFT">
                                  Havale / EFT
                                </option>
                                <option value="Çek">Çek</option>
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <input
                                aria-label="Belge no"
                                value={p.belgeNo}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setPayments((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, belgeNo: val } : row
                                    )
                                  );
                                }}
                                className="h-8 w-24 rounded-lg border border-slate-200 px-2 text-xs"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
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
                                className="h-8 w-full rounded-lg border border-slate-200 px-2 text-xs"
                              />
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                aria-label="Taksit tutarı"
                                value={p.tutar}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setPayments((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, tutar: val } : row
                                    )
                                  );
                                }}
                                className="h-8 w-24 rounded-lg border border-slate-200 px-2 text-right text-xs font-bold"
                              />
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                type="button"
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
                                className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {payments.length > 0 && (
                  <div className="flex justify-end rounded-xl bg-slate-50 px-4 py-2.5 text-sm font-bold text-[#0f294a]">
                    Toplam Taksit Planı:{" "}
                    {Math.round(payPlanTotal).toLocaleString("tr-TR")} ₺
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
