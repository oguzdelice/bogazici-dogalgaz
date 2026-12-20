"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, Trash2, X } from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import {
  ACTIVE_SALE_STAGES,
  SaleDetailDrawer,
  formatDateTR,
  getStageDef,
  normalizePaymentMethod,
} from "@/components/modules/SaleDetailDrawer";
import { STANDARD_STEP_LIBRARY } from "@/lib/gaspro-menus";
import type { Sale } from "@/types/gaspro";

const PAGE_SIZE = 50;

type DrawerState =
  | { mode: "new"; customerId: number | null; sessionKey: number }
  | { mode: "edit"; saleId: number; sessionKey: number }
  | null;

function closedFilterFromUrl(
  kapaliParam: string | null,
  durumParam: string | null,
  hasCustomerFilter = false
): string {
  if (kapaliParam !== null) return kapaliParam;
  if (durumParam === "tamam" || durumParam === "kapali") return "1";
  if (durumParam === "tumu" || durumParam === "all") return "all";
  if (durumParam === "aktif") return "0";
  if (hasCustomerFilter) return "all";
  return "0";
}

function formatSaleCodeLabel(
  saleCode?: string | null,
  satisIsAdi?: string | null,
  fallback = ""
): string {
  const code = (saleCode || "").trim();
  const name = (satisIsAdi || "").trim();
  if (code && name) {
    const codeLow = code.toLocaleLowerCase("tr-TR");
    const nameLow = name.toLocaleLowerCase("tr-TR");
    if (codeLow.includes(nameLow)) return code;
    if (nameLow.includes(codeLow)) return name;
    return `${code} — ${name}`;
  }
  return code || name || fallback;
}

function SatislarContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const agacParam = searchParams.get("agac");
  const kapaliParam = searchParams.get("kapali");
  const durumParam = searchParams.get("durum");
  const kodParam = searchParams.get("kod") || "";
  const araParam = searchParams.get("ara") || "";
  const yeniParam = searchParams.get("yeni");
  const idParam = searchParams.get("id");
  const customerIdParam = searchParams.get("customerId");

  const parsedCustomerId =
    customerIdParam && Number.isFinite(Number(customerIdParam))
      ? Number(customerIdParam)
      : null;
  const parsedSaleId =
    idParam && Number.isFinite(Number(idParam)) ? Number(idParam) : null;
  const urlCustomerFilterId = yeniParam === "1" ? null : parsedCustomerId;

  const { data, refresh, registerHandlers, showToast, confirmDelete } =
    useGasPro();

  const [stageFilter, setStageFilter] = useState(agacParam || "all");
  const [closedFilter, setClosedFilter] = useState(() =>
    closedFilterFromUrl(
      kapaliParam,
      durumParam,
      urlCustomerFilterId !== null || araParam.trim().length > 0
    )
  );
  const [customerFilterId, setCustomerFilterId] = useState<number | null>(
    urlCustomerFilterId
  );
  const [search, setSearch] = useState(araParam);
  const [page, setPage] = useState(1);
  const [drawer, setDrawer] = useState<DrawerState>(() => {
    if (yeniParam === "1") {
      return { mode: "new", customerId: parsedCustomerId, sessionKey: 1 };
    }
    if (parsedSaleId !== null) {
      return { mode: "edit", saleId: parsedSaleId, sessionKey: 1 };
    }
    return null;
  });

  // Sync sidebar & report URL filters (?agac=, ?durum=aktif|tamam, ?kapali=, ?ara=, ?customerId=) during render
  const filterKey = `${agacParam ?? ""}|${kapaliParam ?? ""}|${durumParam ?? ""}|${araParam}|${urlCustomerFilterId ?? ""}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setStageFilter(agacParam || "all");
    setClosedFilter(
      closedFilterFromUrl(
        kapaliParam,
        durumParam,
        urlCustomerFilterId !== null || araParam.trim().length > 0
      )
    );
    setCustomerFilterId(urlCustomerFilterId);
    setSearch(araParam);
    setPage(1);
    if (yeniParam !== "1" && parsedSaleId === null) {
      setDrawer(null);
    }
  }

  // ?yeni=1 opens the new sale drawer; ?id=<saleId> opens that sale's edit drawer
  const drawerUrlKey = `${yeniParam ?? ""}|${yeniParam === "1" ? customerIdParam ?? "" : ""}|${idParam ?? ""}`;
  const [prevDrawerUrlKey, setPrevDrawerUrlKey] = useState(drawerUrlKey);
  if (prevDrawerUrlKey !== drawerUrlKey) {
    setPrevDrawerUrlKey(drawerUrlKey);
    if (yeniParam === "1") {
      setDrawer((prev) => ({
        mode: "new",
        customerId: parsedCustomerId,
        sessionKey: (prev?.sessionKey || 0) + 1,
      }));
    } else if (parsedSaleId !== null) {
      setDrawer((prev) => ({
        mode: "edit",
        saleId: parsedSaleId,
        sessionKey: (prev?.sessionKey || 0) + 1,
      }));
    } else {
      setDrawer(null);
    }
  }

  // Close drawer and drop one-shot drawer params so sidebar / jump links work again
  const closeDrawer = useCallback(() => {
    setDrawer(null);
    const isNewFromUrl = searchParams.get("yeni") === "1";
    if (searchParams.has("yeni") || searchParams.has("id") || isNewFromUrl) {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("yeni");
      next.delete("id");
      if (isNewFromUrl) {
        next.delete("customerId");
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
  }, [searchParams, router, pathname]);

  const clearCustomerFilter = useCallback(() => {
    setCustomerFilterId(null);
    setPage(1);
    if (searchParams.has("customerId")) {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("customerId");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
  }, [searchParams, router, pathname]);

  const clearKodFilter = useCallback(() => {
    if (searchParams.has("kod")) {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("kod");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
  }, [searchParams, router, pathname]);

  const sales = useMemo(() => data?.sales || [], [data?.sales]);

  // Base scope by Aktif / Kapanmış / Tümü (used for live stage pill counts)
  const scopedByStatus = useMemo(() => {
    return sales.filter((s) => {
      if (closedFilter === "0" && (s.closed || s.iptal)) return false;
      if (closedFilter === "1" && (!s.closed || s.iptal)) return false;
      if (customerFilterId !== null && s.customerId !== customerFilterId) {
        return false;
      }
      return true;
    });
  }, [sales, closedFilter, customerFilterId]);

  const activeCustomerFilterName = useMemo(() => {
    if (customerFilterId === null) return null;
    const cust = (data?.customers || []).find((c) => c.id === customerFilterId);
    if (cust?.fullName) return cust.fullName;
    const fromSale = sales.find((s) => s.customerId === customerFilterId);
    return fromSale?.customerName || `#${customerFilterId}`;
  }, [customerFilterId, data?.customers, sales]);

  const getEffectiveStage = (s: Sale): { code: number; label: string; allDone: boolean } => {
    if (s.closed || s.stageName === "Tamamlandı") {
      return { code: s.stageCode, label: "Tamamlandı", allDone: true };
    }
    const known = ACTIVE_SALE_STAGES.find((st) => st.stageKey === s.stageCode);
    return {
      code: s.stageCode,
      label: known ? known.label : s.stageName || `Aşama ${s.stageCode}`,
      allDone: false,
    };
  };

  const stageCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const s of scopedByStatus) {
      const eff = getEffectiveStage(s);
      if (!eff.allDone) {
        map[eff.code] = (map[eff.code] || 0) + 1;
      }
    }
    return map;
  }, [scopedByStatus]);

  const visibleStagePills = useMemo(() => {
    const pills = [...ACTIVE_SALE_STAGES];
    const seen = new Set(pills.map((p) => p.stageKey));
    const extraMeta = new Map<number, { label: string; dept: string }>();
    for (const std of STANDARD_STEP_LIBRARY) {
      if (!seen.has(std.stageKey)) {
        extraMeta.set(std.stageKey, { label: std.label, dept: std.dept });
      }
    }
    for (const c of data?.catalogs || []) {
      if (c.catalogKey === "is_kodu_adimlari" && c.active !== false && c.description) {
        try {
          const arr = JSON.parse(c.description) as Array<{
            stageKey: number;
            label: string;
            dept?: string;
          }>;
          if (Array.isArray(arr)) {
            for (const st of arr) {
              if (st.stageKey && st.label && !seen.has(st.stageKey) && !extraMeta.has(st.stageKey)) {
                extraMeta.set(st.stageKey, {
                  label: st.label,
                  dept: st.dept || "Operasyon",
                });
              }
            }
          }
        } catch {
          // ignore malformed custom step JSON
        }
      }
    }
    for (const [stageKey, meta] of extraMeta.entries()) {
      if ((stageCounts[stageKey] || 0) > 0 || String(stageKey) === stageFilter) {
        seen.add(stageKey);
        pills.push({
          stageKey,
          label: meta.label.replace(/\s*Tarihi$/i, ""),
          fullLabel: meta.label,
          dept: meta.dept,
          badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100",
          pillActiveClass: "border-indigo-600 bg-indigo-600 text-white shadow-xs",
        });
      }
    }
    return pills;
  }, [stageCounts, stageFilter, data?.catalogs]);

  const activeJobCodeMeta = useMemo(() => {
    if (!kodParam) return null;
    const found = (data?.catalogs || []).find((c) => {
      if (c.catalogKey !== "satis_kodlari") return false;
      const desc = (c.description || "").trim();
      const nm = (c.name || "").trim();
      const m = desc.match(/Kod:\s*(\d+)/i);
      const code = m ? m[1] : /^\d+$/.test(nm) ? nm : nm;
      return code === kodParam;
    });
    if (!found) return { code: kodParam, title: "" };
    const nm = (found.name || "").trim();
    const desc = (found.description || "").trim();
    const title = /^\d+$/.test(nm) ? desc.replace(/^Kod:\s*\d+\s*\|?\s*/i, "").trim() : nm;
    return { code: kodParam, title };
  }, [kodParam, data?.catalogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedByStatus.filter((s) => {
      if (stageFilter !== "all") {
        const eff = getEffectiveStage(s);
        if (eff.allDone || String(eff.code) !== stageFilter) {
          return false;
        }
      }
      if (kodParam) {
        const sc = (s.saleCode || "").trim();
        const isAdi = (s.satisIsAdi || "").trim().toLowerCase();
        const codeMatch =
          sc === kodParam ||
          sc.startsWith(`${kodParam} `) ||
          sc.startsWith(`${kodParam}-`) ||
          sc.startsWith(`${kodParam}—`);
        const titleMatch =
          activeJobCodeMeta?.title &&
          isAdi.includes(activeJobCodeMeta.title.toLowerCase());
        if (!codeMatch && !titleMatch) return false;
      }
      if (q) {
        return (
          s.customerName.toLowerCase().includes(q) ||
          (s.phone || "").toLowerCase().includes(q) ||
          s.saleNo.toLowerCase().includes(q) ||
          (s.igdasProjectCode || "").toLowerCase().includes(q) ||
          (s.aboneNo || "").toLowerCase().includes(q) ||
          (s.ustasi || "").toLowerCase().includes(q) ||
          (s.satisIsAdi || "").toLowerCase().includes(q) ||
          (s.saleCode || "").toLowerCase().includes(q) ||
          (s.neighborhood || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scopedByStatus, stageFilter, kodParam, activeJobCodeMeta, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedSales = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  );

  const openNewDrawer = (custId: number | null = null) => {
    setDrawer((prev) => ({
      mode: "new",
      customerId: custId,
      sessionKey: (prev?.sessionKey || 0) + 1,
    }));
  };

  const openEditDrawer = (sale: Sale) => {
    setDrawer((prev) => ({
      mode: "edit",
      saleId: sale.id,
      sessionKey: (prev?.sessionKey || 0) + 1,
    }));
  };

  useEffect(() => {
    registerHandlers({
      onNew: () => openNewDrawer(null),
      onCancel: () => closeDrawer(),
      onExportCsv: () => {
        exportRowsToCsv(
          "bogazici-dogalgaz-isler",
          [
            "İş No",
            "Tarih",
            "Müşteri",
            "Telefon",
            "İş Tipi",
            "Usta",
            "Aşama",
            "Proje No",
            "Toplam (₺)",
            "Ödenen (₺)",
            "Kalan (₺)",
          ],
          filtered.map((s) => [
            s.saleNo,
            formatDateTR(s.saleDate),
            s.customerName,
            s.phone || "",
            formatSaleCodeLabel(s.saleCode, s.satisIsAdi, ""),
            s.ustasi || "",
            getStageDef(s.stageCode).label,
            s.igdasProjectCode || "",
            s.totalAmount,
            s.paidAmount,
            Math.max(0, s.totalAmount - s.paidAmount),
          ])
        );
        showToast("İşler & Satışlar listesi Excel (CSV) olarak indirildi.");
      },
    });
    return () => registerHandlers({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered.length]);

  const deleteSale = (sale: Sale) => {
    confirmDelete(
      `"${sale.saleNo} — ${sale.customerName}" iş kaydını silmek istediğinize emin misiniz?`,
      async () => {
        try {
          const res = await fetch(`/api/gaspro/sales?id=${sale.id}`, {
            method: "DELETE",
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || "İş kaydı silinemedi.");
          }
          if (drawer?.mode === "edit" && drawer.saleId === sale.id) {
            setDrawer(null);
          }
          await refresh();
          showToast(`${sale.saleNo} iş kaydı silindi.`);
        } catch (error) {
          showToast(
            error instanceof Error
              ? error.message
              : "İş kaydı silinirken bir hata oluştu."
          );
        }
      }
    );
  };

  const activeEditSale =
    drawer?.mode === "edit"
      ? sales.find((s) => s.id === drawer.saleId) || null
      : null;

  if (drawer && (drawer.mode === "new" || activeEditSale)) {
    return (
      <SaleDetailDrawer
        key={drawer.sessionKey}
        sale={drawer.mode === "edit" ? activeEditSale : null}
        initialCustomerId={drawer.mode === "new" ? drawer.customerId : null}
        onClose={closeDrawer}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 border-l-4 border-l-[#0f294a] bg-white p-4 sm:p-5">
        <h1 className="text-xl font-bold tracking-tight text-[#0f294a]">
          İşler &amp; Satışlar
        </h1>

        <button
          type="button"
          onClick={() => openNewDrawer(null)}
          className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0f294a] px-4 text-sm font-semibold text-white transition hover:bg-[#1a3a63]"
        >
          + Yeni İş Başlat
        </button>
      </div>

      {/* Filters Card: 6 SİDAŞ Stage Pills + Status Segmented Control + Instant Search */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        {/* 6 SİDAŞ Stage Filter Pills (only relevant for Aktif / Tümü) */}
        {closedFilter !== "1" && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStageFilter("all");
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                stageFilter === "all"
                  ? "border-[#0f294a] bg-[#0f294a] text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span>Tümü</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[11px] ${
                  stageFilter === "all"
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/80 text-slate-700"
                }`}
              >
                {scopedByStatus.length}
              </span>
            </button>

            {visibleStagePills.map((st) => {
              const active = stageFilter === String(st.stageKey);
              const count = stageCounts[st.stageKey] || 0;
              return (
                <button
                  key={st.stageKey}
                  type="button"
                  onClick={() => {
                    setStageFilter(active ? "all" : String(st.stageKey));
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                    active ? st.pillActiveClass : st.badgeClass
                  }`}
                >
                  <span>{st.label}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] ${
                      active
                        ? "bg-white/25 text-white"
                        : "bg-white/80 text-current"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Status Segmented Control + Instant Search */}
        <div className={`flex flex-wrap items-center justify-between gap-3 ${closedFilter !== "1" ? "pt-2 border-t border-slate-100" : ""}`}>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              {(
                [
                  { value: "0", label: "Aktif" },
                  { value: "1", label: "Kapanmış" },
                  { value: "all", label: "Tümü" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setClosedFilter(opt.value);
                    setStageFilter("all");
                    setPage(1);
                    const sp = new URLSearchParams(searchParams.toString());
                    sp.delete("kapali");
                    sp.delete("agac");
                    if (opt.value === "0") sp.set("durum", "aktif");
                    else if (opt.value === "1") sp.set("durum", "tamam");
                    else sp.set("durum", "tumu");
                    const qs = sp.toString();
                    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
                  }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                    closedFilter === opt.value
                      ? "bg-white text-[#0f294a] shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {activeCustomerFilterName && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">
                Müşteri: {activeCustomerFilterName}
                <button
                  type="button"
                  onClick={clearCustomerFilter}
                  aria-label="Müşteri filtresini kaldır"
                  className="rounded p-0.5 text-blue-600 hover:bg-blue-100 hover:text-blue-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            )}

            {kodParam && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                İş Kodu: {kodParam}
                {activeJobCodeMeta?.title ? ` — ${activeJobCodeMeta.title}` : ""}
                <button
                  type="button"
                  onClick={clearKodFilter}
                  aria-label="İş kodu filtresini kaldır"
                  className="rounded p-0.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            )}
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Müşteri, telefon, iş no, proje no, usta..."
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-9 text-sm text-slate-900 focus:border-[#1d4ed8] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                aria-label="Aramayı temizle"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-100/90 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3.5 whitespace-nowrap">İş No</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Tarih</th>
                <th className="px-4 py-3.5 whitespace-nowrap">
                  Müşteri &amp; Tel
                </th>
                <th className="px-4 py-3.5 whitespace-nowrap">
                  İş Tipi / Usta
                </th>
                <th className="px-4 py-3.5 whitespace-nowrap">Aşama</th>
                <th className="px-4 py-3.5 text-right whitespace-nowrap">
                  Toplam / Kalan
                </th>
                <th className="px-4 py-3.5 text-right whitespace-nowrap">
                  İşlemler
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedSales.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-12 text-center text-sm text-slate-400"
                  >
                    Seçili filtrelere uygun iş kaydı bulunamadı.
                  </td>
                </tr>
              ) : (
                paginatedSales.map((s) => {
                  const remaining = Math.max(0, s.totalAmount - s.paidAmount);
                  const eff = getEffectiveStage(s);
                  const stDef = getStageDef(eff.code);
                  const stepsList = s.steps || [];
                  const doneCount = stepsList.filter((st) => st.tamamlandi).length;
                  const allStepsDone = eff.allDone;
                  const currentStageLabel = eff.label;
                  const payMethod = normalizePaymentMethod(
                    s.odemeSekli || s.kabulOdemeSekli
                  );
                  return (
                    <tr
                      key={s.id}
                      onClick={() => openEditDrawer(s)}
                      className="cursor-pointer transition hover:bg-blue-50/40"
                    >
                      <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                        <div className="font-mono text-xs font-bold text-[#0f294a]">
                          {s.saleNo}
                        </div>
                        {s.igdasProjectCode && (
                          <div className="font-mono text-[11px] text-slate-400">
                            {s.igdasProjectCode}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-middle whitespace-nowrap text-slate-600">
                        {formatDateTR(s.saleDate)}
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <div className="font-semibold text-slate-900">
                          {s.customerName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {s.phone || "-"}
                          {s.neighborhood ? ` • ${s.neighborhood}` : ""}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <div className="font-medium text-slate-800">
                          {formatSaleCodeLabel(s.saleCode, s.satisIsAdi, "-")}
                        </div>
                        <div className="text-xs text-slate-500">
                          {s.ustasi || "Usta atanmadı"} •{" "}
                          <span className="font-semibold text-slate-600">
                            {payMethod}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <div className="flex items-center gap-1.5">
                            {allStepsDone ? (
                              <span className="inline-flex h-7 w-48 items-center justify-center rounded-md border border-emerald-300 bg-emerald-50 px-3 text-center text-xs font-semibold text-emerald-800">
                                <span className="truncate">
                                  Tamamlandı{stepsList.length > 0 ? ` (${stepsList.length}/${stepsList.length})` : ""}
                                </span>
                              </span>
                            ) : (
                              <span
                                className={`inline-flex h-7 w-48 items-center justify-center rounded-md border px-3 text-center text-xs font-semibold ${stDef.badgeClass}`}
                              >
                                <span className="truncate">{currentStageLabel}</span>
                              </span>
                            )}
                          </div>
                          {!allStepsDone && stepsList.length > 0 && (
                            <span className="pl-1 text-[11px] font-medium text-slate-500">
                              SİDAŞ: {doneCount}/{stepsList.length} tamamlandı
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {s.totalAmount.toLocaleString("tr-TR")} ₺
                        </div>
                        {s.totalAmount <= 0 && s.paidAmount <= 0 ? (
                          <div className="text-xs font-medium text-slate-400">
                            Tutar girilmedi
                          </div>
                        ) : remaining > 0 ? (
                          <div className="text-xs font-semibold text-rose-600">
                            Kalan: {remaining.toLocaleString("tr-TR")} ₺
                            {s.paidAmount > 0 && (
                              <span className="ml-1 font-normal text-emerald-700">
                                (Ödenen: {s.paidAmount.toLocaleString("tr-TR")}{" "}
                                ₺)
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="text-xs font-semibold text-emerald-600">
                            Ödendi ({s.paidAmount.toLocaleString("tr-TR")} ₺)
                          </div>
                        )}
                      </td>

                      <td
                        className="px-4 py-3.5 align-middle text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditDrawer(s)}
                            className="inline-flex h-8 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0f294a] transition hover:border-[#0f294a] hover:bg-[#0f294a] hover:text-white"
                          >
                            Aç / Yönet
                          </button>
                          <button
                            type="button"
                            aria-label={`${s.saleNo} kaydını sil`}
                            onClick={() => deleteSale(s)}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-rose-600 transition hover:bg-rose-50"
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
        {filtered.length > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
            <span>
              Toplam <strong>{filtered.length}</strong> kayıt • Sayfa{" "}
              <strong>{currentPage}</strong> / {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Önceki
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Sonraki
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SatislarPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-slate-500">Yükleniyor...</div>
      }
    >
      <SatislarContent />
    </Suspense>
  );
}
