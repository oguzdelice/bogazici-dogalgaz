"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Minus,
  Package,
  Plus,
  Save,
  Search,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import type { StockItem, StockVoucher } from "@/types/gaspro";

type MainTab = "kartlar" | "rapor" | "fisler";
type ModalMode = "product" | "movement";
type MovementType = "Stok GİRİŞ Fişi" | "Stok ÇIKIŞ Fişi";
type StockAlertFilter = "all" | "out_of_stock" | "critical" | "low_all";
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
  if (v.faturaNo && v.faturaNo.trim()) return v.faturaNo.trim();
  if (v.irsaliyeNo && v.irsaliyeNo.trim()) return v.irsaliyeNo.trim();
  if (v.siparisNo && v.siparisNo.trim()) return v.siparisNo.trim();
  return `SF-${String(v.id).padStart(4, "0")}`;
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

  const [activeTab, setActiveTab] = useState<MainTab>(() => resolveTabParam(tabParam));
  const [search, setSearch] = useState(araParam);
  const [alertFilter, setAlertFilter] = useState<StockAlertFilter>("all");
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
    }
  }

  // Sync URL ?ara= (raporlardan gelen stok kodu araması) during render
  const [prevAraParam, setPrevAraParam] = useState(araParam);
  if (prevAraParam !== araParam) {
    setPrevAraParam(araParam);
    setSearch(araParam);
    setStockPage(1);
    if (araParam) setActiveTab("kartlar");
  }

  const selectMainTab = useCallback(
    (nextTab: MainTab) => {
      setActiveTab(nextTab);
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

  // Summary metrics (Top 3 KPI Cards & Alert Banner)
  const summary = useMemo(() => {
    let outOfStockCount = 0;
    let criticalOnlyCount = 0;
    let totalValue = 0;
    for (const s of stocks) {
      const qty = s.quantity || 0;
      const crit = s.criticalQty || 0;
      if (qty <= 0) {
        outOfStockCount += 1;
      } else if (qty <= crit) {
        criticalOnlyCount += 1;
      }
      const positiveQty = Math.max(0, qty);
      const price = s.unitPrice || s.sonAlisFiyati || 0;
      totalValue += positiveQty * price;
    }
    return {
      totalProducts: stocks.length,
      outOfStockCount,
      criticalOnlyCount,
      criticalCount: outOfStockCount + criticalOnlyCount,
      totalValue,
    };
  }, [stocks]);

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

  // TAB 1: Stok Kartları
  const filteredStocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stocks.filter((s) => {
      const qty = s.quantity || 0;
      const crit = s.criticalQty || 0;
      if (alertFilter === "out_of_stock" && qty > 0) return false;
      if (alertFilter === "critical" && !(qty > 0 && qty <= crit)) return false;
      if (alertFilter === "low_all" && qty > crit) return false;
      if (!q) return true;
      return (
        (s.code || "").toLowerCase().includes(q) ||
        (s.name || "").toLowerCase().includes(q) ||
        (s.group1 || "").toLowerCase().includes(q) ||
        (s.unit || "").toLowerCase().includes(q)
      );
    });
  }, [stocks, search, alertFilter]);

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

  const reportSummary = useMemo(() => {
    let totalInQty = 0;
    let totalOutQty = 0;
    let totalAmount = 0;
    for (const row of filteredReportRows) {
      if (row.direction === "giris") {
        totalInQty += row.miktar;
      } else {
        totalOutQty += row.miktar;
      }
      totalAmount += row.toplamTutar;
    }
    return {
      totalInQty,
      totalOutQty,
      netQty: totalInQty - totalOutQty,
      totalAmount,
    };
  }, [filteredReportRows]);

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
    const total = Math.round(qty * unitPrice);
    const nextQty = isEntry ? currentQty + qty : Math.max(0, currentQty - qty);
    const party = movementForm.firmaMusteri.trim();

    setSaving(true);
    try {
      const voucherRes = await fetch("/api/gaspro/stockVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTipi: movementForm.fisTipi,
          depo: "Merkez Depo",
          tarih: movementForm.tarih,
          ...(party ? (isEntry ? { firmaAdi: party } : { musteriAdi: party }) : {}),
          aciklama:
            movementForm.aciklama.trim() ||
            `${selectedMovementStock.name} (${qty} ${selectedMovementStock.unit})`,
          tutar: total,
          iskonto: 0,
          kdv: 0,
          genelToplam: total,
          lines: [
            {
              id: Date.now(),
              stokKodu: selectedMovementStock.code,
              stokAdi: selectedMovementStock.name,
              seriNo: "",
              miktar: qty,
              birimFiyat: unitPrice,
              iskontoOrani: 0,
              kdvOrani: 0,
              tutar: total,
              kdvTutari: 0,
              toplamTutar: total,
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

      await refresh();
      closeMainModal();
      if (!isEntry && nextQty <= 0) {
        showToast(`Dikkat: ${selectedMovementStock.name} stoğu tükendi!`);
      } else if (!isEntry && nextQty <= (selectedMovementStock.criticalQty || 0)) {
        showToast(
          `Dikkat: ${selectedMovementStock.name} kritik stok seviyesinin altına düştü! (Kalan: ${nextQty} ${selectedMovementStock.unit})`
        );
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
          const res = await fetch(`/api/gaspro/stockVouchers?id=${v.id}`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error("Fiş silinemedi");
          if (detailVoucher?.id === v.id) {
            setDetailVoucher(null);
          }
          await refresh();
          showToast("Stok fişi silindi.");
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

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-amber-100 border-l-4 border-l-amber-500 bg-gradient-to-r from-amber-50/80 to-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm">
            <Boxes className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0f294a]">Stok &amp; Depo</h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Stok kartı tanımı, giriş/çıkış fişleri, kritik stok uyarıları ve hareket raporları
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewProductModal}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0f294a] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#173a66] transition-colors"
          >
            <Plus className="h-4 w-4" /> Stok Kartı Tanımı
          </button>
          <button
            type="button"
            onClick={() => openMovementModal("Stok GİRİŞ Fişi")}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
          >
            <Plus className="h-4 w-4" /> Stok Girişi
          </button>
          <button
            type="button"
            onClick={() => openMovementModal("Stok ÇIKIŞ Fişi")}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700 shadow-xs hover:bg-rose-100 transition-colors"
          >
            <Minus className="h-4 w-4" /> Stok Çıkışı
          </button>
        </div>
      </div>

      {/* Stokta Yok & Kritik Stok Uyarı Şeridi */}
      {(summary.outOfStockCount > 0 || summary.criticalOnlyCount > 0) && (
        <div
          className={`flex flex-col gap-3 rounded-2xl border p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between ${
            summary.outOfStockCount > 0
              ? "border-rose-300 bg-gradient-to-r from-rose-50 via-rose-50/70 to-amber-50/70"
              : "border-amber-300 bg-gradient-to-r from-amber-50 via-amber-50/70 to-white"
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                summary.outOfStockCount > 0
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-amber-500 text-white shadow-xs"
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Stok Uyarı Şeridi</div>
              <p className="mt-0.5 text-xs text-slate-700">
                {summary.outOfStockCount > 0 && (
                  <strong className="text-rose-700">
                    {summary.outOfStockCount} ürün stokta yok
                  </strong>
                )}
                {summary.outOfStockCount > 0 && summary.criticalOnlyCount > 0 && " • "}
                {summary.criticalOnlyCount > 0 && (
                  <strong className="text-amber-800">
                    {summary.criticalOnlyCount} ürün kritik seviyede
                  </strong>
                )}
                . Filtrelemek için aşağıdaki etiketlere tıklayın.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {summary.outOfStockCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  selectMainTab("kartlar");
                  setAlertFilter((prev) =>
                    prev === "out_of_stock" ? "all" : "out_of_stock"
                  );
                  setStockPage(1);
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${
                  alertFilter === "out_of_stock"
                    ? "bg-rose-700 text-white shadow-xs ring-2 ring-rose-400/50"
                    : "bg-rose-600 text-white hover:bg-rose-700"
                }`}
              >
                STOKTA YOK ({summary.outOfStockCount})
              </button>
            )}
            {summary.criticalOnlyCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  selectMainTab("kartlar");
                  setAlertFilter((prev) => (prev === "critical" ? "all" : "critical"));
                  setStockPage(1);
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                  alertFilter === "critical"
                    ? "border-amber-600 bg-amber-600 text-white shadow-xs ring-2 ring-amber-400/50"
                    : "border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200"
                }`}
              >
                KRİTİK STOK ({summary.criticalOnlyCount})
              </button>
            )}
            {alertFilter !== "all" && (
              <button
                type="button"
                onClick={() => {
                  setAlertFilter("all");
                  setStockPage(1);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" /> Tümü
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3 Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-4 rounded-2xl border border-amber-200/70 border-t-4 border-t-amber-500 bg-gradient-to-b from-amber-50/45 to-white p-5 shadow-xs">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-100/80 text-amber-700">
            <Boxes className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-amber-800/80">Toplam Ürün</div>
            <div className="mt-0.5 text-2xl font-bold text-[#0f294a]">
              {summary.totalProducts.toLocaleString("tr-TR")}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            selectMainTab("kartlar");
            setAlertFilter((v) => (v === "low_all" ? "all" : "low_all"));
            setStockPage(1);
          }}
          className={`flex items-center gap-4 rounded-2xl border border-t-4 border-t-rose-500 p-5 text-left shadow-xs transition-colors ${
            alertFilter !== "all"
              ? "border-rose-300 bg-rose-50/90"
              : "border-rose-200/70 bg-gradient-to-b from-rose-50/40 to-white hover:border-rose-300"
          }`}
        >
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
              summary.criticalCount > 0
                ? "bg-rose-100/80 text-rose-600"
                : "bg-emerald-100/80 text-emerald-600"
            }`}
          >
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-rose-800/80">Kritik Stok</div>
            <div
              className={`mt-0.5 text-2xl font-bold ${
                summary.criticalCount > 0 ? "text-rose-600" : "text-emerald-600"
              }`}
            >
              {summary.criticalCount.toLocaleString("tr-TR")}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-4 rounded-2xl border border-emerald-200/70 border-t-4 border-t-emerald-500 bg-gradient-to-b from-emerald-50/45 to-white p-5 shadow-xs">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100/80 text-emerald-700">
            <TrendingUp className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-emerald-800/80">Toplam Stok Değeri</div>
            <div className="mt-0.5 text-2xl font-bold text-[#0f294a]">
              {formatMoney(summary.totalValue)}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Card with 3 Tabs */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        {/* Tabs & Contextual Search Bar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => selectMainTab("kartlar")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === "kartlar"
                  ? "bg-[#0f294a] text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <Package className="h-4 w-4" />
              Stok Kartları ({filteredStocks.length})
            </button>
            <button
              type="button"
              onClick={() => selectMainTab("rapor")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === "rapor"
                  ? "bg-[#0f294a] text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Stok Hareket Raporu ({filteredReportRows.length})
            </button>
            <button
              type="button"
              onClick={() => selectMainTab("fisler")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === "fisler"
                  ? "bg-[#0f294a] text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <FileText className="h-4 w-4" />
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
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
              </div>

              {activeTab === "kartlar" && (
                <label className="inline-flex h-10 cursor-pointer select-none items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={alertFilter !== "all"}
                    onChange={(e) => {
                      setAlertFilter(e.target.checked ? "low_all" : "all");
                      setStockPage(1);
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  <span>Sadece Kritik / Tükenenler</span>
                </label>
              )}
            </div>
          )}

          {activeTab === "rapor" && (
            <button
              type="button"
              onClick={exportReportCsv}
              className="inline-flex h-10 items-center gap-2 self-start rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors lg:self-auto"
            >
              <Download className="h-4 w-4" />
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
                        {alertFilter === "out_of_stock"
                          ? "Stokta olmayan ürün bulunmuyor."
                          : alertFilter === "critical" || alertFilter === "low_all"
                            ? "Kritik seviyede ürün bulunmuyor."
                            : "Kriterlere uygun ürün bulunamadı."}
                      </td>
                    </tr>
                  ) : (
                    paginatedStocks.map((s) => {
                      const qty = s.quantity || 0;
                      const crit = s.criticalQty || 0;
                      const isOutOfStock = qty <= 0;
                      const isCritical = qty > 0 && qty <= crit;
                      const purchasePrice = s.sonAlisFiyati ?? s.ortalamaAlisFiyati ?? 0;
                      return (
                        <tr
                          key={s.id}
                          className={`transition-colors ${
                            isOutOfStock
                              ? "bg-rose-50/35 hover:bg-rose-50/60"
                              : isCritical
                                ? "bg-amber-50/25 hover:bg-amber-50/50"
                                : "hover:bg-slate-50/80"
                          }`}
                        >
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
                          <td className="whitespace-nowrap px-4 py-3.5 text-center">
                            {isOutOfStock ? (
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <span className="inline-flex items-center rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white shadow-xs">
                                  STOKTA YOK
                                </span>
                                <span className="text-[11px] font-semibold text-rose-600">
                                  {qty} / min {crit}
                                </span>
                              </div>
                            ) : isCritical ? (
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-amber-900">
                                  KRİTİK
                                </span>
                                <span className="text-[11px] font-semibold text-amber-700">
                                  {qty} / min {crit}
                                </span>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                                {qty}
                              </span>
                            )}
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
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-50 px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openMovementModal("Stok ÇIKIŞ Fişi", s)}
                                title="Stok Çıkış (-)"
                                aria-label={`${s.name} stok çıkışı`}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-50 px-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditProductModal(s)}
                                title="Düzenle"
                                aria-label={`${s.name} düzenle`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteStock(s)}
                                title="Sil"
                                aria-label={`${s.name} sil`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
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

            {/* 4 Report Summary Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
                  <span>Toplam Giren Miktar</span>
                  <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-1.5 text-2xl font-bold text-emerald-700">
                  +{reportSummary.totalInQty.toLocaleString("tr-TR")}
                </div>
              </div>

              <div className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-rose-800">
                  <span>Toplam Çıkan Miktar</span>
                  <ArrowUpRight className="h-4 w-4 text-rose-600" />
                </div>
                <div className="mt-1.5 text-2xl font-bold text-rose-700">
                  -{reportSummary.totalOutQty.toLocaleString("tr-TR")}
                </div>
              </div>

              <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-blue-800">
                  <span>Net Değişim</span>
                  <Boxes className="h-4 w-4 text-blue-600" />
                </div>
                <div
                  className={`mt-1.5 text-2xl font-bold ${
                    reportSummary.netQty > 0
                      ? "text-emerald-700"
                      : reportSummary.netQty < 0
                        ? "text-rose-700"
                        : "text-slate-700"
                  }`}
                >
                  {reportSummary.netQty > 0 ? "+" : ""}
                  {reportSummary.netQty.toLocaleString("tr-TR")}
                </div>
              </div>

              <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
                  <span>Toplam Hareket Tutarı (₺)</span>
                  <TrendingUp className="h-4 w-4 text-amber-600" />
                </div>
                <div className="mt-1.5 text-2xl font-bold text-[#0f294a]">
                  {formatMoney(reportSummary.totalAmount)}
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
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                  <ArrowDownLeft className="h-3.5 w-3.5" /> Giriş
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-rose-200/80 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                                  <ArrowUpRight className="h-3.5 w-3.5" /> Çıkış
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
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                <ArrowDownLeft className="h-3.5 w-3.5" /> Giriş
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200/80 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                                <ArrowUpRight className="h-3.5 w-3.5" /> Çıkış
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
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                              >
                                <Eye className="h-3.5 w-3.5" /> Detay
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteVoucher(v)}
                                title="Sil"
                                aria-label={`${formatVoucherNo(v)} fişini sil`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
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

      {/* Unified Modal: Product Create/Edit OR Stock Entry/Exit */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          onClick={closeMainModal}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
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
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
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
                    className={`flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors ${
                      movementForm.fisTipi === "Stok GİRİŞ Fişi"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <ArrowDownLeft className="h-4 w-4" /> Stok Girişi (+)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleMovementStockChange(movementForm.stockId, "Stok ÇIKIŞ Fişi")
                    }
                    className={`flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors ${
                      movementForm.fisTipi === "Stok ÇIKIŞ Fişi"
                        ? "border-rose-500 bg-rose-50 text-rose-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <ArrowUpRight className="h-4 w-4" /> Stok Çıkışı (-)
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
                      const tag =
                        q <= 0
                          ? " [STOKTA YOK]"
                          : q <= (s.criticalQty || 0)
                            ? " [KRİTİK]"
                            : "";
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
                  <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div>
                      <div>Bu ürün stokta yok!</div>
                      <div className="mt-0.5 font-normal text-rose-700">
                        Mevcut stok 0 olduğu için stok çıkışı yapılamaz. Önce stok girişi yapınız.
                      </div>
                    </div>
                  </div>
                )}

                {isInsufficientStock && selectedMovementStock && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div>
                      Yetersiz stok! Mevcut stok: {selectedCurrentQty}{" "}
                      {selectedMovementStock.unit}
                    </div>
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
                      value={movementForm.firmaMusteri}
                      onChange={(e) =>
                        setMovementForm({ ...movementForm, firmaMusteri: e.target.value })
                      }
                      placeholder={
                        movementForm.fisTipi === "Stok GİRİŞ Fişi"
                          ? "Örn: Anadolu Isı A.Ş."
                          : "Örn: Ahmet Yılmaz"
                      }
                      className={inputCls}
                    />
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

                {selectedMovementStock && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-xs">
                    <div>
                      <span className="text-slate-500">Stok Değişimi: </span>
                      <span className="font-semibold text-slate-700">
                        {selectedMovementStock.quantity} → {previewNewQty}{" "}
                        {selectedMovementStock.unit}
                      </span>
                    </div>
                    <div className="font-bold text-[#0f294a]">
                      Toplam:{" "}
                      {formatMoney(
                        (Number(movementForm.miktar) || 0) *
                          (Number(movementForm.birimFiyat) || 0)
                      )}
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
                    className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-sm font-semibold text-white shadow-xs disabled:opacity-60 ${
                      movementForm.fisTipi === "Stok GİRİŞ Fişi"
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : "bg-rose-600 hover:bg-rose-700"
                    }`}
                  >
                    <Save className="h-4 w-4" />
                    {saving ? "İşleniyor..." : "Hareketi Kaydet"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Stok Fişi Detay Modalı */}
      {detailVoucher && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          onClick={() => setDetailVoucher(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Detail Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    getVoucherDirection(detailVoucher.fisTipi) === "giris"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {getVoucherDirection(detailVoucher.fisTipi) === "giris" ? (
                    <ArrowDownLeft className="h-5 w-5" />
                  ) : (
                    <ArrowUpRight className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[#0f294a]">
                      Stok Fişi Detayı — {formatVoucherNo(detailVoucher)}
                    </h2>
                    {getVoucherDirection(detailVoucher.fisTipi) === "giris" ? (
                      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        Giriş
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                        Çıkış
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {detailVoucher.fisTipi} • Tarih: {formatDateTR(detailVoucher.tarih)} • Depo:{" "}
                    {detailVoucher.depo || "Merkez Depo"}
                  </p>
                </div>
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
            <div className="flex items-center justify-between border-t border-slate-100 bg-white px-6 py-3.5">
              <button
                type="button"
                onClick={() => deleteVoucher(detailVoucher)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" /> Fişi Sil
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
