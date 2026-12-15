"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  MapPin,
  Phone,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  User,
  Wallet,
  X,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import { MoneyInput } from "@/components/MoneyInput";
import {
  formatMoneyTR,
  formatPhoneTR,
  formatTcKimlik,
  parseMoneyTR,
} from "@/lib/input-format";
import type { AccountItem, Customer, CustomerAddress, Sale } from "@/types/gaspro";

type DetailTab = "satislar" | "cari" | "adresler";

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
  const [activeTab, setActiveTab] = useState<DetailTab>("satislar");
  const [filter, setFilter] = useState(araParam);
  const [page, setPage] = useState(1);
  const [isNewMode, setIsNewMode] = useState(yeniParam === "1");
  const [autoSelected, setAutoSelected] = useState(false);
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

  // Customer Addresses state
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressForm, setAddressForm] = useState<AddressFormState>(EMPTY_ADDRESS_FORM);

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
    setAutoSelected(true);
    setForm(customerToForm(c));
    setShowExtra(Boolean(c.vergiDairesi || c.vergiNo || c.notes));
    setShowAddressForm(false);
    setAddressForm(EMPTY_ADDRESS_FORM);
    stripOneShotUrlParams();
  };

  const startNewCustomer = () => {
    setSelectedId(null);
    setPendingId(null);
    setIsNewMode(true);
    setAutoSelected(true);
    setForm(EMPTY_FORM);
    setShowExtra(false);
    setShowAddressForm(false);
    setAddressForm(EMPTY_ADDRESS_FORM);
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
      setAutoSelected(true);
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
      setAutoSelected(true);
      setForm(customerToForm(found));
      setShowExtra(Boolean(found.vergiDairesi || found.vergiNo || found.notes));
    }
  } else if (!autoSelected && !isNewMode && customers.length > 0) {
    const target = customers[0];
    setAutoSelected(true);
    setSelectedId(target.id);
    setForm(customerToForm(target));
    setShowExtra(Boolean(target.vergiDairesi || target.vergiNo || target.notes));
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

  const customerVouchers = useMemo(() => {
    if (!selectedCustomer) return [];
    const nameLower = selectedCustomer.fullName.trim().toLocaleLowerCase("tr-TR");
    const saleNos = new Set(customerSales.map((s) => s.saleNo).filter(Boolean));
    return allAccountVouchers
      .filter((v) => {
        if (v.satisNo && saleNos.has(v.satisNo)) return true;
        if (nameLower && (v.musteriAdi || "").trim().toLocaleLowerCase("tr-TR") === nameLower) return true;
        if (nameLower && (v.alacakliHesapAdi || "").trim().toLocaleLowerCase("tr-TR") === nameLower) return true;
        if (nameLower && (v.borcluHesapAdi || "").trim().toLocaleLowerCase("tr-TR") === nameLower) return true;
        return false;
      })
      .sort((a, b) => (b.fisTarihi || "").localeCompare(a.fisTarihi || ""));
  }, [allAccountVouchers, selectedCustomer, customerSales]);

  const customerTotals = useMemo(() => {
    let salesTotal = 0;
    let salesPaid = 0;
    for (const s of customerSales) {
      if (s.iptal) continue;
      salesTotal += s.totalAmount || 0;
      salesPaid += s.paidAmount || 0;
    }
    let standaloneDebit = 0;
    let voucherPaid = 0;
    for (const v of customerVouchers) {
      const amt = v.toplamTutar || v.tutar || 0;
      const ft = (v.fisTuru || "").toLocaleLowerCase("tr-TR");
      if (ft.includes("borçlandırma") && !v.satisNo) {
        standaloneDebit += amt;
      } else if (ft.includes("tahsilat") || ft.includes("alacaklandırma")) {
        voucherPaid += amt;
      }
    }
    const total = salesTotal + standaloneDebit;
    const paid = Math.max(salesPaid, voucherPaid);
    return {
      total,
      paid,
      remaining: Math.max(0, total - paid),
    };
  }, [customerSales, customerVouchers]);

  const customerAddresses = useMemo(
    () => selectedCustomer?.addresses || [],
    [selectedCustomer]
  );

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    if (!addressForm.mahalle.trim() && !addressForm.caddeSokak.trim() && !addressForm.aboneNo.trim()) {
      showToast("Lütfen en azından Mahalle, Cadde/Sokak veya Abone No girin.");
      return;
    }

    const newAddr: CustomerAddress = {
      id: Date.now(),
      adresTipi: addressForm.adresTipi || "Tesisat",
      aboneNo: addressForm.aboneNo.trim(),
      aboneDaireNo: "",
      semt: "",
      mahalle: addressForm.mahalle.trim(),
      cadde: addressForm.caddeSokak.trim(),
      sokak: "",
      site: "",
      apartman: addressForm.apartman.trim(),
      kapiNo: addressForm.kapiDaireNo.trim(),
      daireNo: "",
      postaKodu: "",
      ilce: addressForm.ilce.trim(),
      il: addressForm.il.trim(),
      ulke: "Türkiye",
      telefon: addressForm.telefon.trim(),
    };

    const nextAddresses = [...customerAddresses, newAddr];
    setAddressSaving(true);
    try {
      const res = await fetch("/api/gaspro/customers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedCustomer.id,
          addresses: nextAddresses,
        }),
      });
      if (!res.ok) throw new Error("Adres kaydedilemedi");
      await refresh();
      setAddressForm(EMPTY_ADDRESS_FORM);
      setShowAddressForm(false);
      showToast("Yeni adres müşteri kartına eklendi.");
    } catch {
      showToast("Adres kaydedilirken bir hata oluştu.");
    } finally {
      setAddressSaving(false);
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
        const existsInAccounts = allAccounts.some(
          (a) =>
            (a.name || "").trim().toLocaleLowerCase("tr-TR") ===
            savedName.toLocaleLowerCase("tr-TR")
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
        setAutoSelected(true);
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
          setAutoSelected(false);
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

    const isCash = collectionForm.odemeCinsi.toLocaleLowerCase("tr-TR") === "peşin";
    const fisNo = `THS-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;

    setCollectionSaving(true);
    try {
      const voucherRes = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: "Tahsilat Fişi",
          fisNo,
          fisTarihi: collectionForm.fisTarihi,
          borcluHesapKodu: isCash ? "100.01" : "102.01",
          borcluHesapAdi: isCash ? "Merkez Kasa" : "Banka Hesabı",
          alacakliHesapKodu: "120.01",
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
        const saleRes = await fetch("/api/gaspro/sales", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: linkedSale.id,
            paidAmount: nextPaid,
          }),
        });
        if (!saleRes.ok) throw new Error("Satış bakiyesi güncellenemedi");
      }

      // Sync matching customer cari account credit so Kasa & Finans stay in sync
      const custNameLower = selectedCustomer.fullName.trim().toLocaleLowerCase("tr-TR");
      const matchedAcc = (data?.accounts || []).find(
        (a) =>
          a.type === "Müşteri" &&
          (a.name || "").trim().toLocaleLowerCase("tr-TR") === custNameLower
      );
      if (matchedAcc) {
        await fetch("/api/gaspro/accounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: matchedAcc.id,
            credit: Math.round(((matchedAcc.credit || 0) + amount) * 100) / 100,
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
      {/* Page Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-100 border-l-4 border-l-emerald-600 bg-gradient-to-r from-emerald-50/80 to-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm">
            <User className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0f294a]">Müşteriler</h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Toplam <strong className="text-emerald-700">{customers.length.toLocaleString("tr-TR")}</strong> müşteri kaydı
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-72 sm:flex-none">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-500" />
            <input
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Ad, telefon, abone no, mahalle ara..."
              className="h-10 w-full rounded-xl border border-emerald-200/80 bg-white pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>
          <button
            type="button"
            onClick={startNewCustomer}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
          >
            <Plus className="h-4 w-4" /> Yeni Müşteri
          </button>
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Customer List */}
        <div className="xl:col-span-4 rounded-2xl border border-slate-200/80 bg-white shadow-xs flex flex-col overflow-hidden max-h-[calc(100vh-11rem)]">
          <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50/40 px-5 py-3.5">
            <span className="text-sm font-semibold text-emerald-950">
              Müşteri Listesi ({filtered.length.toLocaleString("tr-TR")})
            </span>
            {filter && (
              <button
                type="button"
                onClick={() => {
                  setFilter("");
                  setPage(1);
                }}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Temizle
              </button>
            )}
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {paginatedCustomers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Arama kriterine uygun müşteri bulunamadı.
              </div>
            ) : (
              paginatedCustomers.map((c) => {
                const openBal = balanceByCustomer.get(c.id) || 0;
                const isSelected = selectedId === c.id && !isNewMode;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectCustomer(c)}
                    className={`w-full px-5 py-3.5 text-left transition-colors ${
                      isSelected
                        ? "bg-emerald-50/80 border-l-4 border-l-emerald-600"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {c.fullName}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                          {(c.mobile || c.phone) && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3 text-slate-400" />
                              {c.mobile || c.phone}
                            </span>
                          )}
                          {c.aboneNo && (
                            <span className="font-mono text-slate-500">Abone: {c.aboneNo}</span>
                          )}
                        </div>
                        {c.neighborhood && (
                          <div className="mt-0.5 truncate text-xs text-slate-400">
                            {c.neighborhood}
                          </div>
                        )}
                      </div>
                      {openBal > 0 && (
                        <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200/80">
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
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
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

        {/* Right Detail / Edit Card + Tabs */}
        <div className="xl:col-span-8 space-y-5">
          {/* Customer Info Card */}
          <form
            onSubmit={saveCustomer}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="-mx-5 -mt-5 sm:-mx-6 sm:-mt-6 flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-emerald-100/90 bg-gradient-to-r from-emerald-50/85 via-sky-50/55 to-white px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-xs">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#0f294a]">
                    {isNewMode || !selectedId
                      ? "Yeni Müşteri Kartı"
                      : form.fullName || "Müşteri Detayı"}
                  </h2>
                  <p className="text-xs font-medium text-emerald-700/90">
                    {selectedId
                      ? `Müşteri Kodu: ${form.code || "-"}`
                      : "Temel bilgileri doldurup kaydedin"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {selectedId && (
                  <button
                    type="button"
                    onClick={deleteCustomer}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" /> Sil
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                >
                  <Save className="h-4 w-4" /> {saving ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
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
                  className={`${inputCls} max-w-[180px] font-mono tracking-wide`}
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
                  className={`${inputCls} max-w-[180px] font-mono tracking-wide`}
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
                  className={`${inputCls} max-w-[165px] font-mono tracking-wide`}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" /> Açık Adres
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
          </form>

          {/* Bottom 3 Clean Tabs (only when an existing customer is selected) */}
          {selectedCustomer && !isNewMode && (
            <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 pt-4">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab("satislar")}
                    className={`inline-flex items-center gap-2 border-b-2 px-4 pb-3 text-sm font-semibold transition-colors ${
                      activeTab === "satislar"
                        ? "border-emerald-600 text-emerald-700"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Briefcase className="h-4 w-4" />
                    İşleri &amp; Satışları ({customerSales.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("cari")}
                    className={`inline-flex items-center gap-2 border-b-2 px-4 pb-3 text-sm font-semibold transition-colors ${
                      activeTab === "cari"
                        ? "border-emerald-600 text-emerald-700"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Wallet className="h-4 w-4" />
                    Cari &amp; Tahsilat
                    {customerTotals.remaining > 0 && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                        {formatMoney(customerTotals.remaining)}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("adresler")}
                    className={`inline-flex items-center gap-2 border-b-2 px-4 pb-3 text-sm font-semibold transition-colors ${
                      activeTab === "adresler"
                        ? "border-emerald-600 text-emerald-700"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <MapPin className="h-4 w-4" />
                    Adresler ({customerAddresses.length})
                  </button>
                </div>

                <div className="pb-3 flex flex-wrap items-center gap-2">
                  {activeTab === "satislar" ? (
                    <>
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
                          w.document.write(`<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Müşteri İşleri - ${esc(selectedCustomer.fullName)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;font-size:12px}h1{font-size:17px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}.tot{margin-top:14px;text-align:right;font-size:13px}@page{size:A4 landscape;margin:10mm}@media print{body{padding:0}}</style></head><body><h1>Boğaziçi Doğalgaz — Müşteri İşleri & Satışları</h1><div><b>Müşteri:</b> ${esc(selectedCustomer.fullName)} (${esc(selectedCustomer.code)}) &nbsp;|&nbsp; <b>Tel:</b> ${esc(selectedCustomer.mobile || selectedCustomer.isTel || "-")} &nbsp;|&nbsp; <b>T.C.:</b> ${esc(selectedCustomer.tcKimlikNo || "-")}</div><table><thead><tr><th>İş No</th><th>Tarih</th><th>Kod</th><th>Aşama</th><th>Usta</th><th style="text-align:right">Tutar</th><th style="text-align:right">Ödenen</th><th style="text-align:right">Kalan</th></tr></thead><tbody>${rowsHtml}</tbody></table><div class="tot">Toplam Tutar: <b>${esc(formatMoney(customerTotals.total))}</b> &nbsp;|&nbsp; Ödenen: <b>${esc(formatMoney(customerTotals.paid))}</b> &nbsp;|&nbsp; Kalan: <b>${esc(formatMoney(customerTotals.remaining))}</b></div></body></html>`);
                          w.document.close();
                          w.focus();
                          w.print();
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <Printer className="h-3.5 w-3.5" /> Yazdır
                      </button>
                      <Link
                        href={`/satislar?yeni=1&customerId=${selectedCustomer.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" /> Yeni İş Başlat
                      </Link>
                    </>
                  ) : activeTab === "cari" ? (
                    <>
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
                            customerVouchers.length === 0
                              ? `<tr><td colspan="6" style="text-align:center;color:#64748b">Kayıtlı tahsilat / cari hareketi bulunmuyor.</td></tr>`
                              : customerVouchers
                                  .map(
                                    (v) => `<tr>
                                      <td>${esc(formatDateTR(v.fisTarihi))}</td>
                                      <td>${esc(v.fisNo || "-")}</td>
                                      <td>${esc(v.fisTuru || "-")}</td>
                                      <td>${esc(v.odemeCinsi || "-")}</td>
                                      <td>${esc(v.aciklama || "-")}</td>
                                      <td style="text-align:right"><b>${esc(formatMoney(v.toplamTutar || v.tutar || 0))}</b></td>
                                    </tr>`
                                  )
                                  .join("");
                          const w = window.open("", "_blank", "width=950,height=700");
                          if (!w) {
                            window.print();
                            return;
                          }
                          w.document.write(`<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Cari & Tahsilat - ${esc(selectedCustomer.fullName)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;font-size:12px}h1{font-size:17px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}.tot{margin-top:14px;text-align:right;font-size:13px}@media print{body{padding:0}}</style></head><body><h1>Boğaziçi Doğalgaz — Müşteri Cari & Tahsilat Dökümü</h1><div><b>Müşteri:</b> ${esc(selectedCustomer.fullName)} (${esc(selectedCustomer.code)}) &nbsp;|&nbsp; <b>Tel:</b> ${esc(selectedCustomer.mobile || selectedCustomer.isTel || "-")} &nbsp;|&nbsp; <b>T.C.:</b> ${esc(selectedCustomer.tcKimlikNo || "-")}</div><table><thead><tr><th>Tarih</th><th>Fiş No</th><th>İşlem</th><th>Ödeme Cinsi</th><th>Açıklama</th><th style="text-align:right">Tutar</th></tr></thead><tbody>${rowsHtml}</tbody></table><div class="tot">Toplam Borç: <b>${esc(formatMoney(customerTotals.total))}</b> &nbsp;|&nbsp; Tahsil Edilen: <b>${esc(formatMoney(customerTotals.paid))}</b> &nbsp;|&nbsp; Kalan Bakiye: <b>${esc(formatMoney(customerTotals.remaining))}</b></div></body></html>`);
                          w.document.close();
                          w.focus();
                          w.print();
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <Printer className="h-3.5 w-3.5" /> Yazdır
                      </button>
                      <button
                        type="button"
                        onClick={() => openCollectionModal()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                      >
                        <Wallet className="h-3.5 w-3.5" /> Tahsilat Al
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAddressForm((v) => !v)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" /> {showAddressForm ? "Formu Kapat" : "Yeni Adres Ekle"}
                    </button>
                  )}
                </div>
              </div>

              <div className="p-5 sm:p-6">
                {/* TAB 1: İŞLERİ & SATIŞLARI */}
                {activeTab === "satislar" && (
                  <>
                    {customerSales.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
                        <p className="text-sm text-slate-500">
                          Bu müşteriye ait henüz bir iş veya satış kaydı bulunmuyor.
                        </p>
                        <Link
                          href={`/satislar?yeni=1&customerId=${selectedCustomer.id}`}
                          className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                          <Plus className="h-4 w-4" /> İlk İşi Başlat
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
                )}

                {/* TAB 2: CARİ & TAHSİLAT */}
                {activeTab === "cari" && (
                  <div className="space-y-5">
                    {/* Balance Summary Strip */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                        <div className="text-xs font-medium text-slate-500">Toplam İş Tutarı</div>
                        <div className="mt-1 text-lg font-bold text-slate-900">
                          {formatMoney(customerTotals.total)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-4">
                        <div className="text-xs font-medium text-emerald-700">Tahsil Edilen</div>
                        <div className="mt-1 text-lg font-bold text-emerald-700">
                          {formatMoney(customerTotals.paid)}
                        </div>
                      </div>
                      <div
                        className={`rounded-xl border p-4 ${
                          customerTotals.remaining > 0
                            ? "border-amber-200 bg-amber-50/60"
                            : "border-slate-200/80 bg-slate-50/70"
                        }`}
                      >
                        <div
                          className={`text-xs font-medium ${
                            customerTotals.remaining > 0 ? "text-amber-800" : "text-slate-500"
                          }`}
                        >
                          Açık Bakiye
                        </div>
                        <div
                          className={`mt-1 text-lg font-bold ${
                            customerTotals.remaining > 0 ? "text-amber-700" : "text-slate-700"
                          }`}
                        >
                          {formatMoney(customerTotals.remaining)}
                        </div>
                      </div>
                    </div>

                    {/* Recent Customer Vouchers */}
                    <div>
                      <h3 className="mb-3 text-sm font-semibold text-slate-800">
                        Tahsilat &amp; Cari Hareketleri ({customerVouchers.length})
                      </h3>
                      {customerVouchers.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
                          Bu müşteriye ait henüz kayıtlı bir tahsilat hareketi yok.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead>
                              <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400">
                                <th className="pb-2.5 pr-4">Tarih</th>
                                <th className="pb-2.5 pr-4">İşlem</th>
                                <th className="pb-2.5 pr-4">Ödeme Cinsi</th>
                                <th className="pb-2.5 pr-4">Açıklama</th>
                                <th className="pb-2.5 text-right">Tutar</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {customerVouchers.map((v) => (
                                <tr key={v.id} className="hover:bg-slate-50/80">
                                  <td className="py-2.5 pr-4 text-slate-600 whitespace-nowrap">
                                    {formatDateTR(v.fisTarihi)}
                                  </td>
                                  <td className="py-2.5 pr-4">
                                    <span
                                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                        (v.fisTuru || "").toLocaleLowerCase("tr-TR").includes("borç")
                                          ? "bg-amber-50 text-amber-700"
                                          : "bg-emerald-50 text-emerald-700"
                                      }`}
                                    >
                                      {v.fisTuru}
                                    </span>
                                  </td>
                                  <td className="py-2.5 pr-4 text-slate-600 whitespace-nowrap">
                                    {v.odemeCinsi || "-"}
                                  </td>
                                  <td className="py-2.5 pr-4 text-slate-700">
                                    {v.aciklama || "-"}
                                    {v.satisNo && (
                                      <Link
                                        href={`/satislar?ara=${encodeURIComponent(v.satisNo)}`}
                                        className="ml-2 inline-flex rounded bg-blue-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-blue-700 hover:bg-blue-100"
                                      >
                                        {v.satisNo}
                                      </Link>
                                    )}
                                  </td>
                                  <td
                                    className={`py-2.5 text-right font-semibold whitespace-nowrap ${
                                      (v.fisTuru || "").toLocaleLowerCase("tr-TR").includes("borç")
                                        ? "text-amber-700"
                                        : "text-emerald-700"
                                    }`}
                                  >
                                    {formatMoney(v.toplamTutar || v.tutar || 0)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: ADRESLER */}
                {activeTab === "adresler" && (
                  <div className="space-y-5">
                    {showAddressForm && (
                      <form
                        onSubmit={handleAddAddress}
                        className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-[#0f294a]">
                            Yeni Adres Kaydı
                          </h3>
                          <button
                            type="button"
                            onClick={() => setShowAddressForm(false)}
                            aria-label="Adres formunu kapat"
                            className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Adres Tipi
                            </label>
                            <select
                              value={addressForm.adresTipi}
                              onChange={(e) =>
                                setAddressForm({ ...addressForm, adresTipi: e.target.value })
                              }
                              className={inputCls}
                            >
                              {ADDRESS_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Abone No
                            </label>
                            <input
                              value={addressForm.aboneNo}
                              onChange={(e) =>
                                setAddressForm({ ...addressForm, aboneNo: e.target.value })
                              }
                              placeholder="SİDAŞ / Abone No"
                              className={`${inputCls} font-mono`}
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
                              value={addressForm.telefon}
                              onChange={(e) =>
                                setAddressForm({
                                  ...addressForm,
                                  telefon: formatPhoneTR(e.target.value),
                                })
                              }
                              placeholder="0533 123 45 56"
                              className={`${inputCls} font-mono`}
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Mahalle
                            </label>
                            <input
                              value={addressForm.mahalle}
                              onChange={(e) =>
                                setAddressForm({ ...addressForm, mahalle: e.target.value })
                              }
                              placeholder="Örn: İstasyon Mah."
                              className={inputCls}
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Cadde / Sokak
                            </label>
                            <input
                              value={addressForm.caddeSokak}
                              onChange={(e) =>
                                setAddressForm({ ...addressForm, caddeSokak: e.target.value })
                              }
                              placeholder="Örn: Atatürk Cad. 12. Sokak"
                              className={inputCls}
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Apartman
                            </label>
                            <input
                              value={addressForm.apartman}
                              onChange={(e) =>
                                setAddressForm({ ...addressForm, apartman: e.target.value })
                              }
                              placeholder="Örn: Yıldız Apt."
                              className={inputCls}
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Kapı / Daire No
                            </label>
                            <input
                              value={addressForm.kapiDaireNo}
                              onChange={(e) =>
                                setAddressForm({ ...addressForm, kapiDaireNo: e.target.value })
                              }
                              placeholder="Örn: No: 14 / D: 5"
                              className={inputCls}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-600">
                                İlçe
                              </label>
                              <input
                                value={addressForm.ilce}
                                onChange={(e) =>
                                  setAddressForm({ ...addressForm, ilce: e.target.value })
                                }
                                placeholder="Merkez"
                                className={inputCls}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-600">
                                İl
                              </label>
                              <input
                                value={addressForm.il}
                                onChange={(e) =>
                                  setAddressForm({ ...addressForm, il: e.target.value })
                                }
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
                              setShowAddressForm(false);
                              setAddressForm(EMPTY_ADDRESS_FORM);
                            }}
                            className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            Vazgeç
                          </button>
                          <button
                            type="submit"
                            disabled={addressSaving}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {addressSaving ? "Kaydediliyor..." : "Adresi Kaydet"}
                          </button>
                        </div>
                      </form>
                    )}

                    {customerAddresses.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
                        <p className="text-sm text-slate-500">
                          Bu müşteriye ait kayıtlı ek adres bulunmuyor.
                        </p>
                        {!showAddressForm && (
                          <button
                            type="button"
                            onClick={() => setShowAddressForm(true)}
                            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
                          >
                            <Plus className="h-4 w-4" /> İlk Adresi Ekle
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {customerAddresses.map((addr) => {
                          const streetLine = [addr.cadde, addr.sokak].filter(Boolean).join(" ");
                          const doorLine = [addr.kapiNo, addr.daireNo].filter(Boolean).join(" / ");
                          const cityLine = [addr.ilce, addr.il].filter(Boolean).join(" / ");
                          return (
                            <div
                              key={addr.id}
                              className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 hover:border-emerald-200 transition-colors"
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                                      <MapPin className="h-3 w-3" />
                                      {addr.adresTipi || "Adres"}
                                    </span>
                                    {addr.aboneNo && (
                                      <span className="rounded-full bg-slate-200/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                        Abone: {addr.aboneNo}
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    aria-label="Adresi sil"
                                    onClick={() => handleDeleteAddress(addr)}
                                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 transition-colors"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>

                                <div className="text-sm font-semibold text-slate-900">
                                  {[addr.mahalle, streetLine].filter(Boolean).join(", ") || "-"}
                                </div>
                                {(addr.apartman || doorLine) && (
                                  <div className="text-xs text-slate-600">
                                    {[addr.apartman, doorLine].filter(Boolean).join(" • ")}
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500">
                                  {cityLine && <span>{cityLine}</span>}
                                  {addr.telefon && (
                                    <span className="inline-flex items-center gap-1">
                                      <Phone className="h-3 w-3 text-slate-400" />
                                      {addr.telefon}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Collection ("Tahsilat Al") Modal */}
      {collectionOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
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
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Wallet className="h-4 w-4" />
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
