"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import { MoneyInput } from "@/components/MoneyInput";
import { computeNextActiveStage } from "@/components/modules/SaleDetailDrawer";
import { getStepsForSaleCode } from "@/lib/gaspro-menus";
import {
  formatMoneyTR,
  formatPhoneTR,
  formatTcKimlik,
  parseMoneyTR,
} from "@/lib/input-format";
import type { AccountItem, Customer, CustomerAddress, Sale, SalePaymentRow, SaleStepRow } from "@/types/gaspro";

const ADDRESS_TYPES = ["Ev", "İş", "Tesisat"] as const;

interface AddressFormState {
  adresTipi: string;
  aboneNo: string;
  mahalle: string;
  caddeSokak: string;
  apartman: string;
  kapiDaireNo: string;
  ilce: string;
  il: string;
  telefon: string;
}

const EMPTY_ADDRESS_FORM: AddressFormState = {
  adresTipi: "Tesisat",
  aboneNo: "",
  mahalle: "",
  caddeSokak: "",
  apartman: "",
  kapiDaireNo: "",
  ilce: "Merkez",
  il: "Sivas",
  telefon: "",
};

function nextCustomerAccountCode(accounts: AccountItem[]): string {
  let maxNum = 0;
  for (const acc of accounts) {
    const match = /^120\.(\d+)$/.exec((acc.code || "").trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `120.${String(maxNum + 1).padStart(3, "0")}`;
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

interface CustomerFormState {
  code: string;
  fullName: string;
  mobile: string;
  isTel: string;
  aboneNo: string;
  neighborhood: string;
  address: string;
  tcKimlikNo: string;
  firmaUnvan: string;
  vergiDairesi: string;
  vergiNo: string;
  notes: string;
}

const PAGE_SIZE = 50;

const EMPTY_FORM: CustomerFormState = {
  code: "",
  fullName: "",
  mobile: "",
  isTel: "",
  aboneNo: "",
  neighborhood: "",
  address: "",
  tcKimlikNo: "",
  firmaUnvan: "",
  vergiDairesi: "",
  vergiNo: "",
  notes: "",
};

const PAYMENT_METHODS = ["Peşin", "Senet"] as const;

function formatDateTR(val?: string): string {
  if (!val) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return val;
}

function dateSortKey(val?: string | null): string {
  if (!val) return "";
  const trimmed = String(val).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const tr = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(trimmed);
  if (tr) return `${tr[3]}-${tr[2].padStart(2, "0")}-${tr[1].padStart(2, "0")}`;
  return trimmed;
}

function formatMoney(val: number): string {
  return `${Math.round(val).toLocaleString("tr-TR")} ₺`;
}

function nextCustomerCode(codes: string[]): string {
  let maxNum = 0;
  for (const code of codes) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `M-2026-${String(maxNum + 1).padStart(3, "0")}`;
}

function customerToForm(c: Customer): CustomerFormState {
  return {
    code: c.code || "",
    fullName: c.fullName || "",
    mobile: c.mobile || c.phone || "",
    isTel: c.isTel || "",
    aboneNo: c.aboneNo || "",
    neighborhood: c.neighborhood || "",
    address: c.address || "",
    tcKimlikNo: c.tcKimlikNo || "",
    firmaUnvan: c.firmaUnvan || "",
    vergiDairesi: c.vergiDairesi || "",
    vergiNo: c.vergiNo || "",
    notes: c.notes || "",
  };
}

function MusterilerContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const yeniParam = searchParams.get("yeni");
  const idParam = searchParams.get("id");
  const araParam = searchParams.get("ara") || "";
  const parsedIdParam =
    idParam && Number.isFinite(Number(idParam)) ? Number(idParam) : null;

  const { data, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();
  const customers = useMemo(() => data?.customers || [], [data?.customers]);
  const allSales = useMemo(() => data?.sales || [], [data?.sales]);
  const allCompanies = useMemo(() => data?.companies || [], [data?.companies]);
  const allAccounts = useMemo(() => data?.accounts || [], [data?.accounts]);
  const allAccountVouchers = useMemo(() => data?.accountVouchers || [], [data?.accountVouchers]);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<CustomerFormState>(EMPTY_FORM);
  const [showExtra, setShowExtra] = useState(false);
  const [filter, setFilter] = useState(araParam);
  const [page, setPage] = useState(1);
  const [isNewMode, setIsNewMode] = useState(yeniParam === "1");
  const [pendingId, setPendingId] = useState<number | null>(parsedIdParam);
  const [saving, setSaving] = useState(false);

  // Quick Collection ("Tahsilat Al") Modal state
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [collectionSaving, setCollectionSaving] = useState(false);
  const [collectionForm, setCollectionForm] = useState({
    tutar: "",
    odemeCinsi: "Peşin" as string,
    satisId: "" as string,
    fisTarihi: new Date().toISOString().slice(0, 10),
    aciklama: "",
  });

  // Customer Addresses state (Adres 1, Adres 2, Adres 3)
  const [editingAddressSlot, setEditingAddressSlot] = useState<number | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressForm, setAddressForm] = useState<AddressFormState>(EMPTY_ADDRESS_FORM);

  // Active Workflow edit state
  const [editingWorkflowSaleId, setEditingWorkflowSaleId] = useState<number | null>(null);
  const [workflowDraftSteps, setWorkflowDraftSteps] = useState<SaleStepRow[]>([]);
  const [workflowSaving, setWorkflowSaving] = useState(false);

  const stripOneShotUrlParams = useCallback(() => {
    if (!searchParams.has("yeni") && !searchParams.has("id")) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete("yeni");
    next.delete("id");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [searchParams, router, pathname]);

  const selectCustomer = (c: Customer) => {
    setSelectedId(c.id);
    setPendingId(null);
    setIsNewMode(false);
    setForm(customerToForm(c));
    setShowExtra(Boolean(c.vergiDairesi || c.vergiNo || c.notes));
    setEditingAddressSlot(null);
    setAddressForm(EMPTY_ADDRESS_FORM);
    setEditingWorkflowSaleId(null);
    setWorkflowDraftSteps([]);
    stripOneShotUrlParams();
  };

  const startNewCustomer = () => {
    setSelectedId(null);
    setPendingId(null);
    setIsNewMode(true);
    setForm(EMPTY_FORM);
    setShowExtra(false);
    setEditingAddressSlot(null);
    setAddressForm(EMPTY_ADDRESS_FORM);
    setEditingWorkflowSaleId(null);
    setWorkflowDraftSteps([]);
  };

  const backToList = () => {
    setSelectedId(null);
    setPendingId(null);
    setIsNewMode(false);
    setEditingAddressSlot(null);
    setAddressForm(EMPTY_ADDRESS_FORM);
    setEditingWorkflowSaleId(null);
    setWorkflowDraftSteps([]);
    stripOneShotUrlParams();
  };

  // Sync URL query params (?yeni=1, ?id=, ?ara=) during render without setState-in-effect
  const [prevAra, setPrevAra] = useState(araParam);
  if (prevAra !== araParam) {
    setPrevAra(araParam);
    setFilter(araParam);
    setPage(1);
  }

  const urlKey = `${yeniParam ?? ""}|${idParam ?? ""}`;
  const [prevUrlKey, setPrevUrlKey] = useState(urlKey);
  if (prevUrlKey !== urlKey) {
    setPrevUrlKey(urlKey);
    if (yeniParam === "1") {
      setSelectedId(null);
      setPendingId(null);
      setIsNewMode(true);
      setForm(EMPTY_FORM);
      setShowExtra(false);
    } else if (parsedIdParam !== null) {
      setPendingId(parsedIdParam);
      setIsNewMode(false);
    } else {
      setPendingId(null);
      setIsNewMode(false);
    }
  }

  if (pendingId !== null && customers.length > 0) {
    const found = customers.find((c) => c.id === pendingId);
    setPendingId(null);
    if (found) {
      setSelectedId(found.id);
      setIsNewMode(false);
      setForm(customerToForm(found));
      setShowExtra(Boolean(found.vergiDairesi || found.vergiNo || found.notes));
    }
  }

  // Open balance map by customerId (sales + standalone cari Borçlandırma - Tahsilat/Alacaklandırma)
  const balanceByCustomer = useMemo(() => {
    const salesTotalMap = new Map<number, number>();
    const salesPaidMap = new Map<number, number>();
    for (const s of allSales) {
      if (s.iptal) continue;
      salesTotalMap.set(s.customerId, (salesTotalMap.get(s.customerId) || 0) + (s.totalAmount || 0));
      salesPaidMap.set(s.customerId, (salesPaidMap.get(s.customerId) || 0) + (s.paidAmount || 0));
    }

    const nameToId = new Map<string, number>();
    for (const c of customers) {
      const k = (c.fullName || "").trim().toLocaleLowerCase("tr-TR");
      if (k) nameToId.set(k, c.id);
    }

    const standaloneDebitMap = new Map<number, number>();
    const voucherPaidMap = new Map<number, number>();
    for (const v of allAccountVouchers) {
      const amt = v.toplamTutar || v.tutar || 0;
      if (amt <= 0) continue;
      const ft = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
      const nameCandidates = [v.musteriAdi, v.borcluHesapAdi, v.alacakliHesapAdi];
      let cid: number | undefined;
      for (const cand of nameCandidates) {
        const k = (cand || "").trim().toLocaleLowerCase("tr-TR");
        if (k && nameToId.has(k)) {
          cid = nameToId.get(k);
          break;
        }
      }
      if (!cid) continue;
      if (ft.includes("borçlandırma") && !v.satisNo) {
        standaloneDebitMap.set(cid, (standaloneDebitMap.get(cid) || 0) + amt);
      } else if (ft.includes("tahsilat") || ft.includes("alacaklandırma")) {
        voucherPaidMap.set(cid, (voucherPaidMap.get(cid) || 0) + amt);
      }
    }

    const map = new Map<number, number>();
    for (const c of customers) {
      const total = (salesTotalMap.get(c.id) || 0) + (standaloneDebitMap.get(c.id) || 0);
      const paid = Math.max(salesPaidMap.get(c.id) || 0, voucherPaidMap.get(c.id) || 0);
      const remaining = Math.max(0, total - paid);
      if (remaining > 0) {
        map.set(c.id, remaining);
      }
    }
    return map;
  }, [allSales, allAccountVouchers, customers]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        (c.fullName || "").toLowerCase().includes(q) ||
        (c.code || "").toLowerCase().includes(q) ||
        (c.mobile || "").toLowerCase().includes(q) ||
        (c.isTel || "").toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q) ||
        (c.aboneNo || "").toLowerCase().includes(q) ||
        (c.neighborhood || "").toLowerCase().includes(q) ||
        (c.address || "").toLowerCase().includes(q) ||
        (c.firmaUnvan || "").toLowerCase().includes(q) ||
        (c.tcKimlikNo || "").toLowerCase().includes(q)
    );
  }, [customers, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedCustomers = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  );

  const selectedCustomer = useMemo(
    () => (selectedId !== null ? customers.find((c) => c.id === selectedId) || null : null),
    [customers, selectedId]
  );

  const customerSales: Sale[] = useMemo(() => {
    if (selectedId === null) return [];
    return allSales
      .filter((s) => s.customerId === selectedId)
      .sort((a, b) => (b.saleDate || "").localeCompare(a.saleDate || ""));
  }, [allSales, selectedId]);

  // Müşteriye ait tüm cari & tahsilat fişleri (satış bağlantılı + bağımsız)
  const customerVouchers = useMemo(() => {
    if (!selectedCustomer) return [];
    const nameLower = selectedCustomer.fullName.trim().toLocaleLowerCase("tr-TR");
    const saleNos = new Set(customerSales.map((s) => s.saleNo).filter(Boolean));
    const seenIds = new Set<number>();
    const list = allAccountVouchers.filter((v) => {
      if (seenIds.has(v.id)) return false;
      const ft = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
      if (ft.includes("usta") || ft.includes("hakediş") || ft.includes("mal alım")) {
        return false;
      }
      const matches =
        (v.satisNo && saleNos.has(v.satisNo)) ||
        (nameLower && (v.musteriAdi || "").trim().toLocaleLowerCase("tr-TR") === nameLower) ||
        (nameLower && (v.alacakliHesapAdi || "").trim().toLocaleLowerCase("tr-TR") === nameLower) ||
        (nameLower && (v.borcluHesapAdi || "").trim().toLocaleLowerCase("tr-TR") === nameLower);
      if (!matches) return false;
      seenIds.add(v.id);
      return true;
    });
    return list.sort((a, b) => {
      const cmp = dateSortKey(a.fisTarihi).localeCompare(dateSortKey(b.fisTarihi));
      return cmp !== 0 ? cmp : a.id - b.id;
    });
  }, [allAccountVouchers, selectedCustomer, customerSales]);

  const ledgerData = useMemo(() => {
    if (!selectedCustomer) {
      return { rows: [], totalBorc: 0, totalAlacak: 0, netBakiye: 0 };
    }
    const nameLower = selectedCustomer.fullName.trim().toLocaleLowerCase("tr-TR");
    let running = 0;
    let totalBorc = 0;
    let totalAlacak = 0;

    const rows = customerVouchers.map((v) => {
      const amt = v.toplamTutar || v.tutar || 0;
      const ft = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
      const isDebit =
        ft.includes("borç") ||
        ft.includes("fatura") ||
        (ft.includes("mahsup") && (v.borcluHesapAdi || "").trim().toLocaleLowerCase("tr-TR") === nameLower);
      const isCredit =
        !isDebit &&
        (ft.includes("tahsilat") ||
          ft.includes("alacak") ||
          ft.includes("gelir") ||
          ft.includes("ödeme") ||
          (v.alacakliHesapAdi || "").trim().toLocaleLowerCase("tr-TR") === nameLower);

      const borc = isDebit ? amt : 0;
      const alacak = isCredit ? amt : 0;
      totalBorc += borc;
      totalAlacak += alacak;
      running += borc - alacak;

      const bName = (v.borcluHesapAdi || "").trim();
      const aName = (v.alacakliHesapAdi || "").trim();
      const hesapAdi =
        (bName && bName.toLocaleLowerCase("tr-TR") !== nameLower ? bName : "") ||
        (aName && aName.toLocaleLowerCase("tr-TR") !== nameLower ? aName : "") ||
        bName ||
        aName ||
        selectedCustomer.fullName;

      return {
        voucher: v,
        hesapAdi,
        borc,
        alacak,
        bakiye: running,
      };
    });

    return {
      rows,
      totalBorc,
      totalAlacak,
      netBakiye: totalBorc - totalAlacak,
    };
  }, [customerVouchers, selectedCustomer]);

  const salesTotals = useMemo(() => {
    let total = 0;
    let paid = 0;
    for (const s of customerSales) {
      if (s.iptal) continue;
      total += s.totalAmount || 0;
      paid += s.paidAmount || 0;
    }
    return { total, paid, remaining: Math.max(0, total - paid) };
  }, [customerSales]);

  const customerTotals = useMemo(
    () => ({
      total: ledgerData.totalBorc,
      paid: ledgerData.totalAlacak,
      remaining: Math.max(0, ledgerData.netBakiye),
    }),
    [ledgerData]
  );

  const customerAddresses = useMemo(() => {
    const raw = selectedCustomer?.addresses || [];
    if (raw.length > 0) return raw;
    if (
      selectedCustomer &&
      (selectedCustomer.address ||
        selectedCustomer.neighborhood ||
        selectedCustomer.aboneNo)
    ) {
      return [
        {
          id: -1,
          adresTipi: "Ev",
          aboneNo: selectedCustomer.aboneNo || "",
          aboneDaireNo: "",
          semt: "",
          mahalle: selectedCustomer.neighborhood || "",
          cadde: selectedCustomer.address || "",
          sokak: selectedCustomer.street || "",
          site: selectedCustomer.siteName || "",
          apartman: selectedCustomer.apartment || "",
          kapiNo: "",
          daireNo: "",
          postaKodu: "",
          ilce: "",
          il: "",
          ulke: "Türkiye",
          telefon: selectedCustomer.mobile || selectedCustomer.isTel || "",
        } satisfies CustomerAddress,
      ];
    }
    return [];
  }, [selectedCustomer]);

  const addressSlots = useMemo(
    () => [0, 1, 2].map((idx) => customerAddresses[idx] || null),
    [customerAddresses]
  );

  const openEditAddressSlot = (slotIdx: number) => {
    const existing = addressSlots[slotIdx];
    if (existing) {
      setAddressForm({
        adresTipi: existing.adresTipi || "Ev",
        aboneNo: existing.aboneNo || "",
        mahalle: existing.mahalle || "",
        caddeSokak: [existing.cadde, existing.sokak].filter(Boolean).join(" "),
        apartman: existing.apartman || "",
        kapiDaireNo: [existing.kapiNo, existing.daireNo].filter(Boolean).join(" / "),
        ilce: existing.ilce || "",
        il: existing.il || "",
        telefon: existing.telefon || "",
      });
    } else {
      setAddressForm({ ...EMPTY_ADDRESS_FORM, adresTipi: slotIdx === 0 ? "Ev" : "Tesisat" });
    }
    setEditingAddressSlot(slotIdx);
  };

  const handleSaveAddressSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || editingAddressSlot === null) return;
    if (!addressForm.mahalle.trim() && !addressForm.caddeSokak.trim() && !addressForm.aboneNo.trim()) {
      showToast("Lütfen en azından Mahalle, Cadde/Sokak veya Abone No girin.");
      return;
    }

    const existing = addressSlots[editingAddressSlot];
    const updatedAddr: CustomerAddress = {
      id: existing && existing.id > 0 ? existing.id : Date.now() + editingAddressSlot,
      adresTipi: addressForm.adresTipi || "Tesisat",
      aboneNo: addressForm.aboneNo.trim(),
      aboneDaireNo: existing?.aboneDaireNo || "",
      semt: existing?.semt || "",
      mahalle: addressForm.mahalle.trim(),
      cadde: addressForm.caddeSokak.trim(),
      sokak: "",
      site: existing?.site || "",
      apartman: addressForm.apartman.trim(),
      kapiNo: addressForm.kapiDaireNo.trim(),
      daireNo: "",
      postaKodu: existing?.postaKodu || "",
      ilce: addressForm.ilce.trim(),
      il: addressForm.il.trim(),
      ulke: existing?.ulke || "Türkiye",
      telefon: addressForm.telefon.trim(),
    };

    const nextAddresses = customerAddresses.map((a, idx) => ({
      ...a,
      id: a.id > 0 ? a.id : Date.now() + idx,
    }));
    if (editingAddressSlot < nextAddresses.length) {
      nextAddresses[editingAddressSlot] = updatedAddr;
    } else {
      nextAddresses.push(updatedAddr);
    }

    const patchBody: Record<string, unknown> = {
      id: selectedCustomer.id,
      addresses: nextAddresses,
    };
    if (editingAddressSlot === 0) {
      patchBody.neighborhood = updatedAddr.mahalle;
      patchBody.address = updatedAddr.cadde;
      patchBody.aboneNo = updatedAddr.aboneNo;
    }

    setAddressSaving(true);
    try {
      const res = await fetch("/api/gaspro/customers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patchBody),
      });
      if (!res.ok) throw new Error("Adres kaydedilemedi");
      await refresh();
      if (editingAddressSlot === 0) {
        setForm((prev) => ({
          ...prev,
          neighborhood: updatedAddr.mahalle,
          address: updatedAddr.cadde,
          aboneNo: updatedAddr.aboneNo,
        }));
      }
      setEditingAddressSlot(null);
      setAddressForm(EMPTY_ADDRESS_FORM);
      showToast(`Adres ${editingAddressSlot + 1} kaydedildi.`);
    } catch {
      showToast("Adres kaydedilirken bir hata oluştu.");
    } finally {
      setAddressSaving(false);
    }
  };

  const activeCustomerSales = useMemo(
    () => customerSales.filter((s) => !s.closed && !s.iptal),
    [customerSales]
  );

  const normalizeSaleSteps = useCallback(
    (s: Sale): SaleStepRow[] => {
      const template = getStepsForSaleCode(s.saleCode, data?.catalogs);
      const existing = s.steps || [];
      return template.map((st) => {
        const match = existing.find(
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
          isiYapan: s.ustasi || s.salesperson || "",
          tarih: "",
          terminTarihi: "",
          tamamlandi: false,
        };
      });
    },
    [data?.catalogs]
  );

  const startEditWorkflow = (s: Sale) => {
    setEditingWorkflowSaleId(s.id);
    setWorkflowDraftSteps(normalizeSaleSteps(s));
  };

  const toggleDraftStep = (idx: number) => {
    const today = new Date().toISOString().slice(0, 10);
    setWorkflowDraftSteps((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              tamamlandi: !row.tamamlandi,
              tarih: !row.tamamlandi ? row.tarih || today : "",
            }
          : row
      )
    );
  };

  const saveWorkflowSteps = async (s: Sale) => {
    setWorkflowSaving(true);
    try {
      const nextStage = computeNextActiveStage(workflowDraftSteps);
      const res = await fetch("/api/gaspro/sales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: s.id,
          steps: workflowDraftSteps,
          stageCode: nextStage.stageCode,
          stageName: nextStage.stageName,
        }),
      });
      if (!res.ok) throw new Error("İş akışı güncellenemedi.");
      await refresh();
      setEditingWorkflowSaleId(null);
      setWorkflowDraftSteps([]);
      showToast(`${s.saleNo} iş akışı güncellendi.`);
    } catch {
      showToast("İş akışı kaydedilirken bir hata oluştu.");
    } finally {
      setWorkflowSaving(false);
    }
  };

  const handleDeleteAddress = (addr: CustomerAddress) => {
    if (!selectedCustomer) return;
    const label = [addr.adresTipi, addr.mahalle, addr.cadde].filter(Boolean).join(" — ") || "Bu adres";
    confirmDelete(
      `"${label}" adres kaydını silmek istediğinize emin misiniz?`,
      async () => {
        try {
          const nextAddresses = customerAddresses.filter((a) => a.id !== addr.id);
          const res = await fetch("/api/gaspro/customers", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: selectedCustomer.id,
              addresses: nextAddresses,
            }),
          });
          if (!res.ok) throw new Error("Adres silinemedi");
          await refresh();
          showToast("Adres kaydı silindi.");
        } catch {
          showToast("Adres silinirken bir hata oluştu.");
        }
      }
    );
  };

  const saveCustomer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!form.fullName.trim()) {
      showToast("Ad Soyad alanı zorunludur.");
      return;
    }
    setSaving(true);
    try {
      const code = form.code.trim() || nextCustomerCode(customers.map((c) => c.code));
      const payload = selectedId
        ? {
            id: selectedId,
            code,
            fullName: form.fullName.trim(),
            mobile: form.mobile.trim(),
            phone: form.mobile.trim() || form.isTel.trim(),
            isTel: form.isTel.trim(),
            aboneNo: form.aboneNo.trim(),
            neighborhood: form.neighborhood.trim(),
            address: form.address.trim(),
            tcKimlikNo: form.tcKimlikNo.trim(),
            firmaUnvan: form.firmaUnvan.trim(),
            vergiDairesi: form.vergiDairesi.trim(),
            vergiNo: form.vergiNo.trim(),
            notes: form.notes.trim(),
          }
        : {
            code,
            fullName: form.fullName.trim(),
            aktif: true,
            source: "Doğrudan",
            musteriTipi: form.firmaUnvan.trim() ? "Site" : "Bireysel",
            riskType: "Normal",
            mobile: form.mobile.trim(),
            phone: form.mobile.trim() || form.isTel.trim(),
            isTel: form.isTel.trim(),
            aboneNo: form.aboneNo.trim(),
            neighborhood: form.neighborhood.trim(),
            street: "",
            avenue: "",
            siteName: "",
            apartment: "",
            address: form.address.trim(),
            tcKimlikNo: form.tcKimlikNo.trim(),
            firmaUnvan: form.firmaUnvan.trim(),
            vergiDairesi: form.vergiDairesi.trim(),
            vergiNo: form.vergiNo.trim(),
            notes: form.notes.trim(),
          };

      const res = await fetch("/api/gaspro/customers", {
        method: selectedId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Müşteri kaydedilemedi");
      const json = await res.json();

      // Otomatik Cari Hesap Oluşturma (yeni müşteri kaydedildiğinde)
      let accountCreated = false;
      if (!selectedId) {
        const savedName = String(json.item?.fullName || form.fullName).trim();
        const savedNorm = normalizeAccountLabel(savedName);
        const existsInAccounts = allAccounts.some(
          (a) => normalizeAccountLabel(a.name || "") === savedNorm
        );
        if (!existsInAccounts && savedName) {
          try {
            const accRes = await fetch("/api/gaspro/accounts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: "Müşteri",
                code: nextCustomerAccountCode(allAccounts),
                name: savedName,
                debit: 0,
                credit: 0,
                currency: "TRY",
                aktif: true,
              }),
            });
            if (accRes.ok) {
              accountCreated = true;
            }
          } catch {
            // Non-blocking auto account creation
          }
        }
      }

      await refresh();
      if (json.item) {
        setSelectedId(json.item.id);
        setIsNewMode(false);
        setForm(customerToForm(json.item));
      }
      stripOneShotUrlParams();
      showToast(
        selectedId
          ? "Müşteri bilgileri güncellendi."
          : accountCreated
            ? "Müşteri ve cari hesap kartı oluşturuldu."
            : "Yeni müşteri kaydedildi."
      );
    } catch {
      showToast("Müşteri kaydedilirken bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const deleteCustomer = () => {
    if (!selectedId) return;
    const targetId = selectedId;
    const targetName = form.fullName || `#${targetId}`;
    confirmDelete(
      `"${targetName}" müşteri kartını silmek istediğinize emin misiniz?`,
      async () => {
        try {
          const res = await fetch(`/api/gaspro/customers?id=${targetId}`, { method: "DELETE" });
          if (!res.ok) throw new Error("Müşteri silinemedi");
          await refresh();
          setSelectedId(null);
          setForm(EMPTY_FORM);
          showToast("Müşteri kartı silindi.");
        } catch {
          showToast("Müşteri silinirken bir hata oluştu.");
        }
      }
    );
  };

  const openCollectionModal = (presetSale?: Sale) => {
    if (!selectedCustomer) return;
    const defaultSale =
      presetSale ||
      customerSales.find((s) => !s.iptal && (s.totalAmount || 0) - (s.paidAmount || 0) > 0);
    const suggestedAmount = defaultSale
      ? Math.max(0, (defaultSale.totalAmount || 0) - (defaultSale.paidAmount || 0))
      : customerTotals.remaining;

    setCollectionForm({
      tutar: suggestedAmount > 0 ? formatMoneyTR(suggestedAmount) : "",
      odemeCinsi: "Peşin",
      satisId: defaultSale ? String(defaultSale.id) : "",
      fisTarihi: new Date().toISOString().slice(0, 10),
      aciklama: defaultSale
        ? `${defaultSale.saleNo} nolu iş tahsilatı`
        : `${selectedCustomer.fullName} cari tahsilat`,
    });
    setCollectionOpen(true);
  };

  const submitCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amount = parseMoneyTR(collectionForm.tutar);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Lütfen geçerli bir tahsilat tutarı girin.");
      return;
    }

    const linkedSale = collectionForm.satisId
      ? allSales.find((s) => s.id === Number(collectionForm.satisId))
      : undefined;

    const applyPaymentToCustomerSales = async (paidTotal: number, paymentDate: string) => {
      const openSales = customerSales
        .filter((s) => !s.iptal && (s.totalAmount || 0) - (s.paidAmount || 0) > 0)
        .sort((a, b) => (a.saleDate || "").localeCompare(b.saleDate || "") || a.id - b.id);

      let left = paidTotal;
      const bulkUpdates: Array<{ id: number; paidAmount: number; payments?: SalePaymentRow[] }> = [];
      for (const s of openSales) {
        if (left <= 0) break;
        const rem = Math.max(0, (s.totalAmount || 0) - (s.paidAmount || 0));
        const applied = Math.min(rem, left);
        if (applied > 0) {
          const nextPaid = Math.round(((s.paidAmount || 0) + applied) * 100) / 100;
          const nextPayments = syncSalePaymentsWithPaidAmount(s.payments, nextPaid, paymentDate);
          bulkUpdates.push(
            nextPayments
              ? { id: s.id, paidAmount: nextPaid, payments: nextPayments }
              : { id: s.id, paidAmount: nextPaid }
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

    const isCash =
      collectionForm.odemeCinsi.toLocaleLowerCase("tr-TR") === "peşin" ||
      collectionForm.odemeCinsi.toLocaleLowerCase("tr-TR") === "nakit";
    const liquidCode = isCash ? "100.01" : "102.01";
    const paymentDate = collectionForm.fisTarihi || new Date().toISOString().slice(0, 10);
    const fisNo = `THS-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;

    setCollectionSaving(true);
    try {
      const custNorm = normalizeAccountLabel(selectedCustomer.fullName);
      const matchedAcc = allAccounts.find(
        (a) => a.type === "Müşteri" && normalizeAccountLabel(a.name || "") === custNorm
      );

      const voucherRes = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: "Tahsilat Fişi",
          fisNo,
          fisTarihi: paymentDate,
          borcluHesapKodu: liquidCode,
          borcluHesapAdi: isCash ? "Merkez TL Kasası" : "Banka Hesabı",
          alacakliHesapKodu: matchedAcc?.code || "120.01",
          alacakliHesapAdi: selectedCustomer.fullName,
          musteriAdi: selectedCustomer.fullName,
          satisNo: linkedSale?.saleNo || "",
          odemeCinsi: collectionForm.odemeCinsi,
          tutar: amount,
          kdvTutari: 0,
          toplamTutar: amount,
          aciklama: collectionForm.aciklama.trim() || `${selectedCustomer.fullName} tahsilat`,
        }),
      });
      if (!voucherRes.ok) throw new Error("Tahsilat fişi kaydedilemedi");

      if (linkedSale) {
        const currentPaid = Number(linkedSale.paidAmount) || 0;
        const nextPaid = Math.round((currentPaid + amount) * 100) / 100;
        const nextPayments = syncSalePaymentsWithPaidAmount(
          linkedSale.payments,
          nextPaid,
          paymentDate
        );
        const saleRes = await fetch("/api/gaspro/sales", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            nextPayments
              ? { id: linkedSale.id, paidAmount: nextPaid, payments: nextPayments }
              : { id: linkedSale.id, paidAmount: nextPaid }
          ),
        });
        if (!saleRes.ok) throw new Error("Satış bakiyesi güncellenemedi");
      } else {
        await applyPaymentToCustomerSales(amount, paymentDate);
      }

      // Sync matching customer cari account credit (strip " (Müşteri)" when comparing)
      if (matchedAcc) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: matchedAcc.id,
            credit: Math.round(((matchedAcc.credit || 0) + amount) * 100) / 100,
          }),
        });
      } else {
        await fetch("/api/gaspro/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "Müşteri",
            code: nextCustomerAccountCode(allAccounts),
            name: selectedCustomer.fullName,
            debit: 0,
            credit: Math.round(amount * 100) / 100,
            currency: "TRY",
            aktif: true,
          }),
        });
      }

      // Sync Kasa (100.01) or Banka (102.01) account debit
      const targetLiquidType = isCash ? "Kasa" : "Banka";
      const liquidAcc =
        allAccounts.find((a) => (a.code || "").trim() === liquidCode) ||
        allAccounts.find((a) => a.type === targetLiquidType);
      if (liquidAcc) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: liquidAcc.id,
            debit: Math.round(((liquidAcc.debit || 0) + amount) * 100) / 100,
          }),
        });
      } else {
        await fetch("/api/gaspro/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: targetLiquidType,
            code: liquidCode,
            name: isCash ? "Merkez TL Kasası" : "Banka Hesabı",
            debit: Math.round(amount * 100) / 100,
            credit: 0,
            currency: "TRY",
            aktif: true,
          }),
        });
      }

      await refresh();
      setCollectionOpen(false);
      showToast(`${formatMoney(amount)} tahsilat kaydedildi.`);
    } catch {
      showToast("Tahsilat kaydedilirken bir hata oluştu.");
    } finally {
      setCollectionSaving(false);
    }
  };

  useEffect(() => {
    registerHandlers({
      onNew: () => startNewCustomer(),
      onSave: () => {
        void saveCustomer();
      },
      onDelete: () => deleteCustomer(),
      onExportCsv: () => {
        exportRowsToCsv(
          "bogazici-dogalgaz-musteriler",
          ["Kod", "Ad Soyad", "Cep Tel", "İş Tel", "Abone No", "Mahalle", "Adres", "T.C. Kimlik", "Firma Ünvanı"],
          filtered.map((c) => [
            c.code,
            c.fullName,
            c.mobile || c.phone || "",
            c.isTel || "",
            c.aboneNo || "",
            c.neighborhood || "",
            c.address || "",
            c.tcKimlikNo || "",
            c.firmaUnvan || "",
          ])
        );
        showToast("Müşteri listesi Excel (CSV) olarak indirildi.");
      },
    });
    return () => registerHandlers({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, form, filtered.length]);

  const inputCls =
    "h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-colors";

  return (
    <div className="space-y-5">
      {!(collectionOpen && selectedCustomer) && (
        <>
      {/* Page Header */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 border-l-4 border-l-[#0f294a] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0f294a]">Müşteriler</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Toplam <strong className="text-[#0f294a]">{customers.length.toLocaleString("tr-TR")}</strong> müşteri kaydı
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-72 sm:flex-none">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Ad, telefon, abone no, mahalle ara..."
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1d4ed8] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={startNewCustomer}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0f294a] px-4 text-sm font-semibold text-white hover:bg-[#1a3a63] transition-colors"
          >
            + Yeni Müşteri
          </button>
        </div>
      </div>

      {/* List View (shown when no customer is selected) */}
      {!selectedCustomer && !isNewMode ? (
        <div className="rounded-lg border border-slate-200 bg-white flex flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <span className="text-sm font-semibold text-[#0f294a]">
              Müşteri Listesi ({filtered.length.toLocaleString("tr-TR")})
            </span>
            {filter && (
              <button
                type="button"
                onClick={() => {
                  setFilter("");
                  setPage(1);
                }}
                className="text-xs font-medium text-[#1d4ed8] hover:underline"
              >
                Temizle
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {paginatedCustomers.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                Arama kriterine uygun müşteri bulunamadı.
              </div>
            ) : (
              paginatedCustomers.map((c) => {
                const openBal = balanceByCustomer.get(c.id) || 0;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectCustomer(c)}
                    className="w-full px-5 py-3.5 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {c.fullName}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-slate-500">
                          {(c.mobile || c.phone) && (
                            <span className="font-mono">
                              {c.mobile || c.phone}
                            </span>
                          )}
                          {c.aboneNo && (
                            <span className="font-mono text-slate-500">Abone: {c.aboneNo}</span>
                          )}
                          {c.neighborhood && (
                            <span className="text-slate-400">{c.neighborhood}</span>
                          )}
                        </div>
                      </div>
                      {openBal > 0 && (
                        <span className="shrink-0 rounded-md bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
                          {formatMoney(openBal)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {filtered.length > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
              <span>
                Sayfa {currentPage} / {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  Önceki
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  Sonraki
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Full-width Selected Customer Detail View */
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={backToList}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" /> Müşteri Listesine Dön
            </button>
          </div>

          {/* Top: Customer Info Card */}
          <form
            onSubmit={saveCustomer}
            className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
          >
            <div className="-mx-5 -mt-5 sm:-mx-6 sm:-mt-6 flex flex-wrap items-center justify-between gap-3 rounded-t-lg border-b border-slate-200 bg-slate-50 px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-[#0f294a]">
                  {isNewMode || !selectedId
                    ? "Yeni Müşteri Kartı"
                    : form.fullName || "Müşteri Detayı"}
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  {selectedId
                    ? `Müşteri Kodu: ${form.code || "-"}`
                    : "Temel bilgileri doldurup kaydedin"}
                </p>
              </div>

              {selectedId && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={deleteCustomer}
                    className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-rose-200 bg-white px-3.5 text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    Sil
                  </button>
                </div>
              )}
            </div>

            {/* Core 8 Active Fields */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Ad Soyad <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Örn: Ahmet Yılmaz"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Cep Tel
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={14}
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: formatPhoneTR(e.target.value) })}
                  placeholder="0533 123 45 56"
                  className={`${inputCls} font-mono tracking-wide`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  İş Tel
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={14}
                  value={form.isTel}
                  onChange={(e) => setForm({ ...form, isTel: formatPhoneTR(e.target.value) })}
                  placeholder="0346 123 45 56"
                  className={`${inputCls} font-mono tracking-wide`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Abone No
                </label>
                <input
                  value={form.aboneNo}
                  onChange={(e) => setForm({ ...form, aboneNo: e.target.value })}
                  placeholder="SİDAŞ / Doğalgaz Abone No"
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Mahalle
                </label>
                <input
                  value={form.neighborhood}
                  onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
                  placeholder="Örn: İstasyon Mah."
                  className={inputCls}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  T.C. Kimlik No
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={11}
                  value={form.tcKimlikNo}
                  onChange={(e) => setForm({ ...form, tcKimlikNo: formatTcKimlik(e.target.value) })}
                  placeholder="11 haneli T.C."
                  className={`${inputCls} font-mono tracking-wide`}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Açık Adres
                </label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Cadde, sokak, apartman, kapı ve daire no..."
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Firma Ünvanı (Kurumsal ise)
                </label>
                <input
                  value={form.firmaUnvan}
                  onChange={(e) => setForm({ ...form, firmaUnvan: e.target.value })}
                  placeholder="Şirket / Apartman Yönetimi ünvanı (isteğe bağlı)"
                  className={inputCls}
                />
              </div>
            </div>

            {/* Optional Collapsible Extra Info */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setShowExtra((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-slate-700 hover:text-[#0f294a]"
              >
                <span>Ek Bilgiler (Vergi Dairesi / No, Notlar)</span>
                {showExtra ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {showExtra && (
                <div className="grid grid-cols-1 gap-4 border-t border-slate-200/80 p-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Vergi Dairesi
                    </label>
                    <input
                      value={form.vergiDairesi}
                      onChange={(e) => setForm({ ...form, vergiDairesi: e.target.value })}
                      placeholder="Vergi dairesi"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Vergi No
                    </label>
                    <input
                      value={form.vergiNo}
                      onChange={(e) => setForm({ ...form, vergiNo: e.target.value })}
                      placeholder="Vergi numarası"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Notlar
                    </label>
                    <textarea
                      rows={2}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      placeholder="Müşteriyle ilgili kısa notlar..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 pb-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 cursor-pointer items-center rounded-lg bg-[#0f294a] px-5 text-sm font-semibold text-white hover:bg-[#1a3a63] disabled:opacity-60 transition-colors"
              >
                {saving ? "Kaydediliyor..." : "Kaydet"}
              </button>
            </div>
          </form>

          {/* Top: Adres Bilgileri + Bottom: Cari Hesap Dökümü + İşleri & Satışları */}
          {selectedCustomer && !isNewMode && (
            <>
              {/* 1. ADRES BİLGİLERİ (Adres 1, Adres 2, Adres 3) */}
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                  <div className="text-sm font-bold text-[#0f294a]">
                    Adres Bilgileri ({customerAddresses.length})
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    {addressSlots.map((addr, slotIdx) => {
                      const isEditing = editingAddressSlot === slotIdx;
                      const slotTitle = `Adres ${slotIdx + 1}`;
                      const streetLine = addr ? [addr.cadde, addr.sokak].filter(Boolean).join(" ") : "";
                      const doorLine = addr ? [addr.kapiNo, addr.daireNo].filter(Boolean).join(" / ") : "";
                      const cityLine = addr ? [addr.ilce, addr.il].filter(Boolean).join(" / ") : "";

                      if (isEditing) {
                        return (
                          <form
                            key={slotTitle}
                            onSubmit={handleSaveAddressSlot}
                            className="lg:col-span-3 rounded-xl border border-emerald-300 bg-emerald-50/40 p-4 space-y-4"
                          >
                            <div className="flex items-center justify-between">
                              <h3 className="text-sm font-bold text-[#0f294a]">
                                {slotTitle} Düzenle
                              </h3>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAddressSlot(null);
                                  setAddressForm(EMPTY_ADDRESS_FORM);
                                }}
                                aria-label="Adres formunu kapat"
                                className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-600"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-600">Adres Tipi</label>
                                <select
                                  value={addressForm.adresTipi}
                                  onChange={(e) => setAddressForm({ ...addressForm, adresTipi: e.target.value })}
                                  className={inputCls}
                                >
                                  {ADDRESS_TYPES.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-600">Abone No</label>
                                <input
                                  value={addressForm.aboneNo}
                                  onChange={(e) => setAddressForm({ ...addressForm, aboneNo: e.target.value })}
                                  placeholder="SİDAŞ / Abone No"
                                  className={`${inputCls} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-600">Telefon</label>
                                <input
                                  type="tel"
                                  inputMode="numeric"
                                  maxLength={14}
                                  value={addressForm.telefon}
                                  onChange={(e) => setAddressForm({ ...addressForm, telefon: formatPhoneTR(e.target.value) })}
                                  placeholder="0533 123 45 56"
                                  className={`${inputCls} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-600">Mahalle</label>
                                <input
                                  value={addressForm.mahalle}
                                  onChange={(e) => setAddressForm({ ...addressForm, mahalle: e.target.value })}
                                  placeholder="Örn: İstasyon Mah."
                                  className={inputCls}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="mb-1 block text-xs font-semibold text-slate-600">Cadde / Sokak / Açık Adres</label>
                                <input
                                  value={addressForm.caddeSokak}
                                  onChange={(e) => setAddressForm({ ...addressForm, caddeSokak: e.target.value })}
                                  placeholder="Örn: Atatürk Cad. 12. Sokak"
                                  className={inputCls}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-600">Apartman</label>
                                <input
                                  value={addressForm.apartman}
                                  onChange={(e) => setAddressForm({ ...addressForm, apartman: e.target.value })}
                                  placeholder="Örn: Yıldız Apt."
                                  className={inputCls}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-600">Kapı / Daire No</label>
                                <input
                                  value={addressForm.kapiDaireNo}
                                  onChange={(e) => setAddressForm({ ...addressForm, kapiDaireNo: e.target.value })}
                                  placeholder="Örn: No: 14 / D: 5"
                                  className={inputCls}
                                />
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="mb-1 block text-xs font-semibold text-slate-600">İlçe</label>
                                  <input
                                    value={addressForm.ilce}
                                    onChange={(e) => setAddressForm({ ...addressForm, ilce: e.target.value })}
                                    placeholder="Merkez"
                                    className={inputCls}
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-semibold text-slate-600">İl</label>
                                  <input
                                    value={addressForm.il}
                                    onChange={(e) => setAddressForm({ ...addressForm, il: e.target.value })}
                                    placeholder="Sivas"
                                    className={inputCls}
                                  />
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAddressSlot(null);
                                  setAddressForm(EMPTY_ADDRESS_FORM);
                                }}
                                className="h-9 cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                Vazgeç
                              </button>
                              <button
                                type="submit"
                                disabled={addressSaving}
                                className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-[#0f294a] px-4 text-xs font-semibold text-white hover:bg-[#1a3a63] disabled:opacity-60"
                              >
                                {addressSaving ? "Kaydediliyor..." : `${slotTitle} Kaydet`}
                              </button>
                            </div>
                          </form>
                        );
                      }

                      return (
                        <div
                          key={slotTitle}
                          className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                            addr
                              ? "border-slate-200/80 bg-slate-50/60 hover:border-emerald-200"
                              : "border-dashed border-slate-200 bg-white"
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-bold text-[#0f294a]">
                                  {slotTitle}
                                </span>
                                {addr?.aboneNo && (
                                  <span className="rounded-md bg-slate-200/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                    Abone: {addr.aboneNo}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditAddressSlot(slotIdx)}
                                  className="inline-flex h-7 cursor-pointer items-center rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-[#0f294a] transition hover:bg-[#0f294a] hover:text-white"
                                >
                                  Düzenle
                                </button>
                                {addr && addr.id > 0 && (
                                  <button
                                    type="button"
                                    aria-label={`${slotTitle} sil`}
                                    onClick={() => handleDeleteAddress(addr)}
                                    className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 transition-colors"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {addr ? (
                              <>
                                <div className="text-sm font-semibold text-slate-900">
                                  {[addr.mahalle, streetLine].filter(Boolean).join(", ") || "-"}
                                </div>
                                {(addr.apartman || doorLine) && (
                                  <div className="text-xs text-slate-600">
                                    {[addr.apartman, doorLine].filter(Boolean).join(" • ")}
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                  {cityLine && <span>{cityLine}</span>}
                                  {addr.telefon && (
                                    <span className="font-mono">
                                      {addr.telefon}
                                    </span>
                                  )}
                                </div>
                              </>
                            ) : (
                              <div className="pt-1 text-xs text-slate-400">
                                Kayıtlı adres yok. Düzenle butonundan ekleyebilirsiniz.
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 1B. AKTİF İŞ AKIŞI LİSTESİ */}
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                  <div className="text-sm font-bold text-[#0f294a]">
                    Aktif İş Akışı Listesi ({activeCustomerSales.length})
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  {activeCustomerSales.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
                      Bu müşteriye ait aktif iş akışı bulunmuyor.
                    </div>
                  ) : (
                    activeCustomerSales.map((s) => {
                      const isEditingWf = editingWorkflowSaleId === s.id;
                      const stepsList = isEditingWf
                        ? workflowDraftSteps
                        : normalizeSaleSteps(s);
                      const doneCount = stepsList.filter((r) => r.tamamlandi).length;

                      return (
                        <div
                          key={s.id}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/40 overflow-hidden"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 bg-white px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/satislar?id=${s.id}&ara=${encodeURIComponent(s.saleNo)}`}
                                className="font-mono text-xs font-bold text-blue-600 hover:underline"
                              >
                                {s.saleNo}
                              </Link>
                              <span className="text-sm font-semibold text-slate-900">
                                {s.satisIsAdi || s.saleCode || "Doğalgaz İşi"}
                              </span>
                              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 border border-blue-200/80">
                                {s.stageName || `${doneCount}/${stepsList.length}`}
                              </span>
                            </div>

                            {!isEditingWf && (
                              <button
                                type="button"
                                onClick={() => startEditWorkflow(s)}
                                className="inline-flex h-8 cursor-pointer items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0f294a] transition hover:bg-[#0f294a] hover:text-white"
                              >
                                Düzenle
                              </button>
                            )}
                          </div>

                          <div className="divide-y divide-slate-100 bg-white">
                            {stepsList.map((step, idx) => (
                              <div
                                key={`${s.id}-step-${step.id}-${idx}`}
                                className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50/60"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-medium text-slate-900">
                                    {step.isTanimi}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {step.sorumluBolum}
                                    {step.tarih ? ` • ${formatDateTR(step.tarih)}` : ""}
                                  </div>
                                </div>

                                {isEditingWf ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleDraftStep(idx)}
                                    className={`inline-flex h-8 w-32 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition ${
                                      step.tamamlandi
                                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                        : "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                                    }`}
                                  >
                                    {step.tamamlandi ? (
                                      <>
                                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                        Yapıldı
                                      </>
                                    ) : (
                                      <>
                                        <XCircle className="h-4 w-4 text-rose-600" />
                                        Yapılmadı
                                      </>
                                    )}
                                  </button>
                                ) : (
                                  <span
                                    className={`inline-flex h-8 w-32 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold ${
                                      step.tamamlandi
                                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                        : "border-rose-200 bg-rose-50 text-rose-700"
                                    }`}
                                  >
                                    {step.tamamlandi ? (
                                      <>
                                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                        Yapıldı
                                      </>
                                    ) : (
                                      <>
                                        <XCircle className="h-4 w-4 text-rose-600" />
                                        Yapılmadı
                                      </>
                                    )}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>

                          {isEditingWf && (
                            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingWorkflowSaleId(null);
                                  setWorkflowDraftSteps([]);
                                }}
                                className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                              >
                                Vazgeç
                              </button>
                              <button
                                type="button"
                                disabled={workflowSaving}
                                onClick={() => saveWorkflowSteps(s)}
                                className="inline-flex h-8 cursor-pointer items-center rounded-md bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                              >
                                {workflowSaving ? "Kaydediliyor..." : "Kaydet"}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* 2. CARİ HESAP DÖKÜMÜ (Borç / Alacak / Yürüyen Bakiye + TOPLAM) */}
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                  <div className="text-sm font-bold text-[#0f294a]">
                    Cari Hesap Dökümü ({ledgerData.rows.length})
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const esc = (s: string) =>
                          s
                            .replace(/&/g, "&amp;")
                            .replace(/</g, "&lt;")
                            .replace(/>/g, "&gt;")
                            .replace(/"/g, "&quot;");
                        const stripInternalTags = (text?: string | null): string =>
                          (text || "").replace(/\s*\[(?:CİRO:[^\]]*|TAHSİL EDİLDİ)\]/gi, "").trim();
                        const rowsHtml =
                          ledgerData.rows.length === 0
                            ? `<tr><td colspan="9" style="text-align:center;color:#64748b">Kayıtlı cari hareketi bulunmuyor.</td></tr>`
                            : ledgerData.rows
                                .map(
                                  ({ voucher: v, hesapAdi, borc, alacak, bakiye }) => `<tr>
                                    <td>${esc(v.fisNo || `#${v.id}`)}</td>
                                    <td>${esc(formatDateTR(v.fisTarihi))}</td>
                                    <td>${esc(hesapAdi)}</td>
                                    <td>${esc(v.odemeCinsi || "-")}</td>
                                    <td>${esc(v.satisNo || "-")}</td>
                                    <td>${esc(stripInternalTags(v.aciklama) || v.fisTuru || "-")}</td>
                                    <td style="text-align:right">${esc(formatMoney(borc))}</td>
                                    <td style="text-align:right">${esc(formatMoney(alacak))}</td>
                                    <td style="text-align:right"><b>${esc(formatMoney(bakiye))}</b></td>
                                  </tr>`
                                )
                                .join("");
                        const w = window.open("", "_blank", "width=1050,height=720");
                        if (!w) {
                          window.print();
                          return;
                        }
                        w.document.write(`<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Cari Hesap Dökümü - ${esc(selectedCustomer.fullName)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;font-size:12px}h1{font-size:17px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}tfoot td{background:#f8fafc;font-weight:700}@page{size:A4 landscape;margin:10mm}@media print{body{padding:0}}</style></head><body><h1>Boğaziçi Doğalgaz — Müşteri Cari Hesap Dökümü</h1><div><b>Müşteri:</b> ${esc(selectedCustomer.fullName)} (${esc(selectedCustomer.code)}) &nbsp;|&nbsp; <b>Tel:</b> ${esc(selectedCustomer.mobile || selectedCustomer.isTel || "-")} &nbsp;|&nbsp; <b>T.C.:</b> ${esc(selectedCustomer.tcKimlikNo || "-")}</div><table><thead><tr><th>Fiş No</th><th>Tarih</th><th>Hesap Adı</th><th>Ödeme Cinsi</th><th>Satış No</th><th>Açıklama</th><th style="text-align:right">Borç</th><th style="text-align:right">Alacak</th><th style="text-align:right">Bakiye</th></tr></thead><tbody>${rowsHtml}</tbody><tfoot><tr><td colspan="6" style="text-align:right">TOPLAM</td><td style="text-align:right">${esc(formatMoney(ledgerData.totalBorc))}</td><td style="text-align:right">${esc(formatMoney(ledgerData.totalAlacak))}</td><td style="text-align:right">${esc(formatMoney(ledgerData.netBakiye))}</td></tr></tfoot></table></body></html>`);
                        w.document.close();
                        w.focus();
                        w.print();
                      }}
                      className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      Yazdır
                    </button>
                    <button
                      type="button"
                      onClick={() => openCollectionModal()}
                      className="inline-flex h-8 items-center rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
                    >
                      Tahsilat Al
                    </button>
                  </div>
                </div>

                <div className="p-5">
                  {ledgerData.rows.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
                      Bu müşteriye ait kayıtlı cari veya tahsilat hareketi bulunmuyor.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <th className="pb-2.5 pr-3">Fiş No</th>
                            <th className="pb-2.5 pr-3">Tarih</th>
                            <th className="pb-2.5 pr-3">Hesap Adı</th>
                            <th className="pb-2.5 pr-3">Ödeme</th>
                            <th className="pb-2.5 pr-3">Satış No</th>
                            <th className="pb-2.5 pr-3">Açıklama</th>
                            <th className="pb-2.5 pr-3 text-right">Borç</th>
                            <th className="pb-2.5 pr-3 text-right">Alacak</th>
                            <th className="pb-2.5 text-right">Bakiye</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {ledgerData.rows.map(({ voucher: v, hesapAdi, borc, alacak, bakiye }) => (
                            <tr key={v.id} className="hover:bg-slate-50/80">
                              <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                                {v.fisNo || `#${v.id}`}
                              </td>
                              <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                                {formatDateTR(v.fisTarihi)}
                              </td>
                              <td className="py-2.5 pr-3 text-slate-700">{hesapAdi}</td>
                              <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                                {v.odemeCinsi || "-"}
                              </td>
                              <td className="py-2.5 pr-3 whitespace-nowrap">
                                {v.satisNo ? (
                                  <Link
                                    href={`/satislar?ara=${encodeURIComponent(v.satisNo)}`}
                                    className="font-mono text-xs font-semibold text-blue-600 hover:underline"
                                  >
                                    {v.satisNo}
                                  </Link>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className="py-2.5 pr-3 text-slate-700">
                                {(v.aciklama || "").replace(/\s*\[(?:CİRO:[^\]]*|TAHSİL EDİLDİ)\]/gi, "").trim() || v.fisTuru || "-"}
                              </td>
                              <td className="py-2.5 pr-3 text-right font-medium text-amber-700 whitespace-nowrap">
                                {formatMoney(borc)}
                              </td>
                              <td className="py-2.5 pr-3 text-right font-medium text-emerald-700 whitespace-nowrap">
                                {formatMoney(alacak)}
                              </td>
                              <td
                                className={`py-2.5 text-right font-bold whitespace-nowrap ${
                                  bakiye > 0
                                    ? "text-rose-700"
                                    : bakiye < 0
                                    ? "text-emerald-700"
                                    : "text-slate-700"
                                }`}
                              >
                                {formatMoney(bakiye)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-bold text-slate-900">
                            <td colSpan={6} className="py-3 pr-3 text-right text-xs uppercase tracking-wide text-slate-600">
                              TOPLAM
                            </td>
                            <td className="py-3 pr-3 text-right text-amber-800 whitespace-nowrap">
                              {formatMoney(ledgerData.totalBorc)}
                            </td>
                            <td className="py-3 pr-3 text-right text-emerald-800 whitespace-nowrap">
                              {formatMoney(ledgerData.totalAlacak)}
                            </td>
                            <td
                              className={`py-3 text-right whitespace-nowrap ${
                                ledgerData.netBakiye > 0
                                  ? "text-rose-700"
                                  : ledgerData.netBakiye < 0
                                  ? "text-emerald-700"
                                  : "text-slate-900"
                              }`}
                            >
                              {formatMoney(ledgerData.netBakiye)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. İŞLERİ & SATIŞLARI */}
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                  <div className="text-sm font-bold text-[#0f294a]">
                    İşleri &amp; Satışları ({customerSales.length})
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const esc = (s: string) =>
                          s
                            .replace(/&/g, "&amp;")
                            .replace(/</g, "&lt;")
                            .replace(/>/g, "&gt;")
                            .replace(/"/g, "&quot;");
                        const rowsHtml =
                          customerSales.length === 0
                            ? `<tr><td colspan="8" style="text-align:center;color:#64748b">Kayıtlı iş bulunmuyor.</td></tr>`
                            : customerSales
                                .map((s) => {
                                  const rem = Math.max(0, (s.totalAmount || 0) - (s.paidAmount || 0));
                                  return `<tr>
                                    <td><b>${esc(s.saleNo)}</b></td>
                                    <td>${esc(formatDateTR(s.saleDate))}</td>
                                    <td>${esc(s.saleCode || "-")}</td>
                                    <td>${esc(s.stageName || "-")}</td>
                                    <td>${esc(s.ustasi || "-")}</td>
                                    <td style="text-align:right">${esc(formatMoney(s.totalAmount || 0))}</td>
                                    <td style="text-align:right">${esc(formatMoney(s.paidAmount || 0))}</td>
                                    <td style="text-align:right"><b>${esc(formatMoney(rem))}</b></td>
                                  </tr>`;
                                })
                                .join("");
                        const w = window.open("", "_blank", "width=950,height=700");
                        if (!w) {
                          window.print();
                          return;
                        }
                        w.document.write(`<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Müşteri İşleri - ${esc(selectedCustomer.fullName)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;font-size:12px}h1{font-size:17px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}.tot{margin-top:14px;text-align:right;font-size:13px}@page{size:A4 landscape;margin:10mm}@media print{body{padding:0}}</style></head><body><h1>Boğaziçi Doğalgaz — Müşteri İşleri & Satışları</h1><div><b>Müşteri:</b> ${esc(selectedCustomer.fullName)} (${esc(selectedCustomer.code)}) &nbsp;|&nbsp; <b>Tel:</b> ${esc(selectedCustomer.mobile || selectedCustomer.isTel || "-")} &nbsp;|&nbsp; <b>T.C.:</b> ${esc(selectedCustomer.tcKimlikNo || "-")}</div><table><thead><tr><th>İş No</th><th>Tarih</th><th>Kod</th><th>Aşama</th><th>Usta</th><th style="text-align:right">Tutar</th><th style="text-align:right">Ödenen</th><th style="text-align:right">Kalan</th></tr></thead><tbody>${rowsHtml}</tbody></table><div class="tot">Toplam Tutar: <b>${esc(formatMoney(salesTotals.total))}</b> &nbsp;|&nbsp; Ödenen: <b>${esc(formatMoney(salesTotals.paid))}</b> &nbsp;|&nbsp; Kalan: <b>${esc(formatMoney(salesTotals.remaining))}</b></div></body></html>`);
                        w.document.close();
                        w.focus();
                        w.print();
                      }}
                      className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      Yazdır
                    </button>
                    <Link
                      href={`/satislar?yeni=1&customerId=${selectedCustomer.id}`}
                      className="inline-flex h-8 items-center rounded-md bg-[#0f294a] px-3 text-xs font-semibold text-white hover:bg-[#1a3a63] transition-colors"
                    >
                      + Yeni İş Başlat
                    </Link>
                  </div>
                </div>

                <div className="p-5">
                  <>
                    {customerSales.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center">
                        <p className="text-sm text-slate-500">
                          Bu müşteriye ait henüz bir iş veya satış kaydı bulunmuyor.
                        </p>
                        <Link
                          href={`/satislar?yeni=1&customerId=${selectedCustomer.id}`}
                          className="mt-3 inline-flex h-9 items-center rounded-lg bg-[#0f294a] px-4 text-sm font-semibold text-white hover:bg-[#1a3a63]"
                        >
                          + İlk İşi Başlat
                        </Link>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400">
                              <th className="pb-3 pr-4">İş No</th>
                              <th className="pb-3 pr-4">İş / Satış Tipi</th>
                              <th className="pb-3 pr-4">Tarih</th>
                              <th className="pb-3 pr-4">Aşama</th>
                              <th className="pb-3 pr-4 text-right">Toplam</th>
                              <th className="pb-3 pr-4 text-right">Kalan Borç</th>
                              <th className="pb-3 text-right">İşlem</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {customerSales.map((s) => {
                              const remaining = Math.max(0, (s.totalAmount || 0) - (s.paidAmount || 0));
                              const ustaNorm = (s.ustasi || "").trim().toLocaleLowerCase("tr-TR");
                              const matchedUsta = ustaNorm
                                ? allCompanies.find(
                                    (co) =>
                                      (co.unvan || "").trim().toLocaleLowerCase("tr-TR") === ustaNorm
                                  )
                                : undefined;
                              return (
                                <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                                    <Link
                                      href={`/satislar?id=${s.id}&ara=${encodeURIComponent(s.saleNo)}`}
                                      className="text-blue-600 hover:underline"
                                    >
                                      {s.saleNo}
                                    </Link>
                                  </td>
                                  <td className="py-3 pr-4">
                                    <div className="font-medium text-slate-900">
                                      {s.satisIsAdi || s.saleCode}
                                    </div>
                                    {s.ustasi && (
                                      <div className="text-xs text-slate-400">
                                        Usta:{" "}
                                        {matchedUsta ? (
                                          <Link
                                            href={`/firmalar?id=${matchedUsta.id}`}
                                            className="font-medium text-violet-700 hover:underline"
                                          >
                                            {s.ustasi}
                                          </Link>
                                        ) : (
                                          s.ustasi
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">
                                    {formatDateTR(s.anlasmaTarihi || s.saleDate)}
                                  </td>
                                  <td className="py-3 pr-4">
                                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                                      {s.stageName}
                                    </span>
                                  </td>
                                  <td className="py-3 pr-4 text-right font-semibold text-slate-800 whitespace-nowrap">
                                    {formatMoney(s.totalAmount || 0)}
                                  </td>
                                  <td className="py-3 pr-4 text-right whitespace-nowrap">
                                    {remaining > 0 ? (
                                      <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 border border-rose-200/80">
                                        {formatMoney(remaining)}
                                      </span>
                                    ) : (
                                      <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200/80">
                                        Ödendi
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 text-right whitespace-nowrap">
                                    {remaining > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => openCollectionModal(s)}
                                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
                                      >
                                        Tahsilat Al
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                </div>
              </div>
            </>
          )}
        </div>
      )}
        </>
      )}

      {/* Dedicated Page: Quick Collection ("Hızlı Tahsilat Al") */}
      {collectionOpen && selectedCustomer && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCollectionOpen(false)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Müşteri Kartına Dön
            </button>
          </div>
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-[#0f294a]">Hızlı Tahsilat Al</h3>
                <p className="text-xs text-slate-500">{selectedCustomer.fullName}</p>
              </div>
              <button
                type="button"
                onClick={() => setCollectionOpen(false)}
                aria-label="Kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={submitCollection} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Tahsilat Tutarı (₺) <span className="text-rose-500">*</span>
                </label>
                <MoneyInput
                  required
                  value={collectionForm.tutar}
                  onValueChange={(formatted) =>
                    setCollectionForm({ ...collectionForm, tutar: formatted })
                  }
                  placeholder="Örn: 8.000"
                  className={inputCls}
                />
                {collectionForm.tutar.trim() &&
                  parseMoneyTR(collectionForm.tutar) > 0 && (
                    <p className="mt-1 text-xs font-medium text-emerald-700">
                      Tahsilat: {formatMoney(parseMoneyTR(collectionForm.tutar))}
                    </p>
                  )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    Ödeme Cinsi
                  </label>
                  <select
                    value={collectionForm.odemeCinsi}
                    onChange={(e) =>
                      setCollectionForm({ ...collectionForm, odemeCinsi: e.target.value })
                    }
                    className={inputCls}
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    Tarih
                  </label>
                  <input
                    type="date"
                    required
                    value={collectionForm.fisTarihi}
                    onChange={(e) =>
                      setCollectionForm({ ...collectionForm, fisTarihi: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
              </div>

              {customerSales.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    İlgili İş / Satış (İsteğe Bağlı)
                  </label>
                  <select
                    value={collectionForm.satisId}
                    onChange={(e) =>
                      setCollectionForm({ ...collectionForm, satisId: e.target.value })
                    }
                    className={inputCls}
                  >
                    <option value="">Genel Cari Tahsilat</option>
                    {customerSales.map((s) => {
                      const rem = Math.max(0, (s.totalAmount || 0) - (s.paidAmount || 0));
                      return (
                        <option key={s.id} value={s.id}>
                          {s.saleNo} — {s.satisIsAdi || s.saleCode} (Kalan: {formatMoney(rem)})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Açıklama
                </label>
                <input
                  value={collectionForm.aciklama}
                  onChange={(e) =>
                    setCollectionForm({ ...collectionForm, aciklama: e.target.value })
                  }
                  placeholder="Tahsilat açıklaması..."
                  className={inputCls}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCollectionOpen(false)}
                  className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={collectionSaving}
                  className="inline-flex h-10 items-center rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {collectionSaving ? "Kaydediliyor..." : "Tahsilatı Kaydet"}
                </button>
              </div>
            </form>
        </div>
      </div>
      )}
    </div>
  );
}

export default function MusterilerPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Yükleniyor...</div>}>
      <MusterilerContent />
    </Suspense>
  );
}
