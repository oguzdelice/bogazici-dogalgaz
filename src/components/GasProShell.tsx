"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  X,
} from "lucide-react";
import {
  MAIN_NAV_ITEMS,
  SALE_CODE_STEP_TEMPLATES,
  SALE_STEP_MENU_ORDER,
  SEARCH_OPTIONS,
  STANDARD_STEP_LIBRARY,
  type MainNavItem,
} from "@/lib/gaspro-menus";
import { useGasPro } from "@/components/GasProContext";
import type { AccountItem, CompanyRecord, Customer, Sale } from "@/types/gaspro";

interface SearchResult {
  mode: string;
  q: string;
  customers: Customer[];
  sales: Sale[];
  companies?: CompanyRecord[];
  accounts: AccountItem[];
}

/** Paths that several top-level menus point into; they must not light up an unrelated parent. */
const SHARED_PATHS = ["/raporlar", "/ayarlar"];
const DISCRIMINATING_PARAMS = ["yeni", "durum", "sekme", "agac", "tur"];

function pathOf(href: string): string {
  return href.split("?")[0];
}

function pathMatches(href: string, pathname: string): boolean {
  const path = pathOf(href);
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

function isNavItemActive(
  item: MainNavItem,
  pathname: string,
  sp: { get(name: string): string | null }
): boolean {
  if (!SHARED_PATHS.includes(pathOf(item.href)) && pathMatches(item.href, pathname)) {
    return true;
  }
  return (item.children || []).some((c) =>
    SHARED_PATHS.includes(pathOf(c.href))
      ? isHrefActive(c.href, pathname, sp)
      : pathMatches(c.href, pathname)
  );
}

function readParam(sp: { get(name: string): string | null }, key: string): string | null {
  // Legacy pages still use `tab`; the menu uses `sekme`.
  if (key === "sekme") return sp.get("sekme") ?? sp.get("tab");
  return sp.get(key);
}

function isHrefActive(
  href: string,
  pathname: string,
  sp: { get(name: string): string | null }
): boolean {
  if (pathOf(href) !== pathname) return false;
  const want = new URLSearchParams(href.split("?")[1] || "");
  const wantKeys = DISCRIMINATING_PARAMS.filter((k) => want.has(k));
  if (wantKeys.length === 0) {
    return DISCRIMINATING_PARAMS.every((k) => !readParam(sp, k));
  }
  return wantKeys.every((k) => readParam(sp, k) === want.get(k));
}

function cleanStepLabel(label: string): string {
  return label
    .replace(/\s*\[[A-Za-zÇĞİÖŞÜçğıöşü]\]/g, "")
    .replace(/\s*Tarihi$/i, "")
    .trim();
}

export function GasProShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const {
    data,
    counts,
    currentUser,
    logout,
    getHandlers,
    toast,
    showToast,
    dismissToast,
    confirmDialog,
    closeConfirm,
  } = useGasPro();
  const [deleting, setDeleting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Top category search bar
  const [searchMode, setSearchMode] = useState("M");
  const [searchText, setSearchText] = useState("");
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);

  // Global Escape key handler for modals, mobile drawer, and mobile search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmDialog) {
        if (!deleting) closeConfirm();
        return;
      }
      if (searchResult) {
        setSearchResult(null);
        return;
      }
      if (mobileMenuOpen) {
        setMobileMenuOpen(false);
        return;
      }
      if (mobileSearchOpen) {
        setMobileSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmDialog, deleting, closeConfirm, searchResult, mobileMenuOpen, mobileSearchOpen]);

  if (pathname === "/login") {
    return (
      <>
        {children}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-md border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 shadow-sm"
          >
            <span className="break-words">{toast}</span>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Bildirimi kapat"
              className="shrink-0 rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </>
    );
  }

  const activeSalesCount = data
    ? data.sales.filter((s) => !s.closed && !s.iptal).length
    : Object.values(counts.sales || {}).reduce((sum, n) => sum + n, 0);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const runTopSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchText.trim()) {
      showToast("Lütfen aranacak bir ifade girin.");
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(
        `/api/gaspro?mode=${encodeURIComponent(searchMode)}&q=${encodeURIComponent(searchText.trim())}`
      );
      if (!res.ok) {
        showToast("Arama sırasında bir hata oluştu.");
        return;
      }
      const json = await res.json();
      setSearchResult(json);
      setMobileSearchOpen(false);
    } catch {
      showToast("Arama isteği gönderilemedi.");
    } finally {
      setSearching(false);
    }
  };

  const toggleExpanded = (id: string, currentlyOpen: boolean) => {
    setExpanded((prev) => ({ ...prev, [id]: !currentlyOpen }));
  };

  const currentAgac = searchParams.get("agac") || "";

  // Live, non-empty job steps (standard library + templates + custom steps from Ayarlar),
  // listed in the real SİDAŞ workflow order.
  const stepMap = new Map<number, string>();
  for (const st of STANDARD_STEP_LIBRARY) {
    stepMap.set(st.stageKey, st.label);
  }
  for (const list of Object.values(SALE_CODE_STEP_TEMPLATES)) {
    for (const st of list) {
      if (!stepMap.has(st.stageKey)) stepMap.set(st.stageKey, st.label);
    }
  }
  for (const c of data?.catalogs || []) {
    if (c.catalogKey === "is_kodu_adimlari" && c.active !== false && c.description) {
      try {
        const arr = JSON.parse(c.description) as Array<{ stageKey: number; label: string }>;
        if (Array.isArray(arr)) {
          for (const st of arr) {
            if (st.stageKey && st.label && !stepMap.has(st.stageKey)) {
              stepMap.set(st.stageKey, st.label);
            }
          }
        }
      } catch {
        // ignore malformed custom step definitions
      }
    }
  }
  const getEffectiveStageCode = (s: Sale): number | null => {
    if (s.closed || s.iptal || s.stageName === "Tamamlandı") return null;
    return s.stageCode;
  };
  const stepRank = (key: number): number => {
    const i = SALE_STEP_MENU_ORDER.indexOf(key);
    return i === -1 ? SALE_STEP_MENU_ORDER.length + key : i;
  };
  const sidebarSteps = Array.from(stepMap.entries())
    .map(([stageKey, label]) => ({
      stageKey,
      label: cleanStepLabel(label),
      count: (data?.sales || []).filter(
        (s) => !s.closed && !s.iptal && getEffectiveStageCode(s) === stageKey
      ).length,
    }))
    .filter((st) => st.count > 0)
    .sort((a, b) => stepRank(a.stageKey) - stepRank(b.stageKey));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0f294a] text-slate-100 select-none border-r border-[#0a1d36]">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <Link
          href="/"
          className="flex items-center"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div>
            <div className="text-sm font-bold tracking-tight text-white leading-tight">
              Boğaziçi Doğalgaz
            </div>
            <div className="text-[11px] font-medium text-slate-300">
              İş Takip &amp; Muhasebe
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Menüyü kapat"
          className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Legacy menu.aspx 1:1 expandable navigation */}
      <nav aria-label="Ana menü" className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {MAIN_NAV_ITEMS.map((item) => {
          const isActive = isNavItemActive(item, pathname, searchParams);
          const showBadge = item.badgeKey === "activeSales";
          const hasChildren = !!item.children && item.children.length > 0;
          const isOpen = hasChildren ? (expanded[item.id] ?? isActive) : false;

          const rowClass = `flex w-full items-center justify-between gap-1 rounded-md text-sm font-semibold transition-colors ${
            isActive
              ? "bg-[#1e3a5f] text-white border-l-2 border-sky-400"
              : "text-slate-200 hover:bg-white/10 hover:text-white"
          }`;

          const labelContent = <span className="truncate">{item.label}</span>;

          const badge = showBadge ? (
            <span
              suppressHydrationWarning
              className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-bold ${
                isActive
                  ? "bg-white/20 text-white"
                  : "bg-white/10 text-slate-200"
              }`}
            >
              {activeSalesCount}
            </span>
          ) : null;

          if (!hasChildren) {
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={`${rowClass} px-3 py-2`}
              >
                <span className="flex min-w-0 items-center">{labelContent}</span>
                {badge}
              </Link>
            );
          }

          return (
            <div key={item.id} className="space-y-0.5">
              <div className={rowClass}>
                <Link
                  href={item.href}
                  onClick={() => {
                    setExpanded((prev) => ({ ...prev, [item.id]: true }));
                    setMobileMenuOpen(false);
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className="flex min-w-0 flex-1 items-center py-2 pl-3"
                >
                  {labelContent}
                </Link>
                <span className="flex shrink-0 items-center gap-1 pr-1.5">
                  {badge}
                  <button
                    type="button"
                    onClick={() => toggleExpanded(item.id, isOpen)}
                    aria-expanded={isOpen}
                    aria-label={`${item.label} alt menüsünü ${isOpen ? "kapat" : "aç"}`}
                    className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/15"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 text-slate-200" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-300" />
                    )}
                  </button>
                </span>
              </div>

              {isOpen && (
                <div className="ml-3 max-h-96 space-y-0.5 overflow-y-auto border-l border-white/15 pl-3 pt-0.5 pr-1">
                  {item.children!.map((sub) => {
                    if (sub.slot === "sale-steps") {
                      return sidebarSteps.map((st) => {
                        const subActive =
                          pathname === "/satislar" && currentAgac === String(st.stageKey);
                        return (
                          <Link
                            key={`step-${st.stageKey}`}
                            href={`/satislar?agac=${st.stageKey}`}
                            onClick={() => setMobileMenuOpen(false)}
                            title={st.label}
                            className={`flex items-center justify-between gap-2 rounded px-2.5 py-1.5 text-xs transition-colors ${
                              subActive
                                ? "bg-[#1e3a5f] font-semibold text-white"
                                : "text-slate-300 hover:bg-white/10 hover:text-white"
                            }`}
                          >
                            <span className="truncate">{st.label}</span>
                            <span
                              suppressHydrationWarning
                              className="shrink-0 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-slate-200"
                            >
                              {st.count}
                            </span>
                          </Link>
                        );
                      });
                    }
                    const subActive = isHrefActive(sub.href, pathname, searchParams);
                    return (
                      <Link
                        key={sub.id}
                        href={sub.href}
                        onClick={() => setMobileMenuOpen(false)}
                        aria-current={subActive ? "page" : undefined}
                        className={`block rounded px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          subActive
                            ? "bg-[#1e3a5f] text-white"
                            : "text-slate-300 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        {sub.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom Status Bar */}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#0a1d36] px-5 py-3 text-xs font-medium text-slate-300">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
          <span className="truncate">AES-256 Şifreli • Çevrimiçi</span>
        </div>
        <span className="shrink-0 font-semibold text-slate-200">@oguzdelice</span>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-slate-100 text-slate-900">
      {/* Desktop Left Sidebar */}
      {sidebarOpen && (
        <aside className="hidden lg:block w-64 shrink-0 print:hidden">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gezinme menüsü"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[85vw] shadow-lg">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Header Bar */}
        <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-300 bg-white px-4 sm:px-6 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setMobileMenuOpen(true);
                else setSidebarOpen((v) => !v);
              }}
              title="Menüyü Aç / Kapat"
              aria-label="Menüyü aç veya kapat"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Menü
            </button>
            <span className={`inline-flex items-center truncate rounded-md bg-[#0f294a] px-3 py-1.5 text-xs font-bold text-white sm:text-sm ${sidebarOpen ? "lg:hidden" : ""}`}>
              <span className="truncate">Boğaziçi Doğalgaz</span>
            </span>
          </div>

          {/* Desktop/Tablet Category Search Bar */}
          <form onSubmit={runTopSearch} className="hidden sm:flex flex-1 max-w-lg items-center gap-2">
            <select
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value)}
              aria-label="Arama kategorisi"
              className="h-9 rounded-md border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 focus:border-[#0f294a] focus:bg-white focus:outline-none"
            >
              {SEARCH_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                aria-label="Arama ifadesi"
                placeholder="Müşteri, abone no, telefon ara..."
                className="h-9 w-full rounded-md border border-slate-300 bg-white pl-3 pr-14 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f294a] focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching}
                title="Ara"
                aria-label="Ara"
                className="absolute right-1 top-1 flex h-7 items-center justify-center rounded bg-[#0f294a] px-2.5 text-xs font-semibold text-white hover:bg-[#1e3a5f] disabled:opacity-60 transition-colors"
              >
                Ara
              </button>
            </div>
          </form>

          {/* Right Actions & User Badge */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              title="Ara"
              aria-label={mobileSearchOpen ? "Arama çubuğunu kapat" : "Arama çubuğunu aç"}
              aria-expanded={mobileSearchOpen}
              className="flex h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:hidden"
            >
              {mobileSearchOpen ? <X className="h-4 w-4" /> : "Ara"}
            </button>
            <button
              type="button"
              onClick={() => {
                const fn = getHandlers().onExportCsv;
                if (fn) fn();
                else showToast("Excel çıktısı için bir liste ekranında tıklayın.");
              }}
              title="Excel'e Çıkar"
              aria-label="Excel'e çıkar"
              className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              title="Yazdır / PDF"
              aria-label="Yazdır veya PDF"
              className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Yazdır
            </button>

            <div className="ml-1 flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
              <span className="hidden md:inline max-w-[140px] truncate text-slate-800">
                {currentUser?.fullName || currentUser?.username || "Kullanıcı"}
              </span>
              <span
                className={`hidden sm:inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold ${
                  currentUser?.role === "ADMIN"
                    ? "bg-[#0f294a] text-white"
                    : "bg-slate-200 text-slate-800"
                }`}
              >
                {currentUser?.role === "ADMIN" ? "Yönetici" : "Kullanıcı"}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              title="Çıkış Yap"
              aria-label="Çıkış Yap"
              className="inline-flex h-9 items-center rounded-md border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 hover:text-rose-800 disabled:opacity-60"
            >
              Çıkış Yap
            </button>
          </div>
        </header>

        {/* Mobile Search Bar Drawer (<640px) */}
        {mobileSearchOpen && (
          <form
            onSubmit={runTopSearch}
            className="flex items-center gap-2 border-b border-slate-300 bg-white px-4 py-3 sm:hidden print:hidden"
          >
            <select
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value)}
              aria-label="Arama kategorisi"
              className="h-9 rounded-md border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 focus:border-[#0f294a] focus:bg-white focus:outline-none"
            >
              {SEARCH_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                aria-label="Arama ifadesi"
                placeholder="Müşteri, abone no, telefon ara..."
                autoFocus
                className="h-9 w-full rounded-md border border-slate-300 bg-white pl-3 pr-14 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f294a] focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching}
                title="Ara"
                aria-label="Ara"
                className="absolute right-1 top-1 flex h-7 items-center justify-center rounded bg-[#0f294a] px-2.5 text-xs font-semibold text-white hover:bg-[#1e3a5f] disabled:opacity-60"
              >
                Ara
              </button>
            </div>
          </form>
        )}

        {/* Main Scrollable Content */}
        <main className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      {/* Global Search Results Modal */}
      {searchResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setSearchResult(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="search-modal-title"
            className="w-full max-w-3xl rounded-md border border-slate-300 bg-white shadow-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-300 bg-slate-50 px-5 py-3.5">
              <h2 id="search-modal-title" className="text-sm font-bold text-slate-900">
                Arama Sonuçları — &ldquo;{searchResult.q}&rdquo; (
                {SEARCH_OPTIONS.find((o) => o.code === searchResult.mode)?.label})
              </h2>
              <button
                type="button"
                onClick={() => setSearchResult(null)}
                aria-label="Arama sonuçlarını kapat"
                className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-5 space-y-5 text-sm">
              {searchResult.customers.length === 0 &&
              searchResult.sales.length === 0 &&
              (searchResult.companies || []).length === 0 &&
              searchResult.accounts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center space-y-2.5">
                  <div className="text-base font-bold text-slate-900">
                    Aradığınız kayıt sistemde bulunamadı.
                  </div>
                  <p className="text-xs text-slate-600">
                    <strong>{SEARCH_OPTIONS.find((o) => o.code === searchResult.mode)?.label}</strong>{" "}
                    bölümünde &ldquo;{searchResult.q}&rdquo; ile eşleşen bir kayıt yok.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchResult(null)}
                    className="mt-2 rounded-md bg-[#0f294a] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1e3a5f]"
                  >
                    Kapat
                  </button>
                </div>
              ) : (
                <>
                  {(searchResult.companies || []).length > 0 && (
                    <div>
                      <h3 className="mb-2 font-bold text-slate-800">
                        Ustalar / Firmalar ({(searchResult.companies || []).length})
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                            <tr>
                              <th className="px-3.5 py-2.5">Kod</th>
                              <th className="px-3.5 py-2.5">Ünvan</th>
                              <th className="px-3.5 py-2.5">Yetkili</th>
                              <th className="px-3.5 py-2.5">Telefon</th>
                              <th className="px-3.5 py-2.5">Adres</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(searchResult.companies || []).map((f) => (
                              <tr
                                key={f.id}
                                tabIndex={0}
                                onClick={() => {
                                  setSearchResult(null);
                                  router.push(`/firmalar?ara=${encodeURIComponent(f.unvan)}`);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSearchResult(null);
                                    router.push(`/firmalar?ara=${encodeURIComponent(f.unvan)}`);
                                  }
                                }}
                                className="cursor-pointer hover:bg-blue-50/70 focus:outline-none focus-visible:bg-blue-50"
                              >
                                <td className="px-3.5 py-2.5 font-mono text-slate-700 whitespace-nowrap">{f.kod}</td>
                                <td className="px-3.5 py-2.5 font-semibold text-blue-700">{f.unvan}</td>
                                <td className="px-3.5 py-2.5">{f.yetkili || "-"}</td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap">{f.cepTel || f.telefon || "-"}</td>
                                <td className="px-3.5 py-2.5 text-slate-600">{f.adres || "-"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {searchResult.customers.length > 0 && (
                    <div>
                      <h3 className="mb-2 font-bold text-slate-800">
                        Müşteriler ({searchResult.customers.length})
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                            <tr>
                              <th className="px-3.5 py-2.5">Kod</th>
                              <th className="px-3.5 py-2.5">Ad Soyad</th>
                              <th className="px-3.5 py-2.5">Telefon</th>
                              <th className="px-3.5 py-2.5">Abone No</th>
                              <th className="px-3.5 py-2.5">Adres</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {searchResult.customers.map((c) => (
                              <tr
                                key={c.id}
                                tabIndex={0}
                                onClick={() => {
                                  setSearchResult(null);
                                  router.push(`/musteriler?id=${c.id}`);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSearchResult(null);
                                    router.push(`/musteriler?id=${c.id}`);
                                  }
                                }}
                                className="cursor-pointer hover:bg-blue-50/70 focus:outline-none focus-visible:bg-blue-50"
                              >
                                <td className="px-3.5 py-2.5 font-mono text-slate-700 whitespace-nowrap">{c.code}</td>
                                <td className="px-3.5 py-2.5 font-semibold text-blue-700">{c.fullName}</td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap">{c.mobile || c.phone}</td>
                                <td className="px-3.5 py-2.5 font-mono whitespace-nowrap">{c.aboneNo}</td>
                                <td className="px-3.5 py-2.5 text-slate-600">{c.address}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {searchResult.sales.length > 0 && (
                    <div>
                      <h3 className="mb-2 font-bold text-slate-800">
                        İşler &amp; Satışlar ({searchResult.sales.length})
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                            <tr>
                              <th className="px-3.5 py-2.5">Satış No</th>
                              <th className="px-3.5 py-2.5">Müşteri</th>
                              <th className="px-3.5 py-2.5">İş Adımı</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {searchResult.sales.map((s) => (
                              <tr
                                key={s.id}
                                tabIndex={0}
                                onClick={() => {
                                  setSearchResult(null);
                                  router.push(`/satislar?ara=${encodeURIComponent(s.saleNo)}`);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSearchResult(null);
                                    router.push(`/satislar?ara=${encodeURIComponent(s.saleNo)}`);
                                  }
                                }}
                                className="cursor-pointer hover:bg-blue-50/70 focus:outline-none focus-visible:bg-blue-50"
                              >
                                <td className="px-3.5 py-2.5 font-mono whitespace-nowrap">{s.saleNo}</td>
                                <td className="px-3.5 py-2.5 font-semibold text-blue-700">{s.customerName}</td>
                                <td className="px-3.5 py-2.5">{s.stageName}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {searchResult.accounts.length > 0 && (
                    <div>
                      <h3 className="mb-2 font-bold text-slate-800">
                        Hesaplar ({searchResult.accounts.length})
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                            <tr>
                              <th className="px-3.5 py-2.5">Hesap Kodu</th>
                              <th className="px-3.5 py-2.5">Ünvan</th>
                              <th className="px-3.5 py-2.5">Tip</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {searchResult.accounts.map((a) => (
                              <tr
                                key={a.id}
                                tabIndex={0}
                                onClick={() => {
                                  setSearchResult(null);
                                  router.push("/hesaplar");
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSearchResult(null);
                                    router.push("/hesaplar");
                                  }
                                }}
                                className="cursor-pointer hover:bg-blue-50/70 focus:outline-none focus-visible:bg-blue-50"
                              >
                                <td className="px-3.5 py-2.5 font-mono whitespace-nowrap">{a.code}</td>
                                <td className="px-3.5 py-2.5 font-semibold text-blue-700">{a.name}</td>
                                <td className="px-3.5 py-2.5">{a.type}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Delete Confirmation Modal */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => {
            if (!deleting) closeConfirm();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            className="w-full max-w-md rounded-md border border-slate-300 bg-white shadow-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-slate-300 bg-rose-50 px-5 py-3.5">
              <h2 id="confirm-modal-title" className="text-base font-bold text-slate-900">
                {confirmDialog.title}
              </h2>
              <p className="text-xs font-medium text-rose-700">Bu işlem geri alınamaz</p>
            </div>
            <div className="px-5 py-4 text-sm text-slate-700">
              {confirmDialog.message}
            </div>
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-300 bg-slate-50 px-5 py-3">
              <button
                type="button"
                disabled={deleting}
                onClick={closeConfirm}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                İptal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await confirmDialog.onConfirm();
                  } finally {
                    setDeleting(false);
                    closeConfirm();
                  }
                }}
                className="rounded-md bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? "Siliniyor..." : "Sil"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-md border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 shadow-sm"
        >
          <span className="break-words">{toast}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Bildirimi kapat"
            className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
