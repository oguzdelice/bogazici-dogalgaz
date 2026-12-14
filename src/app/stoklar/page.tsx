"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  Edit3,
  History,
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
import type { StockItem } from "@/types/gaspro";

type MainTab = "kartlar" | "fisler";
type ModalMode = "product" | "movement";
type MovementType = "Stok GİRİŞ Fişi" | "Stok ÇIKIŞ Fişi";
type StockAlertFilter = "all" | "out_of_stock" | "critical" | "low_all";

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
  aciklama: string;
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
  const tabParam = searchParams.get("tab");

  const { data, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();
  const stocks = useMemo(() => data?.stocks || [], [data?.stocks]);
  const allVouchers = useMemo(() => data?.stockVouchers || [], [data?.stockVouchers]);

  const [activeTab, setActiveTab] = useState<MainTab>(
    tabParam === "fisler" ? "fisler" : "kartlar"
  );
  const [search, setSearch] = useState("");
  const [alertFilter, setAlertFilter] = useState<StockAlertFilter>("all");
  const [stockPage, setStockPage] = useState(1);
  const [voucherPage, setVoucherPage] = useState(1);

  // Unified Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("product");
  const [saving, setSaving] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT);
  const [movementForm, setMovementForm] = useState<MovementFormState>({
    fisTipi: "Stok GİRİŞ Fişi",
    stockId: "",
    miktar: 1,
    birimFiyat: 0,
    tarih: new Date().toISOString().slice(0, 10),
    aciklama: "",
  });

  // Sync URL ?tab=fisler cleanly without setState-in-effect
  const [prevTabParam, setPrevTabParam] = useState(tabParam);
  if (prevTabParam !== tabParam) {
    setPrevTabParam(tabParam);
    setActiveTab(tabParam === "fisler" ? "fisler" : "kartlar");
  }

  // Summary metrics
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
    const set = new Set<string>(["Kombiler", "Radyatörler", "Borular & Ek Parçalar", "Sayaç & Vana", "Diğer"]);
    for (const s of stocks) {
      if (s.group1 && s.group1.trim()) set.add(s.group1.trim());
    }
    return Array.from(set);
  }, [stocks]);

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

  // Only Giriş and Çıkış movements, newest first
  const movements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allVouchers
      .filter((v) => {
        const isInOrOut =
          v.fisTipi === "Stok GİRİŞ Fişi" || v.fisTipi === "Stok ÇIKIŞ Fişi";
        if (!isInOrOut) return false;
        if (!q) return true;
        const lineText = (v.lines || [])
          .map((l) => `${l.stokKodu} ${l.stokAdi}`)
          .join(" ")
          .toLowerCase();
        return (
          lineText.includes(q) ||
          (v.aciklama || "").toLowerCase().includes(q) ||
          (v.fisTipi || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.tarih || "").localeCompare(a.tarih || "") || b.id - a.id);
  }, [allVouchers, search]);

  const voucherTotalPages = Math.max(1, Math.ceil(movements.length / PAGE_SIZE));
  const currentVoucherPage = Math.min(voucherPage, voucherTotalPages);
  const paginatedMovements = useMemo(
    () =>
      movements.slice(
        (currentVoucherPage - 1) * PAGE_SIZE,
        currentVoucherPage * PAGE_SIZE
      ),
    [movements, currentVoucherPage]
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
      setModalOpen(false);
      showToast(isEdit ? "Ürün bilgileri güncellendi." : "Yeni ürün eklendi.");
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

    setSaving(true);
    try {
      const voucherRes = await fetch("/api/gaspro/stockVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTipi: movementForm.fisTipi,
          depo: "Merkez Depo",
          tarih: movementForm.tarih,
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
      setModalOpen(false);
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

  const deleteVoucher = (id: number) => {
    confirmDelete("Bu stok hareketini silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/stockVouchers?id=${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Hareket silinemedi");
        await refresh();
        showToast("Stok hareketi silindi.");
      } catch {
        showToast("Stok hareketi silinirken bir hata oluştu.");
      }
    });
  };

  useEffect(() => {
    registerHandlers({
      onNew: () => openNewProductModal(),
      onExportCsv: () => {
        exportRowsToCsv(
          "bogazici-dogalgaz-stoklar",
          ["Kod", "Ürün Adı", "Grup", "Birim", "Mevcut Stok", "Kritik Stok", "Alış Fiyatı", "Satış Fiyatı"],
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
  }, [filteredStocks.length, stocks.length]);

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
              Ürün takibi, kritik stok uyarıları ve hızlı depo giriş/çıkış hareketleri
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openMovementModal("Stok GİRİŞ Fişi")}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-200 bg-white px-4 text-sm font-semibold text-amber-800 shadow-xs hover:bg-amber-50 transition-colors"
          >
            <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
            Stok Giriş / Çıkış
          </button>
          <button
            type="button"
            onClick={openNewProductModal}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-amber-700 transition-colors"
          >
            <Plus className="h-4 w-4" /> Yeni Ürün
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
              <div className="text-sm font-bold text-slate-900">
                Stok Uyarı Şeridi
              </div>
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
                  setActiveTab("kartlar");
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
                  setActiveTab("kartlar");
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

      {/* 3 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-amber-200/70 border-t-4 border-t-amber-500 bg-gradient-to-b from-amber-50/45 to-white p-5 shadow-xs flex items-center gap-4">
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
            setActiveTab("kartlar");
            setAlertFilter((v) => (v === "low_all" ? "all" : "low_all"));
            setStockPage(1);
          }}
          className={`rounded-2xl border border-t-4 border-t-rose-500 p-5 shadow-xs flex items-center gap-4 text-left transition-colors ${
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

        <div className="rounded-2xl border border-emerald-200/70 border-t-4 border-t-emerald-500 bg-gradient-to-b from-emerald-50/45 to-white p-5 shadow-xs flex items-center gap-4">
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

      {/* Main Content Card with 2 Tabs + Search/Filter */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
        {/* Tabs & Filter Bar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("kartlar")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === "kartlar"
                  ? "bg-[#0f294a] text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <Package className="h-4 w-4" />
              Ürünler ({filteredStocks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("fisler")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === "fisler"
                  ? "bg-[#0f294a] text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <History className="h-4 w-4" />
              Son Hareketler ({movements.length})
            </button>
          </div>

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
                    : "Hareket veya ürün ara..."
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            {activeTab === "kartlar" && (
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 select-none">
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
        </div>

        {/* TAB 1: ÜRÜNLER */}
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
                          <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-500 whitespace-nowrap">
                            {s.code}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-slate-900">
                            {s.name}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                            <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {s.group1 || "Genel"}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                            {s.unit || "ADET"}
                          </td>
                          <td className="px-4 py-3.5 text-center whitespace-nowrap">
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
                          <td className="px-4 py-3.5 text-right text-slate-600 whitespace-nowrap">
                            {formatMoney(purchasePrice)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                            {formatMoney(s.unitPrice || 0)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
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
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-50 px-2 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition-colors"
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
                  Toplam {filteredStocks.length} ürün • Sayfa {currentStockPage} / {stockTotalPages}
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

        {/* TAB 2: SON HAREKETLER */}
        {activeTab === "fisler" && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-100/90 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-5 py-3.5">Tarih</th>
                    <th className="px-4 py-3.5">Tip</th>
                    <th className="px-4 py-3.5">Ürün / Açıklama</th>
                    <th className="px-4 py-3.5 text-right">Tutar</th>
                    <th className="px-5 py-3.5 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedMovements.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-12 text-center text-sm text-slate-400">
                        Henüz stok giriş veya çıkış hareketi bulunmuyor.
                      </td>
                    </tr>
                  ) : (
                    paginatedMovements.map((v) => {
                      const isEntry = v.fisTipi === "Stok GİRİŞ Fişi";
                      const firstLine = v.lines && v.lines.length > 0 ? v.lines[0] : null;
                      const lineSummary = firstLine
                        ? `${firstLine.stokAdi} (${firstLine.miktar} adet)${
                            v.lines && v.lines.length > 1 ? ` +${v.lines.length - 1} kalem` : ""
                          }`
                        : "";
                      return (
                        <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                            {formatDateTR(v.tarih)}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {isEntry ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200/80">
                                <ArrowDownLeft className="h-3.5 w-3.5" /> Giriş
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200/80">
                                <ArrowUpRight className="h-3.5 w-3.5" /> Çıkış
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            {lineSummary && (
                              <div className="font-semibold text-slate-900">{lineSummary}</div>
                            )}
                            {v.aciklama && (
                              <div className={lineSummary ? "text-xs text-slate-500" : "text-slate-700"}>
                                {v.aciklama}
                              </div>
                            )}
                            {!lineSummary && !v.aciklama && (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-slate-800 whitespace-nowrap">
                            {formatMoney(v.genelToplam || v.tutar || 0)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => deleteVoucher(v.id)}
                              title="Sil"
                              aria-label="Stok hareketini sil"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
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

            {movements.length > PAGE_SIZE && (
              <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
                <span>
                  Toplam {movements.length} hareket • Sayfa {currentVoucherPage} / {voucherTotalPages}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0f294a]">
                  {modalMode === "product"
                    ? productForm.id
                      ? "Ürünü Düzenle"
                      : "Yeni Ürün Ekle"
                    : "Stok Giriş / Çıkış"}
                </h2>
                <p className="text-xs text-slate-500">
                  {modalMode === "product"
                    ? "Temel ürün ve fiyat bilgilerini girin"
                    : "Hareket kaydedildiğinde ürün stoğu anında güncellenir"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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
                  Yeni Ürün Kartı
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
                    onClick={() => setModalOpen(false)}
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
                    {saving ? "Kaydediliyor..." : productForm.id ? "Güncelle" : "Ürünü Kaydet"}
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
                    <ArrowDownLeft className="h-4 w-4" /> Stok Giriş (+)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleMovementStockChange(movementForm.stockId, "Stok ÇIKIŞ Fişi")
                    }
                    className={`flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors ${
                      movementForm.fisTipi === "Stok ÇIKIŞ Fişi"
                        ? "border-amber-500 bg-amber-50 text-amber-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <ArrowUpRight className="h-4 w-4" /> Stok Çıkış (-)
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
                          {s.code} — {s.name} (Mevcut: {q} {s.unit}){tag}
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

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    Açıklama (İsteğe Bağlı)
                  </label>
                  <input
                    value={movementForm.aciklama}
                    onChange={(e) =>
                      setMovementForm({ ...movementForm, aciklama: e.target.value })
                    }
                    placeholder="Örn: Tedarikçi alımı veya usta teslimi..."
                    className={inputCls}
                  />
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
                      Toplam: {formatMoney((Number(movementForm.miktar) || 0) * (Number(movementForm.birimFiyat) || 0))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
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
                        : "bg-amber-600 hover:bg-amber-700"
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
