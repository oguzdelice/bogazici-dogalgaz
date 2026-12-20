"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Search, X } from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import type {
  AccountItem,
  AccountVoucher,
  StockItem,
  StockVoucher,
} from "@/types/gaspro";

type MainTab = "kartlar" | "rapor" | "fisler";
type ModalMode = "product" | "movement";
type MovementType = "Stok GİRİŞ Fişi" | "Stok ÇIKIŞ Fişi";
type ReportDirectionFilter = "all" | "giris" | "cikis";

interface ProductFormState {
  id: number | null;
  code: string;
  name: string;
  group1: string;
  unit: string;
  quantity: number;
  criticalQty: number;
  sonAlisFiyati: number;
  unitPrice: number;
}

interface MovementFormState {
  fisTipi: MovementType;
  stockId: string;
  miktar: number;
  birimFiyat: number;
  tarih: string;
  firmaMusteri: string;
  faturaNo: string;
  kdvOrani: number;
  cariIsle: boolean;
  aciklama: string;
}

interface FlattenedMovementRow {
  rowKey: string;
  voucherId: number;
  voucher: StockVoucher;
  tarih: string;
  fisNo: string;
  fisTipi: string;
  direction: "giris" | "cikis";
  stokKodu: string;
  stokAdi: string;
  firmaMusteri: string;
  miktar: number;
  birimFiyat: number;
  toplamTutar: number;
}

const PAGE_SIZE = 50;

const EMPTY_PRODUCT: ProductFormState = {
  id: null,
  code: "",
  name: "",
  group1: "Kombiler",
  unit: "ADET",
  quantity: 0,
  criticalQty: 5,
  sonAlisFiyati: 0,
  unitPrice: 0,
};

const UNIT_OPTIONS = ["ADET", "METRE", "TAKIM", "KUTU", "KG", "PAKET"];

function formatDateTR(val?: string): string {
  if (!val) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return val;
}

function formatMoney(val: number): string {
  return `${Math.round(val).toLocaleString("tr-TR")} ₺`;
}

function formatVoucherNo(v: StockVoucher): string {
  const fisNo = (v as StockVoucher & { fisNo?: string }).fisNo;
  if (fisNo && fisNo.trim()) return fisNo.trim();
  if (v.faturaNo && v.faturaNo.trim()) return v.faturaNo.trim();
  if (v.irsaliyeNo && v.irsaliyeNo.trim()) return v.irsaliyeNo.trim();
  if (v.siparisNo && v.siparisNo.trim()) return v.siparisNo.trim();
  return `SF-${String(v.id).padStart(4, "0")}`;
}

function nextStockVoucherNo(vouchers: StockVoucher[], isEntry: boolean): string {
  const prefix = isEntry ? "SG" : "SC";
  const year = new Date().getFullYear();
  let maxNum = 0;
  for (const v of vouchers) {
    const raw =
      (v as StockVoucher & { fisNo?: string }).fisNo ||
      v.faturaNo ||
      v.irsaliyeNo ||
      "";
    const m = /^(?:SF|SG|SC)-\d{4}-(\d+)$/.exec(raw.trim());
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
    if (Number.isFinite(v.id) && v.id > maxNum) {
      maxNum = v.id;
    }
  }
  return `${prefix}-${year}-${String(maxNum + 1).padStart(4, "0")}`;
}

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

function nextAccountVoucherNo(vouchers: AccountVoucher[]): string {
  const year = new Date().getFullYear();
  let maxNum = 0;
  for (const v of vouchers) {
    const m = /^[A-Z]+-\d{4}-(\d+)$/.exec((v.fisNo || "").trim());
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `ALF-${year}-${String(maxNum + 1).padStart(3, "0")}`;
}

function getVoucherDirection(fisTipi?: string): "giris" | "cikis" {
  const lower = (fisTipi || "").toLocaleLowerCase("tr-TR");
  if (
    lower.includes("çıkış") ||
    lower.includes("cikis") ||
    lower.includes("karşı depoya")
  ) {
    return "cikis";
  }
  return "giris";
}

function getVoucherParty(v: StockVoucher): string {
  if (v.firmaAdi && v.firmaAdi.trim()) return v.firmaAdi.trim();
  if (v.musteriAdi && v.musteriAdi.trim()) return v.musteriAdi.trim();
  return "-";
}

function resolveTabParam(tabParam: string | null): MainTab {
  if (tabParam === "fisler" || tabParam === "fis") return "fisler";
  if (tabParam === "rapor" || tabParam === "hareket") return "rapor";
  return "kartlar";
}

function nextStockCode(codes: string[]): string {
  let maxNum = 100;
  for (const code of codes) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `STK-${maxNum + 1}`;
}

function StoklarContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tabParam = searchParams.get("sekme") || searchParams.get("tab");
  const araParam = searchParams.get("ara") || "";
  const yeniParam = searchParams.get("yeni");

  const { data, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();
  const stocks = useMemo(() => data?.stocks || [], [data?.stocks]);
  const allVouchers = useMemo(() => data?.stockVouchers || [], [data?.stockVouchers]);
  const companies = useMemo(() => data?.companies || [], [data?.companies]);
  const customers = useMemo(() => data?.customers || [], [data?.customers]);
  const accounts = useMemo(() => data?.accounts || [], [data?.accounts]);
  const accountVouchers = useMemo(() => data?.accountVouchers || [], [data?.accountVouchers]);

  const [activeTab, setActiveTab] = useState<MainTab>(() => resolveTabParam(tabParam));
  const [search, setSearch] = useState(araParam);
  const [stockPage, setStockPage] = useState(1);
  const [voucherPage, setVoucherPage] = useState(1);

  // Stock Movement Report filters & pagination
  const [reportStartDate, setReportStartDate] = useState("");
  const [reportEndDate, setReportEndDate] = useState("");
  const [reportSearch, setReportSearch] = useState("");
  const [reportType, setReportType] = useState<ReportDirectionFilter>("all");
  const [reportPage, setReportPage] = useState(1);

  // Unified Modal state (Product Create/Edit OR Stock Entry/Exit)
  const [modalOpen, setModalOpen] = useState(tabParam === "fis" || yeniParam === "1");
  const [modalMode, setModalMode] = useState<ModalMode>(tabParam === "fis" ? "movement" : "product");
  const [saving, setSaving] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT);
  const [movementForm, setMovementForm] = useState<MovementFormState>({
    fisTipi: "Stok GİRİŞ Fişi",
    stockId: "",
    miktar: 1,
    birimFiyat: 0,
    tarih: new Date().toISOString().slice(0, 10),
    firmaMusteri: "",
    faturaNo: "",
    kdvOrani: 0,
    cariIsle: true,
    aciklama: "",
  });

  // Stock Voucher Detail Modal state
  const [detailVoucher, setDetailVoucher] = useState<StockVoucher | null>(null);

  // Sync URL ?sekme= / ?tab= cleanly without setState-in-effect
  const [prevTabParam, setPrevTabParam] = useState(tabParam);
  if (prevTabParam !== tabParam) {
    setPrevTabParam(tabParam);
    setActiveTab(resolveTabParam(tabParam));
    if (tabParam === "fis") {
      setModalMode("movement");
      setModalOpen(true);
      setDetailVoucher(null);
    } else {
      setModalOpen(false);
      setDetailVoucher(null);
    }
  }

  // Sync URL ?yeni=1 (Yeni Stok Kartı) during render
  const [prevYeniParam, setPrevYeniParam] = useState(yeniParam);
  if (prevYeniParam !== yeniParam) {
    setPrevYeniParam(yeniParam);
    if (yeniParam === "1") {
      setProductForm({ ...EMPTY_PRODUCT, code: nextStockCode(stocks.map((s) => s.code)) });
      setModalMode("product");
      setModalOpen(true);
      setDetailVoucher(null);
    } else if (tabParam !== "fis") {
      setModalOpen(false);
    }
  }

  // Sync URL ?ara= (raporlardan gelen stok kodu araması) during render
  const [prevAraParam, setPrevAraParam] = useState(araParam);
  if (prevAraParam !== araParam) {
    setPrevAraParam(araParam);
    setSearch(araParam);
    setStockPage(1);
    if (araParam) {
      setActiveTab("kartlar");
      setModalOpen(false);
      setDetailVoucher(null);
    }
  }

  const selectMainTab = useCallback(
    (nextTab: MainTab) => {
      setActiveTab(nextTab);
      setModalOpen(false);
      setDetailVoucher(null);
      const sp = new URLSearchParams(searchParams.toString());
      sp.delete("tab");
      sp.delete("yeni");
      if (nextTab === "kartlar") {
        sp.delete("sekme");
      } else if (nextTab === "rapor") {
        sp.set("sekme", "hareket");
      } else {
        sp.set("sekme", "fisler");
      }
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [searchParams, router, pathname]
  );

  const closeMainModal = useCallback(() => {
    setModalOpen(false);
    const curSekme = searchParams.get("sekme") || searchParams.get("tab");
    if (curSekme === "fis" || searchParams.has("yeni")) {
      const sp = new URLSearchParams(searchParams.toString());
      sp.delete("yeni");
      sp.delete("tab");
      if (curSekme === "fis") sp.set("sekme", "fisler");
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
  }, [searchParams, router, pathname]);

  // Close open modals on Escape key
  useEffect(() => {
    if (!modalOpen && !detailVoucher) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (detailVoucher) {
          setDetailVoucher(null);
        } else if (modalOpen) {
          closeMainModal();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, detailVoucher, closeMainModal]);

  const groupSuggestions = useMemo(() => {
    const set = new Set<string>([
      "Kombiler",
      "Radyatörler",
      "Borular & Ek Parçalar",
      "Sayaç & Vana",
      "Diğer",
    ]);
    for (const s of stocks) {
      if (s.group1 && s.group1.trim()) set.add(s.group1.trim());
    }
    return Array.from(set);
  }, [stocks]);

  // TAB 1: Stok Kartları — stokta olanlar üstte, stokta olmayanlar altta
  const filteredStocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stocks
      .filter((s) => {
        if (!q) return true;
        return (
          (s.code || "").toLowerCase().includes(q) ||
          (s.name || "").toLowerCase().includes(q) ||
          (s.group1 || "").toLowerCase().includes(q) ||
          (s.unit || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aInStock = (a.quantity || 0) > 0 ? 1 : 0;
        const bInStock = (b.quantity || 0) > 0 ? 1 : 0;
        if (aInStock !== bInStock) return bInStock - aInStock;
        return (b.quantity || 0) - (a.quantity || 0);
      });
  }, [stocks, search]);

  const stockTotalPages = Math.max(1, Math.ceil(filteredStocks.length / PAGE_SIZE));
  const currentStockPage = Math.min(stockPage, stockTotalPages);
  const paginatedStocks = useMemo(
    () =>
      filteredStocks.slice(
        (currentStockPage - 1) * PAGE_SIZE,
        currentStockPage * PAGE_SIZE
      ),
    [filteredStocks, currentStockPage]
  );

  // TAB 2: Stok Hareket Raporu (Flattened voucher lines)
  const flattenedReportRows = useMemo<FlattenedMovementRow[]>(() => {
    const rows: FlattenedMovementRow[] = [];
    for (const v of allVouchers) {
      const direction = getVoucherDirection(v.fisTipi);
      const fisNo = formatVoucherNo(v);
      const firmaMusteri = getVoucherParty(v);
      const tarih = (v.tarih || "").slice(0, 10);

      if (v.lines && v.lines.length > 0) {
        v.lines.forEach((line, idx) => {
          const miktar = Number(line.miktar) || 0;
          const birimFiyat = Number(line.birimFiyat) || 0;
          const toplamTutar =
            Number(line.toplamTutar ?? line.tutar) || Math.round(miktar * birimFiyat);
          rows.push({
            rowKey: `${v.id}-${line.id ?? idx}-${idx}`,
            voucherId: v.id,
            voucher: v,
            tarih,
            fisNo,
            fisTipi: v.fisTipi,
            direction,
            stokKodu: line.stokKodu || "-",
            stokAdi: line.stokAdi || v.aciklama || "-",
            firmaMusteri,
            miktar,
            birimFiyat,
            toplamTutar,
          });
        });
      } else {
        const toplamTutar = Number(v.genelToplam || v.tutar || 0);
        rows.push({
          rowKey: `${v.id}-header`,
          voucherId: v.id,
          voucher: v,
          tarih,
          fisNo,
          fisTipi: v.fisTipi,
          direction,
          stokKodu: "-",
          stokAdi: v.aciklama || v.fisTipi || "-",
          firmaMusteri,
          miktar: 0,
          birimFiyat: toplamTutar,
          toplamTutar,
        });
      }
    }
    return rows.sort(
      (a, b) => (b.tarih || "").localeCompare(a.tarih || "") || b.voucherId - a.voucherId
    );
  }, [allVouchers]);

  const filteredReportRows = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return flattenedReportRows.filter((row) => {
      if (reportType !== "all" && row.direction !== reportType) return false;
      if (reportStartDate && row.tarih && row.tarih < reportStartDate) return false;
      if (reportEndDate && row.tarih && row.tarih > reportEndDate) return false;
      if (!q) return true;
      return (
        row.stokKodu.toLowerCase().includes(q) ||
        row.stokAdi.toLowerCase().includes(q) ||
        row.fisNo.toLowerCase().includes(q) ||
        row.firmaMusteri.toLowerCase().includes(q)
      );
    });
  }, [flattenedReportRows, reportType, reportStartDate, reportEndDate, reportSearch]);

  const reportTotalPages = Math.max(1, Math.ceil(filteredReportRows.length / PAGE_SIZE));
  const currentReportPage = Math.min(reportPage, reportTotalPages);
  const paginatedReportRows = useMemo(
    () =>
      filteredReportRows.slice(
        (currentReportPage - 1) * PAGE_SIZE,
        currentReportPage * PAGE_SIZE
      ),
    [filteredReportRows, currentReportPage]
  );

  // TAB 3: Stok Fişi Listesi (All vouchers, newest first)
  const vouchers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allVouchers
      .filter((v) => {
        if (!q) return true;
        const fisNo = formatVoucherNo(v).toLowerCase();
        const party = getVoucherParty(v).toLowerCase();
        const lineText = (v.lines || [])
          .map((l) => `${l.stokKodu} ${l.stokAdi}`)
          .join(" ")
          .toLowerCase();
        return (
          fisNo.includes(q) ||
          party.includes(q) ||
          lineText.includes(q) ||
          (v.aciklama || "").toLowerCase().includes(q) ||
          (v.fisTipi || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.tarih || "").localeCompare(a.tarih || "") || b.id - a.id);
  }, [allVouchers, search]);

  const voucherTotalPages = Math.max(1, Math.ceil(vouchers.length / PAGE_SIZE));
  const currentVoucherPage = Math.min(voucherPage, voucherTotalPages);
  const paginatedVouchers = useMemo(
    () =>
      vouchers.slice(
        (currentVoucherPage - 1) * PAGE_SIZE,
        currentVoucherPage * PAGE_SIZE
      ),
    [vouchers, currentVoucherPage]
  );

  const selectedMovementStock = useMemo(
    () => stocks.find((s) => String(s.id) === movementForm.stockId) || null,
    [stocks, movementForm.stockId]
  );

  const openNewProductModal = () => {
    setProductForm({
      ...EMPTY_PRODUCT,
      code: nextStockCode(stocks.map((s) => s.code)),
    });
    setModalMode("product");
    setModalOpen(true);
  };

  const openEditProductModal = (s: StockItem) => {
    setProductForm({
      id: s.id,
      code: s.code || "",
      name: s.name || "",
      group1: s.group1 || "",
      unit: s.unit || "ADET",
      quantity: s.quantity || 0,
      criticalQty: s.criticalQty ?? 5,
      sonAlisFiyati: s.sonAlisFiyati ?? s.ortalamaAlisFiyati ?? 0,
      unitPrice: s.unitPrice || 0,
    });
    setModalMode("product");
    setModalOpen(true);
  };

  const openMovementModal = (type: MovementType = "Stok GİRİŞ Fişi", stock?: StockItem) => {
    const target = stock || stocks[0];
    const defaultPrice = target
      ? type === "Stok GİRİŞ Fişi"
        ? target.sonAlisFiyati || target.unitPrice || 0
        : target.unitPrice || 0
      : 0;

    setMovementForm({
      fisTipi: type,
      stockId: target ? String(target.id) : "",
      miktar: 1,
      birimFiyat: defaultPrice,
      tarih: new Date().toISOString().slice(0, 10),
      firmaMusteri: "",
      faturaNo: "",
      kdvOrani: 0,
      cariIsle: true,
      aciklama: "",
    });
    setModalMode("movement");
    setModalOpen(true);
  };

  const handleMovementStockChange = (nextStockId: string, nextType?: MovementType) => {
    const type = nextType || movementForm.fisTipi;
    const target = stocks.find((s) => String(s.id) === nextStockId);
    const nextPrice = target
      ? type === "Stok GİRİŞ Fişi"
        ? target.sonAlisFiyati || target.unitPrice || 0
        : target.unitPrice || 0
      : 0;
    setMovementForm((prev) => ({
      ...prev,
      fisTipi: type,
      stockId: nextStockId,
      birimFiyat: nextPrice,
    }));
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      showToast("Ürün adı zorunludur.");
      return;
    }
    setSaving(true);
    try {
      const code = productForm.code.trim() || nextStockCode(stocks.map((s) => s.code));
      const isEdit = productForm.id !== null;
      const payload = isEdit
        ? {
            id: productForm.id,
            code,
            name: productForm.name.trim(),
            group1: productForm.group1.trim() || "Genel",
            unit: productForm.unit.trim() || "ADET",
            quantity: Number(productForm.quantity) || 0,
            criticalQty: Number(productForm.criticalQty) || 0,
            sonAlisFiyati: Number(productForm.sonAlisFiyati) || 0,
            unitPrice: Number(productForm.unitPrice) || 0,
          }
        : {
            aktif: true,
            code,
            name: productForm.name.trim(),
            group1: productForm.group1.trim() || "Genel",
            unit: productForm.unit.trim() || "ADET",
            manufacturer: "",
            serialTracked: false,
            quantity: Number(productForm.quantity) || 0,
            criticalQty: Number(productForm.criticalQty) || 0,
            sonAlisFiyati: Number(productForm.sonAlisFiyati) || 0,
            unitPrice: Number(productForm.unitPrice) || 0,
            currency: "TRY",
          };

      const res = await fetch("/api/gaspro/stocks", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Ürün kaydedilemedi");

      await refresh();
      closeMainModal();
      showToast(isEdit ? "Stok kartı güncellendi." : "Yeni stok kartı tanımlandı.");
    } catch {
      showToast("Ürün kaydedilirken bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const saveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMovementStock) {
      showToast("Lütfen bir ürün seçin.");
      return;
    }
    const qty = Number(movementForm.miktar);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast("Miktar 0'dan büyük olmalıdır.");
      return;
    }

    const isEntry = movementForm.fisTipi === "Stok GİRİŞ Fişi";
    const currentQty = selectedMovementStock.quantity || 0;
    if (!isEntry) {
      if (currentQty <= 0) {
        showToast("Bu ürün stokta yok! Stok çıkışı yapılamaz.");
        return;
      }
      if (qty > currentQty) {
        showToast(`Yetersiz stok! Mevcut stok: ${currentQty} ${selectedMovementStock.unit}`);
        return;
      }
    }

    const unitPrice = Math.max(0, Number(movementForm.birimFiyat) || 0);
    const kdvOrani = Number(movementForm.kdvOrani) || 0;
    const tutar = Math.round(qty * unitPrice * 100) / 100;
    const kdvTutari = Math.round(tutar * (kdvOrani / 100) * 100) / 100;
    const genelToplam = Math.round((tutar + kdvTutari) * 100) / 100;
    const nextQty = isEntry ? currentQty + qty : Math.max(0, currentQty - qty);
    const party = movementForm.firmaMusteri.trim();
    const faturaNo = movementForm.faturaNo.trim();
    const fisNo = nextStockVoucherNo(allVouchers, isEntry);
    const shouldPostCari = isEntry && Boolean(party) && movementForm.cariIsle;

    setSaving(true);
    try {
      const voucherRes = await fetch("/api/gaspro/stockVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisNo,
          fisTipi: movementForm.fisTipi,
          depo: "Merkez Depo",
          tarih: movementForm.tarih,
          ...(faturaNo ? { faturaNo } : {}),
          kdvHesapla: kdvOrani > 0,
          cariIsle: shouldPostCari,
          ...(party ? (isEntry ? { firmaAdi: party } : { musteriAdi: party }) : {}),
          aciklama:
            movementForm.aciklama.trim() ||
            `${selectedMovementStock.name} (${qty} ${selectedMovementStock.unit})`,
          tutar,
          iskonto: 0,
          kdv: kdvTutari,
          genelToplam,
          lines: [
            {
              id: Date.now(),
              stokKodu: selectedMovementStock.code,
              stokAdi: selectedMovementStock.name,
              seriNo: "",
              miktar: qty,
              birimFiyat: unitPrice,
              iskontoOrani: 0,
              kdvOrani,
              tutar,
              kdvTutari,
              toplamTutar: genelToplam,
            },
          ],
        }),
      });
      if (!voucherRes.ok) throw new Error("Stok hareketi kaydedilemedi");

      const patchPayload: Record<string, unknown> = {
        id: selectedMovementStock.id,
        quantity: nextQty,
      };
      if (isEntry && unitPrice > 0) {
        patchPayload.sonAlisFiyati = unitPrice;
      }

      const stockRes = await fetch("/api/gaspro/stocks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patchPayload),
      });
      if (!stockRes.ok) throw new Error("Stok miktarı güncellenemedi");

      if (shouldPostCari && genelToplam > 0) {
        const partyNorm = party.toLocaleLowerCase("tr-TR");
        const matchedSupplierAcc = accounts.find(
          (a) =>
            a.type === "Firma/Usta" &&
            (a.name || "").trim().toLocaleLowerCase("tr-TR") === partyNorm
        );
        const supplierCode =
          matchedSupplierAcc?.code || nextFirmaAccountCode(accounts);

        if (matchedSupplierAcc) {
          await fetch("/api/gaspro/accounts", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: matchedSupplierAcc.id,
              credit:
                Math.round(
                  ((matchedSupplierAcc.credit || 0) + genelToplam) * 100
                ) / 100,
            }),
          });
        } else {
          await fetch("/api/gaspro/accounts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "Firma/Usta",
              code: supplierCode,
              name: party,
              debit: 0,
              credit: genelToplam,
              currency: "TRY",
              aktif: true,
            }),
          });
        }

        await fetch("/api/gaspro/accountVouchers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fisTuru: "Mal Alım Faturası",
            fisNo: nextAccountVoucherNo(accountVouchers),
            fisTarihi: movementForm.tarih || new Date().toISOString().slice(0, 10),
            belgeNo: faturaNo || fisNo,
            borcluHesapKodu: "153.01",
            borcluHesapAdi: "Ticari Mallar",
            alacakliHesapKodu: supplierCode,
            alacakliHesapAdi: party,
            firmaAdi: party,
            musteriAdi: "",
            odemeCinsi: "Vadeli",
            tutar,
            kdvTutari,
            toplamTutar: genelToplam,
            aciklama:
              movementForm.aciklama.trim() ||
              `${selectedMovementStock.name} (${qty} ${selectedMovementStock.unit}) - ${fisNo}`,
          }),
        });
      }

      await refresh();
      closeMainModal();
      if (!isEntry && nextQty <= 0) {
        showToast(`Dikkat: ${selectedMovementStock.name} stoğu tükendi!`);
      } else {
        showToast(
          `${selectedMovementStock.name}: ${isEntry ? "+" : "-"}${qty} ${selectedMovementStock.unit} işlendi (Yeni stok: ${nextQty}).`
        );
      }
    } catch {
      showToast("Stok hareketi kaydedilirken bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const deleteStock = (s: StockItem) => {
    confirmDelete(`"${s.name}" ürününü silmek istediğinize emin misiniz?`, async () => {
      try {
        const res = await fetch(`/api/gaspro/stocks?id=${s.id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Ürün silinemedi");
        await refresh();
        showToast("Ürün silindi.");
      } catch {
        showToast("Ürün silinirken bir hata oluştu.");
      }
    });
  };

  const deleteVoucher = (v: StockVoucher) => {
    confirmDelete(
      `${formatVoucherNo(v)} numaralı stok fişini silmek istediğinize emin misiniz?`,
      async () => {
        try {
          const direction = getVoucherDirection(v.fisTipi);
          const stockDeltas = new Map<number, { stock: StockItem; delta: number }>();

          for (const line of v.lines || []) {
            const lineQty = Number(line.miktar) || 0;
            if (lineQty <= 0) continue;
            const codeNorm = (line.stokKodu || "").trim();
            const nameNorm = (line.stokAdi || "").trim().toLocaleLowerCase("tr-TR");
            const matched =
              stocks.find((s) => codeNorm && s.code === codeNorm) ||
              stocks.find(
                (s) =>
                  nameNorm && s.name.trim().toLocaleLowerCase("tr-TR") === nameNorm
              );
            if (!matched) continue;
            const sign = direction === "giris" ? -1 : 1;
            const prev = stockDeltas.get(matched.id);
            stockDeltas.set(matched.id, {
              stock: matched,
              delta: (prev?.delta || 0) + sign * lineQty,
            });
          }

          for (const { stock, delta } of stockDeltas.values()) {
            const nextQty = Math.max(0, (stock.quantity || 0) + delta);
            const stockRes = await fetch("/api/gaspro/stocks", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: stock.id, quantity: nextQty }),
            });
            if (!stockRes.ok) throw new Error("Stok miktarı geri alınamadı");
          }

          const res = await fetch(`/api/gaspro/stockVouchers?id=${v.id}`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error("Fiş silinemedi");
          if (detailVoucher?.id === v.id) {
            setDetailVoucher(null);
          }
          await refresh();
          showToast("Stok fişi silindi ve stok miktarları güncellendi.");
        } catch {
          showToast("Stok fişi silinirken bir hata oluştu.");
        }
      }
    );
  };

  const exportReportCsv = () => {
    exportRowsToCsv(
      "bogazici-dogalgaz-stok-hareket-raporu",
      [
        "Tarih",
        "Fiş No",
        "Tip",
        "Ürün Kodu",
        "Ürün Adı",
        "Firma / Müşteri",
        "Miktar",
        "Birim Fiyat (₺)",
        "Toplam Tutar (₺)",
      ],
      filteredReportRows.map((row) => [
        formatDateTR(row.tarih),
        row.fisNo,
        row.direction === "giris" ? "Giriş" : "Çıkış",
        row.stokKodu,
        row.stokAdi,
        row.firmaMusteri,
        String(row.miktar),
        String(row.birimFiyat),
        String(row.toplamTutar),
      ])
    );
    showToast("Stok hareket raporu Excel (CSV) olarak indirildi.");
  };

  const exportVouchersCsv = () => {
    exportRowsToCsv(
      "bogazici-dogalgaz-stok-fisleri",
      ["Fiş No", "Tarih", "Tip", "Firma / Müşteri", "Satır Sayısı", "Genel Toplam (₺)", "Açıklama"],
      vouchers.map((v) => [
        formatVoucherNo(v),
        formatDateTR(v.tarih),
        getVoucherDirection(v.fisTipi) === "giris" ? "Giriş" : "Çıkış",
        getVoucherParty(v),
        String(v.lines?.length || 0),
        String(v.genelToplam || v.tutar || 0),
        v.aciklama || "",
      ])
    );
    showToast("Stok fişi listesi Excel (CSV) olarak indirildi.");
  };

  useEffect(() => {
    registerHandlers({
      onNew: () => openNewProductModal(),
      onExportCsv: () => {
        if (activeTab === "rapor") {
          exportReportCsv();
          return;
        }
        if (activeTab === "fisler") {
          exportVouchersCsv();
          return;
        }
        exportRowsToCsv(
          "bogazici-dogalgaz-stoklar",
          [
            "Kod",
            "Ürün Adı",
            "Grup",
            "Birim",
            "Mevcut Stok",
            "Kritik Stok",
            "Alış Fiyatı",
            "Satış Fiyatı",
          ],
          filteredStocks.map((s) => [
            s.code,
            s.name,
            s.group1 || "",
            s.unit || "ADET",
            String(s.quantity || 0),
            String(s.criticalQty || 0),
            String(s.sonAlisFiyati || s.ortalamaAlisFiyati || 0),
            String(s.unitPrice || 0),
          ])
        );
        showToast("Stok listesi Excel (CSV) olarak indirildi.");
      },
    });
    return () => registerHandlers({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, filteredStocks, filteredReportRows, vouchers, stocks.length]);

  const inputCls =
    "h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-colors";

  const isExitMovement = movementForm.fisTipi === "Stok ÇIKIŞ Fişi";
  const selectedCurrentQty = selectedMovementStock ? selectedMovementStock.quantity || 0 : 0;
  const requestedMovementQty = Number(movementForm.miktar) || 0;
  const isSelectedOutOfStock = Boolean(
    selectedMovementStock && isExitMovement && selectedCurrentQty <= 0
  );
  const isInsufficientStock = Boolean(
    selectedMovementStock &&
      isExitMovement &&
      selectedCurrentQty > 0 &&
      requestedMovementQty > selectedCurrentQty
  );

  const previewNewQty = selectedMovementStock
    ? movementForm.fisTipi === "Stok GİRİŞ Fişi"
      ? selectedCurrentQty + requestedMovementQty
      : Math.max(0, selectedCurrentQty - requestedMovementQty)
    : 0;

  const hasReportFilters = Boolean(
    reportStartDate || reportEndDate || reportSearch.trim() || reportType !== "all"
  );

  const showStokMain = !modalOpen && !detailVoucher;

  return (
    <div className="space-y-5">
      {showStokMain && (
        <>
      {/* Page Header */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 border-l-4 border-l-[#0f294a] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0f294a]">Stok &amp; Depo</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Stok kartı tanımı, giriş/çıkış fişleri ve hareket raporları
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewProductModal}
            className="inline-flex h-9 items-center rounded-md bg-[#0f294a] px-4 text-sm font-semibold text-white hover:bg-[#173a66] transition-colors"
          >
            + Stok Kartı Tanımı
          </button>
          <button
            type="button"
            onClick={() => openMovementModal("Stok GİRİŞ Fişi")}
            className="inline-flex h-9 items-center rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors"
          >
            + Stok Girişi
          </button>
          <button
            type="button"
            onClick={() => openMovementModal("Stok ÇIKIŞ Fişi")}
            className="inline-flex h-9 items-center rounded-md border border-rose-300 bg-rose-50 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
          >
            - Stok Çıkışı
          </button>
        </div>
      </div>

      {/* Main Content Card with 3 Tabs */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {/* Tabs & Contextual Search Bar */}
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => selectMainTab("kartlar")}
              className={`inline-flex items-center rounded-md px-3.5 py-2 text-sm font-semibold transition-colors ${
                activeTab === "kartlar"
                  ? "bg-[#0f294a] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              Stok Kartları ({filteredStocks.length})
            </button>
            <button
              type="button"
              onClick={() => selectMainTab("rapor")}
              className={`inline-flex items-center rounded-md px-3.5 py-2 text-sm font-semibold transition-colors ${
                activeTab === "rapor"
                  ? "bg-[#0f294a] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              Stok Hareket Raporu ({filteredReportRows.length})
            </button>
            <button
              type="button"
              onClick={() => selectMainTab("fisler")}
              className={`inline-flex items-center rounded-md px-3.5 py-2 text-sm font-semibold transition-colors ${
                activeTab === "fisler"
                  ? "bg-[#0f294a] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              Stok Fişi Listesi ({vouchers.length})
            </button>
          </div>

          {activeTab !== "rapor" && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setStockPage(1);
                    setVoucherPage(1);
                  }}
                  placeholder={
                    activeTab === "kartlar"
                      ? "Ürün adı, kod veya grup ara..."
                      : "Fiş no, firma, ürün ara..."
                  }
                  className="h-9 w-full rounded-md border border-slate-300 bg-white pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0f294a] focus:outline-none"
                />
              </div>
            </div>
          )}

          {activeTab === "rapor" && (
            <button
              type="button"
              onClick={exportReportCsv}
              className="inline-flex h-9 items-center self-start rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors lg:self-auto"
            >
              Excel (CSV) İndir
            </button>
          )}
        </div>

        {/* TAB 1: STOK KARTLARI */}
        {activeTab === "kartlar" && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-100/90 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-5 py-3.5">Kod</th>
                    <th className="px-4 py-3.5">Ürün Adı</th>
                    <th className="px-4 py-3.5">Grup</th>
                    <th className="px-4 py-3.5">Birim</th>
                    <th className="px-4 py-3.5 text-center">Mevcut Stok</th>
                    <th className="px-4 py-3.5 text-right">Alış Fiyatı</th>
                    <th className="px-4 py-3.5 text-right">Satış Fiyatı</th>
                    <th className="px-5 py-3.5 text-right">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedStocks.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-12 text-center text-sm text-slate-400">
                        Kriterlere uygun ürün bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    paginatedStocks.map((s) => {
                      const qty = s.quantity || 0;
                      const purchasePrice = s.sonAlisFiyati ?? s.ortalamaAlisFiyati ?? 0;
                      return (
                        <tr key={s.id} className="transition-colors hover:bg-slate-50/80">
                          <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-slate-500">
                            {s.code}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-slate-900">{s.name}</td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                            <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {s.group1 || "Genel"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                            {s.unit || "ADET"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-center font-mono font-semibold text-slate-800">
                            {qty.toLocaleString("tr-TR")}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right text-slate-600">
                            {formatMoney(purchasePrice)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold text-slate-900">
                            {formatMoney(s.unitPrice || 0)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openMovementModal("Stok GİRİŞ Fişi", s)}
                                title="Stok Giriş (+)"
                                aria-label={`${s.name} stok girişi`}
                                className="inline-flex h-7 items-center rounded border border-emerald-200 bg-emerald-50 px-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition-colors"
                              >
                                +
                              </button>
                              <button
                                type="button"
                                onClick={() => openMovementModal("Stok ÇIKIŞ Fişi", s)}
                                title="Stok Çıkış (-)"
                                aria-label={`${s.name} stok çıkışı`}
                                className="inline-flex h-7 items-center rounded border border-rose-200 bg-rose-50 px-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditProductModal(s)}
                                title="Düzenle"
                                aria-label={`${s.name} düzenle`}
                                className="inline-flex h-7 items-center rounded border border-slate-200 px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                              >
                                Düzenle
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteStock(s)}
                                title="Sil"
                                aria-label={`${s.name} sil`}
                                className="inline-flex h-7 items-center rounded border border-slate-200 px-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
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

            {filteredStocks.length > PAGE_SIZE && (
              <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
                <span>
                  Toplam {filteredStocks.length} ürün • Sayfa {currentStockPage} /{" "}
                  {stockTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentStockPage <= 1}
                    onClick={() => setStockPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    Önceki
                  </button>
                  <button
                    type="button"
                    disabled={currentStockPage >= stockTotalPages}
                    onClick={() => setStockPage((p) => Math.min(stockTotalPages, p + 1))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    Sonraki
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: STOK HAREKET RAPORU */}
        {activeTab === "rapor" && (
          <div className="space-y-4 p-4 sm:p-6">
            {/* Report Filter Bar */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Başlangıç Tarihi
                </label>
                <input
                  type="date"
                  value={reportStartDate}
                  onChange={(e) => {
                    setReportStartDate(e.target.value);
                    setReportPage(1);
                  }}
                  className={inputCls}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Bitiş Tarihi
                </label>
                <input
                  type="date"
                  value={reportEndDate}
                  onChange={(e) => {
                    setReportEndDate(e.target.value);
                    setReportPage(1);
                  }}
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ürün / Fiş / Firma Arama
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={reportSearch}
                    onChange={(e) => {
                      setReportSearch(e.target.value);
                      setReportPage(1);
                    }}
                    placeholder="Ürün kodu, adı, fiş no veya firma ara..."
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Hareket Tipi
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={reportType}
                    onChange={(e) => {
                      setReportType(e.target.value as ReportDirectionFilter);
                      setReportPage(1);
                    }}
                    className={inputCls}
                  >
                    <option value="all">Tümü</option>
                    <option value="giris">Giriş</option>
                    <option value="cikis">Çıkış</option>
                  </select>
                  {hasReportFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setReportStartDate("");
                        setReportEndDate("");
                        setReportSearch("");
                        setReportType("all");
                        setReportPage(1);
                      }}
                      title="Filtreleri Temizle"
                      aria-label="Filtreleri temizle"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Report Table */}
            <div className="overflow-hidden rounded-xl border border-slate-200/80">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-100/90 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <th className="px-4 py-3.5">Tarih</th>
                      <th className="px-4 py-3.5">Fiş No</th>
                      <th className="px-4 py-3.5">Tip</th>
                      <th className="px-4 py-3.5">Ürün Kodu &amp; Adı</th>
                      <th className="px-4 py-3.5">Firma / Müşteri</th>
                      <th className="px-4 py-3.5 text-right">Miktar</th>
                      <th className="px-4 py-3.5 text-right">Birim Fiyat</th>
                      <th className="px-4 py-3.5 text-right">Toplam Tutar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedReportRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-5 py-12 text-center text-sm text-slate-400"
                        >
                          Seçilen filtrelere uygun stok hareketi bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      paginatedReportRows.map((row) => {
                        const isEntry = row.direction === "giris";
                        return (
                          <tr
                            key={row.rowKey}
                            onClick={() => setDetailVoucher(row.voucher)}
                            className="cursor-pointer hover:bg-slate-50/90 transition-colors"
                          >
                            <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                              {formatDateTR(row.tarih)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-[#0f294a]">
                              {row.fisNo}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {isEntry ? (
                                <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                  + Giriş
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                                  - Çıkış
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{row.stokAdi}</div>
                              {row.stokKodu !== "-" && (
                                <div className="font-mono text-xs text-slate-500">
                                  {row.stokKodu}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-600">{row.firmaMusteri}</td>
                            <td
                              className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${
                                isEntry ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {row.miktar > 0
                                ? `${isEntry ? "+" : "-"}${row.miktar.toLocaleString("tr-TR")}`
                                : "-"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                              {formatMoney(row.birimFiyat)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                              {formatMoney(row.toplamTutar)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {filteredReportRows.length > PAGE_SIZE && (
                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
                  <span>
                    Toplam {filteredReportRows.length} hareket satırı • Sayfa{" "}
                    {currentReportPage} / {reportTotalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentReportPage <= 1}
                      onClick={() => setReportPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      Önceki
                    </button>
                    <button
                      type="button"
                      disabled={currentReportPage >= reportTotalPages}
                      onClick={() => setReportPage((p) => Math.min(reportTotalPages, p + 1))}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      Sonraki
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: STOK FİŞİ LİSTESİ */}
        {activeTab === "fisler" && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-100/90 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-5 py-3.5">Fiş No</th>
                    <th className="px-4 py-3.5">Tarih</th>
                    <th className="px-4 py-3.5">Tip</th>
                    <th className="px-4 py-3.5">Firma / Müşteri</th>
                    <th className="px-4 py-3.5 text-center">Satır Sayısı</th>
                    <th className="px-4 py-3.5 text-right">Genel Toplam</th>
                    <th className="px-5 py-3.5 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedVouchers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-400">
                        Henüz stok fişi bulunmuyor.
                      </td>
                    </tr>
                  ) : (
                    paginatedVouchers.map((v) => {
                      const isEntry = getVoucherDirection(v.fisTipi) === "giris";
                      const party = getVoucherParty(v);
                      const lineCount = v.lines?.length || 0;
                      return (
                        <tr
                          key={v.id}
                          onClick={() => setDetailVoucher(v)}
                          className="cursor-pointer hover:bg-slate-50/90 transition-colors"
                        >
                          <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-[#0f294a]">
                            {formatVoucherNo(v)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                            {formatDateTR(v.tarih)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            {isEntry ? (
                              <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                + Giriş
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                                - Çıkış
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-slate-900">
                              {party !== "-" ? party : v.depo || "Merkez Depo"}
                            </div>
                            {v.aciklama && (
                              <div className="max-w-md truncate text-xs text-slate-500">
                                {v.aciklama}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-center">
                            <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {lineCount} kalem
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold text-slate-900">
                            {formatMoney(v.genelToplam || v.tutar || 0)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <div
                              className="inline-flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => setDetailVoucher(v)}
                                title="Fiş Detayı"
                                aria-label={`${formatVoucherNo(v)} detayını görüntüle`}
                                className="inline-flex h-7 items-center rounded border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                              >
                                Detay
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteVoucher(v)}
                                title="Sil"
                                aria-label={`${formatVoucherNo(v)} fişini sil`}
                                className="inline-flex h-7 items-center rounded border border-slate-200 px-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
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

            {vouchers.length > PAGE_SIZE && (
              <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
                <span>
                  Toplam {vouchers.length} fiş • Sayfa {currentVoucherPage} / {voucherTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentVoucherPage <= 1}
                    onClick={() => setVoucherPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    Önceki
                  </button>
                  <button
                    type="button"
                    disabled={currentVoucherPage >= voucherTotalPages}
                    onClick={() => setVoucherPage((p) => Math.min(voucherTotalPages, p + 1))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    Sonraki
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
        </>
      )}

      {/* Dedicated Page: Product Create/Edit OR Stock Entry/Exit */}
      {!detailVoucher && modalOpen && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={closeMainModal}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Stoklara Dön
            </button>
          </div>
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0f294a]">
                  {modalMode === "product"
                    ? productForm.id
                      ? "Stok Kartını Düzenle"
                      : "Yeni Stok Kartı Tanımı"
                    : movementForm.fisTipi === "Stok GİRİŞ Fişi"
                      ? "Stok Girişi"
                      : "Stok Çıkışı"}
                </h2>
                <p className="text-xs text-slate-500">
                  {modalMode === "product"
                    ? "Temel ürün, kritik eşik ve fiyat bilgilerini girin"
                    : "Hareket kaydedildiğinde ürün stoğu ve fiş listesi anında güncellenir"}
                </p>
              </div>
              <button
                type="button"
                onClick={closeMainModal}
                aria-label="Kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Switcher (when not editing an existing product) */}
            {!productForm.id && (
              <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setModalMode("product")}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    modalMode === "product"
                      ? "bg-white text-[#0f294a] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Stok Kartı Tanımı
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!movementForm.stockId && stocks.length > 0) {
                      handleMovementStockChange(String(stocks[0].id));
                    }
                    setModalMode("movement");
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    modalMode === "movement"
                      ? "bg-white text-[#0f294a] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Stok Giriş / Çıkış
                </button>
              </div>
            )}

            {/* MODE 1: PRODUCT FORM */}
            {modalMode === "product" && (
              <form onSubmit={saveProduct} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Ürün Kodu
                    </label>
                    <input
                      value={productForm.code}
                      onChange={(e) => setProductForm({ ...productForm, code: e.target.value })}
                      placeholder="Otomatik"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Ürün Adı <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      value={productForm.name}
                      onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                      placeholder="Örn: Demirdöküm Nitromix 24 kW Kombi"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Grup
                    </label>
                    <input
                      list="stock-group-options"
                      value={productForm.group1}
                      onChange={(e) => setProductForm({ ...productForm, group1: e.target.value })}
                      placeholder="Örn: Kombiler"
                      className={inputCls}
                    />
                    <datalist id="stock-group-options">
                      {groupSuggestions.map((g) => (
                        <option key={g} value={g} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Birim
                    </label>
                    <select
                      value={productForm.unit}
                      onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                      className={inputCls}
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Mevcut Miktar
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={productForm.quantity}
                      onChange={(e) =>
                        setProductForm({ ...productForm, quantity: Number(e.target.value) })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Kritik Miktar (Uyarı Eşiği)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={productForm.criticalQty}
                      onChange={(e) =>
                        setProductForm({ ...productForm, criticalQty: Number(e.target.value) })
                      }
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Alış Fiyatı (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={productForm.sonAlisFiyati}
                      onChange={(e) =>
                        setProductForm({ ...productForm, sonAlisFiyati: Number(e.target.value) })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Satış Fiyatı (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={productForm.unitPrice}
                      onChange={(e) =>
                        setProductForm({ ...productForm, unitPrice: Number(e.target.value) })
                      }
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={closeMainModal}
                    className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-9 items-center rounded-md bg-[#0f294a] px-5 text-sm font-semibold text-white hover:bg-[#173a66] disabled:opacity-60"
                  >
                    {saving ? "Kaydediliyor..." : productForm.id ? "Güncelle" : "Kartı Kaydet"}
                  </button>
                </div>
              </form>
            )}

            {/* MODE 2: STOCK MOVEMENT (GİRİŞ / ÇIKIŞ) */}
            {modalMode === "movement" && (
              <form onSubmit={saveMovement} className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleMovementStockChange(movementForm.stockId, "Stok GİRİŞ Fişi")
                    }
                    className={`flex h-10 items-center justify-center rounded-md border text-sm font-semibold transition-colors ${
                      movementForm.fisTipi === "Stok GİRİŞ Fişi"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Stok Girişi (+)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleMovementStockChange(movementForm.stockId, "Stok ÇIKIŞ Fişi")
                    }
                    className={`flex h-10 items-center justify-center rounded-md border text-sm font-semibold transition-colors ${
                      movementForm.fisTipi === "Stok ÇIKIŞ Fişi"
                        ? "border-rose-600 bg-rose-50 text-rose-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Stok Çıkışı (-)
                  </button>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    Ürün Seçin <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={movementForm.stockId}
                    onChange={(e) => handleMovementStockChange(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Ürün seçiniz...</option>
                    {stocks.map((s) => {
                      const q = s.quantity || 0;
                      const tag = q <= 0 ? " [STOKTA YOK]" : "";
                      return (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name} (Mevcut: {q} {s.unit})
                          {tag}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {isSelectedOutOfStock && (
                  <div className="rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                    <div>Bu ürün stokta yok!</div>
                    <div className="mt-0.5 font-normal text-rose-700">
                      Mevcut stok 0 olduğu için stok çıkışı yapılamaz. Önce stok girişi yapınız.
                    </div>
                  </div>
                )}

                {isInsufficientStock && selectedMovementStock && (
                  <div className="rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                    Yetersiz stok! Mevcut stok: {selectedCurrentQty}{" "}
                    {selectedMovementStock.unit}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Miktar <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={movementForm.miktar || ""}
                      onChange={(e) =>
                        setMovementForm({ ...movementForm, miktar: Number(e.target.value) })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Birim Fiyat (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={movementForm.birimFiyat}
                      onChange={(e) =>
                        setMovementForm({ ...movementForm, birimFiyat: Number(e.target.value) })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Tarih
                    </label>
                    <input
                      type="date"
                      required
                      value={movementForm.tarih}
                      onChange={(e) =>
                        setMovementForm({ ...movementForm, tarih: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      {movementForm.fisTipi === "Stok GİRİŞ Fişi"
                        ? "Tedarikçi / Firma"
                        : "Müşteri / Usta"}
                    </label>
                    <input
                      list="stock-party-options"
                      value={movementForm.firmaMusteri}
                      onChange={(e) =>
                        setMovementForm({ ...movementForm, firmaMusteri: e.target.value })
                      }
                      placeholder={
                        movementForm.fisTipi === "Stok GİRİŞ Fişi"
                          ? "Firma seçin veya yazın..."
                          : "Müşteri / Usta seçin veya yazın..."
                      }
                      className={inputCls}
                    />
                    <datalist id="stock-party-options">
                      {movementForm.fisTipi === "Stok GİRİŞ Fişi"
                        ? companies.map((c) => (
                            <option key={`c-${c.id}`} value={c.unvan}>
                              {c.firmaTipi ? `${c.unvan} (${c.firmaTipi})` : c.unvan}
                            </option>
                          ))
                        : [
                            ...customers.map((cu) => {
                              const fullName = (cu.fullName || "").trim();
                              return fullName ? (
                                <option key={`cu-${cu.id}`} value={fullName}>
                                  {fullName} (Müşteri)
                                </option>
                              ) : null;
                            }),
                            ...companies.map((c) => (
                              <option key={`co-${c.id}`} value={c.unvan}>
                                {c.firmaTipi ? `${c.unvan} (${c.firmaTipi})` : c.unvan}
                              </option>
                            )),
                          ]}
                    </datalist>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Açıklama (İsteğe Bağlı)
                    </label>
                    <input
                      value={movementForm.aciklama}
                      onChange={(e) =>
                        setMovementForm({ ...movementForm, aciklama: e.target.value })
                      }
                      placeholder="Örn: Depo alımı veya sevk..."
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Fatura No (İsteğe Bağlı)
                    </label>
                    <input
                      value={movementForm.faturaNo}
                      onChange={(e) =>
                        setMovementForm({ ...movementForm, faturaNo: e.target.value })
                      }
                      placeholder="Örn: FAT-2026-001"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      KDV Oranı
                    </label>
                    <select
                      value={movementForm.kdvOrani}
                      onChange={(e) =>
                        setMovementForm({
                          ...movementForm,
                          kdvOrani: Number(e.target.value),
                        })
                      }
                      className={inputCls}
                    >
                      <option value={0}>%0 (KDV Yok)</option>
                      <option value={10}>%10 KDV</option>
                      <option value={20}>%20 KDV</option>
                    </select>
                  </div>
                </div>

                {movementForm.fisTipi === "Stok GİRİŞ Fişi" && (
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={movementForm.cariIsle}
                      onChange={(e) =>
                        setMovementForm({
                          ...movementForm,
                          cariIsle: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#0f294a] focus:ring-[#0f294a]"
                    />
                    <span>
                      <strong className="font-semibold text-slate-800">
                        Cari Hesaba İşle
                      </strong>{" "}
                      — Tedarikçi girildiğinde Mal Alım Faturası oluştur ve 320 cari
                      hesabını alacaklandır.
                    </span>
                  </label>
                )}

                {selectedMovementStock && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-xs">
                    <div>
                      <span className="text-slate-500">Stok Değişimi: </span>
                      <span className="font-semibold text-slate-700">
                        {selectedMovementStock.quantity} → {previewNewQty}{" "}
                        {selectedMovementStock.unit}
                      </span>
                    </div>
                    <div className="font-bold text-[#0f294a]">
                      {(() => {
                        const base =
                          (Number(movementForm.miktar) || 0) *
                          (Number(movementForm.birimFiyat) || 0);
                        const kdvAmt = base * ((Number(movementForm.kdvOrani) || 0) / 100);
                        const grand = base + kdvAmt;
                        return movementForm.kdvOrani > 0
                          ? `Ara: ${formatMoney(base)} • KDV: ${formatMoney(kdvAmt)} • Toplam: ${formatMoney(grand)}`
                          : `Toplam: ${formatMoney(grand)}`;
                      })()}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={closeMainModal}
                    className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={
                      saving ||
                      !selectedMovementStock ||
                      isSelectedOutOfStock ||
                      isInsufficientStock
                    }
                    className={`inline-flex h-9 items-center rounded-md px-5 text-sm font-semibold text-white disabled:opacity-60 ${
                      movementForm.fisTipi === "Stok GİRİŞ Fişi"
                        ? "bg-emerald-700 hover:bg-emerald-800"
                        : "bg-rose-700 hover:bg-rose-800"
                    }`}
                  >
                    {saving ? "İşleniyor..." : "Hareketi Kaydet"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Dedicated Page: Stok Fişi Detayı */}
      {detailVoucher && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setDetailVoucher(null)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Stoklara Dön
            </button>
          </div>
          <div className="flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            {/* Detail Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-[#0f294a]">
                    Stok Fişi Detayı — {formatVoucherNo(detailVoucher)}
                  </h2>
                  {getVoucherDirection(detailVoucher.fisTipi) === "giris" ? (
                    <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      + Giriş
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                      - Çıkış
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {detailVoucher.fisTipi} • Tarih: {formatDateTR(detailVoucher.tarih)} • Depo:{" "}
                  {detailVoucher.depo || "Merkez Depo"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailVoucher(null)}
                aria-label="Kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Detail Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {/* Metadata Grid */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-xs sm:grid-cols-3">
                <div>
                  <div className="font-semibold text-slate-500">Firma / Müşteri</div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {getVoucherParty(detailVoucher)}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-slate-500">Belge / İrsaliye / Fatura</div>
                  <div className="mt-0.5 font-mono font-semibold text-slate-800">
                    {detailVoucher.faturaNo || detailVoucher.irsaliyeNo || detailVoucher.siparisNo || "-"}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-slate-500">Açıklama</div>
                  <div className="mt-0.5 text-slate-800">{detailVoucher.aciklama || "-"}</div>
                </div>
              </div>

              {/* Lines Table */}
              <div className="overflow-hidden rounded-xl border border-slate-200/80">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-100/90 text-xs font-semibold uppercase tracking-wide text-slate-600">
                        <th className="px-4 py-3">Stok Kodu</th>
                        <th className="px-4 py-3">Stok Adı</th>
                        <th className="px-4 py-3 text-right">Miktar</th>
                        <th className="px-4 py-3 text-right">Birim Fiyat</th>
                        <th className="px-4 py-3 text-right">Tutar</th>
                        <th className="px-4 py-3 text-right">KDV</th>
                        <th className="px-4 py-3 text-right">Toplam Tutar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {!detailVoucher.lines || detailVoucher.lines.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-8 text-center text-sm text-slate-400"
                          >
                            Bu fişe ait detaylı malzeme satırı kaydı bulunmuyor.
                          </td>
                        </tr>
                      ) : (
                        detailVoucher.lines.map((line, idx) => (
                          <tr key={line.id ?? idx} className="hover:bg-slate-50/70">
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-500">
                              {line.stokKodu || "-"}
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-900">
                              {line.stokAdi || "-"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-800">
                              {(Number(line.miktar) || 0).toLocaleString("tr-TR")}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                              {formatMoney(Number(line.birimFiyat) || 0)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                              {formatMoney(Number(line.tutar) || 0)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                              {formatMoney(Number(line.kdvTutari) || 0)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-[#0f294a]">
                              {formatMoney(Number(line.toplamTutar ?? line.tutar) || 0)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Totals Summary */}
              <div className="flex flex-wrap items-center justify-end gap-6 rounded-xl border border-slate-200/80 bg-slate-50/70 px-5 py-3.5 text-sm">
                <div className="text-slate-600">
                  Ara Toplam:{" "}
                  <span className="font-semibold text-slate-900">
                    {formatMoney(detailVoucher.tutar || 0)}
                  </span>
                </div>
                {(detailVoucher.iskonto || 0) > 0 && (
                  <div className="text-slate-600">
                    İskonto:{" "}
                    <span className="font-semibold text-rose-700">
                      -{formatMoney(detailVoucher.iskonto || 0)}
                    </span>
                  </div>
                )}
                <div className="text-slate-600">
                  KDV:{" "}
                  <span className="font-semibold text-slate-900">
                    {formatMoney(detailVoucher.kdv || 0)}
                  </span>
                </div>
                <div className="text-base font-bold text-[#0f294a]">
                  Genel Toplam: {formatMoney(detailVoucher.genelToplam || detailVoucher.tutar || 0)}
                </div>
              </div>
            </div>

            {/* Detail Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-6 py-3.5">
              <button
                type="button"
                onClick={() => deleteVoucher(detailVoucher)}
                className="inline-flex h-9 items-center rounded-md border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
              >
                Fişi Sil
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const esc = (s: string) =>
                      s
                        .replace(/&/g, "&amp;")
                        .replace(/</g, "&lt;")
                        .replace(/>/g, "&gt;")
                        .replace(/"/g, "&quot;");
                    const linesHtml =
                      detailVoucher.lines && detailVoucher.lines.length > 0
                        ? detailVoucher.lines
                            .map(
                              (l, idx) => `
                              <tr>
                                <td>${idx + 1}</td>
                                <td>${esc(l.stokKodu || "-")}</td>
                                <td>${esc(l.stokAdi || "-")}</td>
                                <td>${esc(l.seriNo || "-")}</td>
                                <td style="text-align:right">${l.miktar}</td>
                                <td style="text-align:right">${esc(formatMoney(l.birimFiyat || 0))}</td>
                                <td style="text-align:right"><b>${esc(formatMoney(l.toplamTutar || l.tutar || 0))}</b></td>
                              </tr>`
                            )
                            .join("")
                        : `<tr><td colspan="7" style="text-align:center;color:#64748b">Kalem satırı bulunmuyor.</td></tr>`;
                    const w = window.open("", "_blank", "width=900,height=700");
                    if (!w) {
                      window.print();
                      return;
                    }
                    w.document.write(`<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Stok Fişi - ${esc(formatVoucherNo(detailVoucher))}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;font-size:12px}h1{font-size:18px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}.meta{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:12px;padding:10px;background:#f8fafc;border:1px solid #e2e8f0}.tot{margin-top:14px;text-align:right;font-size:13px}@media print{body{padding:0}}</style></head><body><h1>Boğaziçi Doğalgaz — Stok Fişi (${esc(formatVoucherNo(detailVoucher))})</h1><div>${esc(detailVoucher.fisTipi)} • Tarih: ${esc(formatDateTR(detailVoucher.tarih))} • Depo: ${esc(detailVoucher.depo || "Merkez Depo")}</div><div class="meta"><div><b>Firma / Müşteri:</b><br>${esc(getVoucherParty(detailVoucher))}</div><div><b>Belge / Fatura No:</b><br>${esc(detailVoucher.faturaNo || detailVoucher.irsaliyeNo || detailVoucher.siparisNo || "-")}</div><div><b>Açıklama:</b><br>${esc(detailVoucher.aciklama || "-")}</div></div><table><thead><tr><th>#</th><th>Stok Kodu</th><th>Ürün Adı</th><th>Seri No</th><th style="text-align:right">Miktar</th><th style="text-align:right">Birim Fiyat</th><th style="text-align:right">Toplam</th></tr></thead><tbody>${linesHtml}</tbody></table><div class="tot">Ara Toplam: <b>${esc(formatMoney(detailVoucher.tutar || 0))}</b> &nbsp;|&nbsp; KDV: <b>${esc(formatMoney(detailVoucher.kdv || 0))}</b> &nbsp;|&nbsp; Genel Toplam: <b>${esc(formatMoney(detailVoucher.genelToplam || detailVoucher.tutar || 0))}</b></div></body></html>`);
                    w.document.close();
                    w.focus();
                    w.print();
                  }}
                  className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Yazdır
                </button>
                <button
                  type="button"
                  onClick={() => setDetailVoucher(null)}
                  className="h-9 rounded-xl bg-[#0f294a] px-4 text-xs font-semibold text-white hover:bg-[#173a66] transition-colors"
                >
                  Kapat
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StoklarPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Yükleniyor...</div>}>
      <StoklarContent />
    </Suspense>
  );
}
