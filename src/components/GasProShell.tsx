"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Flame,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Printer,
  Search,
  Settings,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { MAIN_NAV_ITEMS, SEARCH_OPTIONS, STANDARD_STEP_LIBRARY } from "@/lib/gaspro-menus";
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

const NAV_ICONS: Record<string, React.ReactNode> = {
  "ana-sayfa": <LayoutDashboard className="h-4 w-4 shrink-0" />,
  satislar: <Briefcase className="h-4 w-4 shrink-0" />,
  musteriler: <Users className="h-4 w-4 shrink-0" />,
  stoklar: <Package className="h-4 w-4 shrink-0" />,
  kasa: <Wallet className="h-4 w-4 shrink-0" />,
  hesaplar: <Landmark className="h-4 w-4 shrink-0" />,
  firmalar: <Building2 className="h-4 w-4 shrink-0" />,
  ayarlar: <Settings className="h-4 w-4 shrink-0" />,
};

const NAV_ICON_BADGE_STYLES: Record<string, { idle: string; active: string }> = {
  "ana-sayfa": {
    idle: "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/25 group-hover:bg-sky-500/30",
    active: "bg-white/20 text-white ring-1 ring-white/30",
  },
  satislar: {
    idle: "bg-indigo-500/25 text-indigo-300 ring-1 ring-indigo-400/25 group-hover:bg-indigo-500/35",
    active: "bg-white/20 text-white ring-1 ring-white/30",
  },
  musteriler: {
    idle: "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/25 group-hover:bg-emerald-500/30",
    active: "bg-emerald-400/30 text-white ring-1 ring-emerald-200/40",
  },
  stoklar: {
    idle: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/25 group-hover:bg-amber-500/30",
    active: "bg-amber-400/30 text-white ring-1 ring-amber-200/40",
  },
  kasa: {
    idle: "bg-green-500/20 text-green-300 ring-1 ring-green-400/25 group-hover:bg-green-500/30",
    active: "bg-green-400/30 text-white ring-1 ring-green-200/40",
  },
  hesaplar: {
    idle: "bg-teal-500/20 text-teal-300 ring-1 ring-teal-400/25 group-hover:bg-teal-500/30",
    active: "bg-teal-400/30 text-white ring-1 ring-teal-200/40",
  },
  firmalar: {
    idle: "bg-violet-500/25 text-violet-300 ring-1 ring-violet-400/25 group-hover:bg-violet-500/35",
    active: "bg-violet-400/30 text-white ring-1 ring-violet-200/40",
  },
  ayarlar: {
    idle: "bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/25 group-hover:bg-rose-500/30",
    active: "bg-rose-400/30 text-white ring-1 ring-rose-200/40",
  },
};

function isNavItemActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function GasProShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [salesExpanded, setSalesExpanded] = useState<boolean | null>(null);
  const [settingsExpanded, setSettingsExpanded] = useState<boolean | null>(null);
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
            className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border border-blue-200 bg-white px-4 py-3 text-sm font-medium text-blue-900 shadow-lg"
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
    ? data.sales.filter((s) => !s.closed).length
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

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#162544] via-[#1b2f56] to-[#13203b] text-slate-100 select-none border-r border-blue-950/60 shadow-lg">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <Link
          href="/"
          className="flex items-center gap-3"
          onClick={() => setMobileMenuOpen(false)}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-md shadow-blue-950/40 ring-1 ring-white/20">
            <Flame className="h-5 w-5" />
          </span>
          <div>
            <div className="text-sm font-bold tracking-tight text-white leading-tight">
              Boğaziçi Doğalgaz
            </div>
            <div className="text-[11px] font-medium text-sky-200/80">
              İş Takip &amp; Muhasebe
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Menüyü kapat"
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* 7-Item Clean SaaS Navigation */}
      <nav aria-label="Ana menü" className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
        {MAIN_NAV_ITEMS.map((item) => {
          const isActive = isNavItemActive(item.href, pathname);
          const showBadge = item.badgeKey === "activeSales";
          const iconBadge = NAV_ICON_BADGE_STYLES[item.id] ?? {
            idle: "bg-sky-500/20 text-sky-300",
            active: "bg-white/20 text-white",
          };

          if (item.id === "satislar") {
            const isSalesOpen = salesExpanded ?? isActive;
            const currentAgac = searchParams.get("agac") || "";

            // Collect all active job steps (standard library + any custom steps defined in Ayarlar)
            const stepMap = new Map<number, string>();
            for (const st of STANDARD_STEP_LIBRARY) {
              stepMap.set(st.stageKey, st.label);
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
                  // ignore
                }
              }
            }
            const getEffectiveStageCode = (s: Sale): number | null => {
              if (s.stageName === "Tamamlandı") return null;
              const stList = s.steps || [];
              if (stList.length > 0) {
                const firstIncomplete = stList.find((row) => !row.tamamlandi);
                return firstIncomplete ? firstIncomplete.id : null;
              }
              return s.stageCode;
            };

            const sidebarSteps = Array.from(stepMap.entries())
              .map(([stageKey, label]) => ({
                stageKey,
                label,
                count: (data?.sales || []).filter(
                  (s) => !s.closed && !s.iptal && getEffectiveStageCode(s) === stageKey
                ).length,
              }))
              .filter((st) => st.count > 0);

            return (
              <div key={item.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSalesExpanded(!isSalesOpen)}
                  aria-expanded={isSalesOpen}
                  className={`group flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
                    isActive
                      ? "bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-950/35 ring-1 ring-sky-300/35"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                        isActive ? iconBadge.active : iconBadge.idle
                      }`}
                    >
                      {NAV_ICONS[item.id]}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {showBadge && (
                      <span
                        suppressHydrationWarning
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          isActive
                            ? "bg-white/25 text-white ring-1 ring-white/30"
                            : "bg-sky-400/20 text-sky-200 ring-1 ring-sky-300/30"
                        }`}
                      >
                        {activeSalesCount}
                      </span>
                    )}
                    {isSalesOpen ? (
                      <ChevronDown className="h-4 w-4 text-sky-200" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-300" />
                    )}
                  </span>
                </button>

                {isSalesOpen && (
                  <div className="ml-5 max-h-72 space-y-0.5 overflow-y-auto border-l border-white/15 pl-3 pt-0.5 pr-1">
                    <Link
                      href="/satislar"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        pathname === "/satislar" && !currentAgac
                          ? "bg-sky-500/25 text-white ring-1 ring-sky-300/30"
                          : "text-slate-300 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <span className="truncate">Tüm İşler &amp; Satışlar</span>
                    </Link>
                    {sidebarSteps.map((st) => {
                      const subActive =
                        pathname === "/satislar" && currentAgac === String(st.stageKey);
                      return (
                        <Link
                          key={st.stageKey}
                          href={`/satislar?agac=${st.stageKey}`}
                          onClick={() => setMobileMenuOpen(false)}
                          title={st.label}
                          className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                            subActive
                              ? "bg-sky-500/25 font-semibold text-white ring-1 ring-sky-300/30"
                              : "text-slate-300 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <span className="truncate">{st.label}</span>
                          {st.count > 0 && (
                            <span
                              suppressHydrationWarning
                              className="shrink-0 rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-200"
                            >
                              {st.count}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          if (item.id === "ayarlar") {
            const isSettingsOpen = settingsExpanded ?? isActive;
            const currentTab = searchParams.get("tab") || "sifre";
            const subItems = [
              { id: "is-kodlari", label: "İş Kodları & İş Adımları", href: "/ayarlar?tab=is-kodlari" },
              { id: "sifre", label: "Şifre Değiştirme", href: "/ayarlar?tab=sifre" },
              ...(currentUser?.role === "ADMIN"
                ? [{ id: "kullanicilar", label: "Kullanıcı Yönetimi", href: "/ayarlar?tab=kullanicilar" }]
                : []),
              { id: "tanimlar", label: "Temel Tanımlar", href: "/ayarlar?tab=tanimlar" },
            ];
            return (
              <div key={item.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSettingsExpanded(!isSettingsOpen)}
                  aria-expanded={isSettingsOpen}
                  className={`group flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
                    isActive
                      ? "bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-950/35 ring-1 ring-sky-300/35"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                        isActive ? iconBadge.active : iconBadge.idle
                      }`}
                    >
                      {NAV_ICONS[item.id]}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isSettingsOpen ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-sky-200" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                  )}
                </button>

                {isSettingsOpen && (
                  <div className="ml-5 space-y-1 border-l border-white/15 pl-3 pt-0.5">
                    {subItems.map((sub) => {
                      const subActive = pathname === "/ayarlar" && currentTab === sub.id;
                      return (
                        <Link
                          key={sub.id}
                          href={sub.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`block rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                            subActive
                              ? "bg-sky-500/25 text-white ring-1 ring-sky-300/30"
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
          }

          return (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              aria-current={isActive ? "page" : undefined}
              className={`group flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
                isActive
                  ? "bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-950/35 ring-1 ring-sky-300/35"
                  : "text-slate-200 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    isActive ? iconBadge.active : iconBadge.idle
                  }`}
                >
                  {NAV_ICONS[item.id]}
                </span>
                <span className="truncate">{item.label}</span>
              </span>

              {showBadge && (
                <span
                  suppressHydrationWarning
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${
                    isActive
                      ? "bg-white/25 text-white ring-1 ring-white/30"
                      : "bg-sky-400/20 text-sky-200 ring-1 ring-sky-300/30"
                  }`}
                >
                  {activeSalesCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Status Bar */}
      <div className="flex items-center gap-2 border-t border-white/10 bg-black/15 px-5 py-3.5 text-xs font-medium text-sky-100/80">
        <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
        <span>AES-256 Şifreli • Çevrimiçi</span>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#edf2f8] text-slate-900">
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
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Header Bar */}
        <header className="z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs px-4 sm:px-6 shadow-2xs print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setMobileMenuOpen(true);
                else setSidebarOpen((v) => !v);
              }}
              title="Menüyü Aç / Kapat"
              aria-label="Menüyü aç veya kapat"
              className="rounded-xl p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="inline-flex items-center gap-2 truncate rounded-xl bg-gradient-to-r from-[#16325c] to-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs sm:text-sm">
              <Flame className="h-4 w-4 shrink-0 text-sky-300" />
              <span className="truncate">Boğaziçi Doğalgaz</span>
            </span>
          </div>

          {/* Desktop/Tablet Category Search Bar */}
          <form onSubmit={runTopSearch} className="hidden sm:flex flex-1 max-w-lg items-center gap-2">
            <select
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value)}
              aria-label="Arama kategorisi"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50/90 px-3 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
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
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/90 pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
              <button
                type="submit"
                disabled={searching}
                title="Ara"
                aria-label="Ara"
                className="absolute right-1.5 top-1.5 flex h-7 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition-colors"
              >
                <Search className="h-4 w-4" />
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
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 sm:hidden"
            >
              {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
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
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 transition-colors"
            >
              <FileSpreadsheet className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              title="Yazdır / PDF"
              aria-label="Yazdır veya PDF"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Printer className="h-4 w-4" />
            </button>

            <div className="ml-1 flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/90 py-1 pl-1.5 pr-3 text-xs font-semibold text-slate-700">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-2xs">
                <User className="h-3.5 w-3.5" />
              </span>
              <span className="hidden md:inline max-w-[140px] truncate text-slate-800">
                {currentUser?.fullName || currentUser?.username || "Kullanıcı"}
              </span>
              <span
                className={`hidden sm:inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  currentUser?.role === "ADMIN"
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-2xs"
                    : "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200"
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
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 hover:text-rose-800 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Çıkış Yap</span>
            </button>
          </div>
        </header>

        {/* Mobile Search Bar Drawer (<640px) */}
        {mobileSearchOpen && (
          <form
            onSubmit={runTopSearch}
            className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:hidden print:hidden"
          >
            <select
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value)}
              aria-label="Arama kategorisi"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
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
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching}
                title="Ara"
                aria-label="Ara"
                className="absolute right-1.5 top-1.5 flex h-7 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {/* Main Scrollable Content */}
        <main className="flex-1 overflow-y-auto bg-[#edf2f8] p-4 sm:p-6">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      {/* Global Search Results Modal */}
      {searchResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
          onClick={() => setSearchResult(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="search-modal-title"
            className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <h2 id="search-modal-title" className="text-sm font-bold text-slate-900">
                Arama Sonuçları — &ldquo;{searchResult.q}&rdquo; (
                {SEARCH_OPTIONS.find((o) => o.code === searchResult.mode)?.label})
              </h2>
              <button
                type="button"
                onClick={() => setSearchResult(null)}
                aria-label="Arama sonuçlarını kapat"
                className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-5 space-y-5 text-sm">
              {searchResult.customers.length === 0 &&
              searchResult.sales.length === 0 &&
              (searchResult.companies || []).length === 0 &&
              searchResult.accounts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center space-y-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                    <AlertTriangle className="h-6 w-6" />
                  </span>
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
                    className="mt-2 rounded-xl bg-[#0f294a] px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => {
            if (!deleting) closeConfirm();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-slate-100 bg-rose-50/80 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <h2 id="confirm-modal-title" className="text-base font-bold text-slate-900">
                  {confirmDialog.title}
                </h2>
                <p className="text-xs text-rose-700">Bu işlem geri alınamaz</p>
              </div>
            </div>
            <div className="px-5 py-4 text-sm text-slate-700">
              {confirmDialog.message}
            </div>
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                disabled={deleting}
                onClick={closeConfirm}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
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
                className="rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50"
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
          className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border border-blue-200 bg-white px-4 py-3 text-sm font-medium text-blue-900 shadow-lg"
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
    </div>
  );
}
