"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Flame,
  Globe,
  HelpCircle,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Printer,
  Search,
  User,
  Users,
  X,
} from "lucide-react";
import {
  MenuItemNode,
  SALE_STAGES,
  SEARCH_OPTIONS,
  TOP_MENUS,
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

const MENU_ICONS: Record<string, React.ReactNode> = {
  musteriler: <Users className="h-4 w-4" />,
  satislar: <Briefcase className="h-4 w-4" />,
  stoklar: <Package className="h-4 w-4" />,
  hesaplar: <Landmark className="h-4 w-4" />,
  firmalar: <Building2 className="h-4 w-4" />,
  kataloglar: <BookOpen className="h-4 w-4" />,
  raporlar: <BarChart3 className="h-4 w-4" />,
  yardim: <HelpCircle className="h-4 w-4" />,
};

const MONTHS_TR = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];

const ROUTE_FILTER_PARAMS = ["yeni", "tab", "fis", "tip", "agac", "kapali"];

function isHrefActive(
  href: string | undefined,
  pathname: string,
  searchParams: URLSearchParams
): boolean {
  if (!href) return false;
  const [hrefPath, hrefQuery] = href.split("?");
  if (hrefPath !== pathname) return false;

  if (hrefQuery) {
    const targetParams = new URLSearchParams(hrefQuery);
    for (const [k, v] of targetParams.entries()) {
      if (searchParams.get(k) !== v) return false;
    }
    return true;
  }

  // Plain path without query string: match if no distinguishing filter param is active
  for (const key of ROUTE_FILTER_PARAMS) {
    if (searchParams.has(key)) return false;
  }
  return true;
}

function hasActiveDescendant(
  items: MenuItemNode[],
  pathname: string,
  searchParams: URLSearchParams
): boolean {
  for (const item of items) {
    if (isHrefActive(item.href, pathname, searchParams)) return true;
    if (item.children && hasActiveDescendant(item.children, pathname, searchParams)) {
      return true;
    }
  }
  return false;
}

function MiniCalendarWidget() {
  const [today] = useState(() => {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    };
  });
  const [year, setYear] = useState(today.year);
  const [month, setMonth] = useState(today.month);

  const days = useMemo(() => {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();
    const cells: { day: number; current: boolean }[] = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      cells.push({ day: prevMonthDays - i, current: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, current: true });
    }
    const targetCells = cells.length > 35 ? 42 : 35;
    while (cells.length < targetCells) {
      cells.push({ day: cells.length - (startOffset + daysInMonth) + 1, current: false });
    }
    return cells;
  }, [year, month]);

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  return (
    <div className="mx-3 mb-3 rounded-xl bg-white p-2.5 text-slate-800 shadow-sm">
      <div className="mb-2 flex items-center justify-between px-1">
        <button
          type="button"
          onClick={prevMonth}
          aria-label="Önceki ay"
          className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <div suppressHydrationWarning className="text-[11.5px] font-bold text-slate-800">
          {MONTHS_TR[month]} {year}
        </div>
        <button
          type="button"
          onClick={nextMonth}
          aria-label="Sonraki ay"
          className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-y-0.5 text-center text-[10px]">
        {["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].map((d) => (
          <div key={d} className="pb-0.5 font-semibold text-slate-500">
            {d}
          </div>
        ))}
        {days.map((c, idx) => {
          const isToday =
            c.current && c.day === today.day && month === today.month && year === today.year;
          return (
            <div
              key={idx}
              suppressHydrationWarning
              className={`mx-auto flex h-5 w-5 items-center justify-center rounded-full text-[10.5px] ${
                isToday
                  ? "border border-sky-600 bg-sky-50 font-bold text-sky-800"
                  : c.current
                  ? "text-slate-800 hover:bg-slate-100"
                  : "text-slate-400"
              }`}
            >
              {c.day}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SidebarSubItems({
  items,
  pathname,
  searchParams,
  onNavigate,
}: {
  items: MenuItemNode[];
  pathname: string;
  searchParams: URLSearchParams;
  onNavigate: () => void;
}) {
  const [openNested, setOpenNested] = useState<Record<string, boolean>>({});

  return (
    <div className="mt-1 ml-4 space-y-0.5 border-l border-white/15 pl-2.5">
      {items
        .filter((item) => !item.separator)
        .map((item) => {
          if (item.children && item.children.length > 0) {
            const childActive = hasActiveDescendant(item.children, pathname, searchParams);
            const isOpen = openNested[item.id] ?? childActive;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() =>
                    setOpenNested((prev) => ({
                      ...prev,
                      [item.id]: !(prev[item.id] ?? childActive),
                    }))
                  }
                  aria-expanded={isOpen}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[12.5px] transition-colors ${
                    childActive
                      ? "bg-white/10 font-semibold text-white"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                  )}
                </button>
                {isOpen && (
                  <SidebarSubItems
                    items={item.children}
                    pathname={pathname}
                    searchParams={searchParams}
                    onNavigate={onNavigate}
                  />
                )}
              </div>
            );
          }

          const isActive = isHrefActive(item.href, pathname, searchParams);
          return (
            <Link
              key={item.id}
              href={item.href || "/"}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              className={`block rounded-lg px-2 py-1.5 text-[12.5px] transition-colors ${
                isActive
                  ? "bg-sky-500/25 font-semibold text-white"
                  : "text-slate-200 hover:bg-white/10 hover:text-white"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
    </div>
  );
}

export function GasProShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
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
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({});
  const [sidasOpen, setSidasOpen] = useState(true);

  // Top 9-mode Search Bar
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

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const toggleMenu = (id: string, defaultOpen: boolean) => {
    setExpandedMenus((prev) => ({ ...prev, [id]: !(prev[id] ?? defaultOpen) }));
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
    <div className="flex h-full flex-col bg-[#1e2235] text-slate-100 select-none">
      {/* Brand Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <Link
          href="/"
          className="flex items-center gap-2.5"
          onClick={() => setMobileMenuOpen(false)}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sky-300 ring-1 ring-white/15">
            <Flame className="h-4 w-4" />
          </span>
          <div>
            <div className="text-[13px] font-extrabold tracking-wide text-white leading-tight">
              Boğaziçi Doğalgaz
            </div>
            <div className="text-[10.5px] text-slate-300">Yönetim Paneli</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Menüyü kapat"
          className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation List */}
      <nav aria-label="Ana menü" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          aria-current={pathname === "/" ? "page" : undefined}
          className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors ${
            pathname === "/"
              ? "bg-white/15 text-white shadow-xs"
              : "text-slate-200 hover:bg-white/10 hover:text-white"
          }`}
        >
          <LayoutDashboard className="h-4 w-4 shrink-0 text-slate-200" />
          <span>Ana Sayfa</span>
        </Link>

        {/* SİDAŞ İş Adımları (Canlı Sayaçlı) */}
        <div className="pt-1.5 pb-1">
          <button
            type="button"
            onClick={() => setSidasOpen((v) => !v)}
            aria-expanded={sidasOpen}
            className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-200 hover:bg-white/5"
          >
            <span className="flex items-center gap-2">
              <Flame className="h-3.5 w-3.5 text-amber-300" />
              <span>SİDAŞ İş Adımları</span>
            </span>
            {sidasOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-300" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            )}
          </button>
          {sidasOpen && (
            <div className="mt-1 ml-2.5 space-y-0.5 border-l border-white/15 pl-2">
              {SALE_STAGES.map((st) => {
                const c = st.stageKey ? counts.sales[st.stageKey] || 0 : 0;
                const stageActive = isHrefActive(st.href, pathname, searchParams);
                return (
                  <Link
                    key={st.id}
                    href={st.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={stageActive ? "page" : undefined}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[12px] transition-colors ${
                      stageActive
                        ? "bg-sky-500/25 font-semibold text-white"
                        : "text-slate-200 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="truncate">{st.label}</span>
                    <span
                      suppressHydrationWarning
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${
                        c > 0
                          ? "bg-sky-500/30 text-sky-100"
                          : "bg-white/10 text-slate-300"
                      }`}
                    >
                      {c}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {TOP_MENUS.map((menu) => {
          const isSectionActive =
            pathname.startsWith(`/${menu.id}`) ||
            hasActiveDescendant(menu.items, pathname, searchParams);
          const isOpen = expandedMenus[menu.id] ?? isSectionActive;

          return (
            <div key={menu.id}>
              <button
                type="button"
                onClick={() => toggleMenu(menu.id, isSectionActive)}
                aria-expanded={isOpen}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors ${
                  isSectionActive
                    ? "bg-white/15 text-white"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-slate-300">
                    {MENU_ICONS[menu.id] || <BookOpen className="h-4 w-4" />}
                  </span>
                  <span>{menu.label}</span>
                </span>
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-300" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                )}
              </button>

              {isOpen && (
                <SidebarSubItems
                  items={menu.items}
                  pathname={pathname}
                  searchParams={searchParams}
                  onNavigate={() => setMobileMenuOpen(false)}
                />
              )}
            </div>
          );
        })}
      </nav>

      {/* Mini Calendar Widget */}
      <MiniCalendarWidget />

      {/* Bottom Status Bar */}
      <div className="flex items-center gap-2 border-t border-white/10 px-4 py-2.5 text-[11px] text-slate-300">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        <span>AES-256 Şifreli • Çevrimiçi</span>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#f2f5fb] text-slate-800">
      {/* Desktop Left Sidebar */}
      {sidebarOpen && (
        <aside className="hidden lg:block w-60 shrink-0 shadow-md print:hidden">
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
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Crisp White Top Header Bar */}
        <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 sm:px-6 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setMobileMenuOpen(true);
                else setSidebarOpen((v) => !v);
              }}
              title="Menüyü Aç / Kapat"
              aria-label="Menüyü aç veya kapat"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800">
              Boğaziçi Doğalgaz
            </span>
            <span className="hidden md:inline text-sm font-semibold text-slate-700">
              İş Takip ve Muhasebe Yönetim Paneli
            </span>
          </div>

          {/* Desktop/Tablet Compact Search Bar */}
          <form onSubmit={runTopSearch} className="hidden sm:flex flex-1 max-w-md items-center gap-1.5">
            <select
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value)}
              aria-label="Arama kategorisi"
              className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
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
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-8 text-xs text-slate-800 placeholder:text-slate-500 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching}
                title="Ara"
                aria-label="Ara"
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          {/* Right Action Circles & User Badge */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              title="Ara"
              aria-label={mobileSearchOpen ? "Arama çubuğunu kapat" : "Arama çubuğunu aç"}
              aria-expanded={mobileSearchOpen}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 sm:hidden"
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
              className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs hover:bg-blue-700"
            >
              <FileSpreadsheet className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              title="Yazdır / PDF"
              aria-label="Yazdır veya PDF"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs hover:bg-blue-700"
            >
              <Printer className="h-4 w-4" />
            </button>
            <Link
              href="/"
              title="Ana Sayfa"
              aria-label="Ana Sayfa"
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs hover:bg-blue-700"
            >
              <Globe className="h-4 w-4" />
            </Link>
            <div className="ml-1 flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1.5 pr-2.5 text-xs font-semibold text-slate-700">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white">
                <User className="h-3.5 w-3.5" />
              </span>
              <span className="hidden md:inline max-w-[140px] truncate">
                {currentUser?.fullName || currentUser?.username || "Kullanıcı"}
              </span>
              <span
                className={`hidden sm:inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                  currentUser?.role === "ADMIN"
                    ? "bg-sky-100 text-sky-800"
                    : "bg-slate-200 text-slate-700"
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
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 hover:text-rose-800 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Çıkış</span>
            </button>
          </div>
        </header>

        {/* Mobile Search Bar Drawer (<640px) */}
        {mobileSearchOpen && (
          <form
            onSubmit={runTopSearch}
            className="flex items-center gap-1.5 border-b border-slate-200 bg-white px-4 py-2.5 sm:hidden print:hidden"
          >
            <select
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value)}
              aria-label="Arama kategorisi"
              className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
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
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-9 text-xs text-slate-800 placeholder:text-slate-500 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching}
                title="Ara"
                aria-label="Ara"
                className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        )}

        {/* Main Scrollable Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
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
            <div className="flex items-center justify-between border-b border-slate-200 bg-blue-50 px-5 py-3.5">
              <h2 id="search-modal-title" className="text-sm font-bold text-blue-900">
                Arama Sonuçları — &ldquo;{searchResult.q}&rdquo; (
                {SEARCH_OPTIONS.find((o) => o.code === searchResult.mode)?.label})
              </h2>
              <button
                type="button"
                onClick={() => setSearchResult(null)}
                aria-label="Arama sonuçlarını kapat"
                className="rounded-lg p-1 text-slate-600 hover:bg-white hover:text-slate-900"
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
                    className="mt-2 rounded-xl bg-slate-800 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-900"
                  >
                    Kapat
                  </button>
                </div>
              ) : (
                <>
                  {(searchResult.companies || []).length > 0 && (
                    <div>
                      <h3 className="mb-2 font-bold text-slate-800">
                        Firmalar / Ustalar ({(searchResult.companies || []).length})
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                            <tr>
                              <th className="px-3 py-2.5">Kod</th>
                              <th className="px-3 py-2.5">Ünvan</th>
                              <th className="px-3 py-2.5">Yetkili</th>
                              <th className="px-3 py-2.5">Telefon</th>
                              <th className="px-3 py-2.5">Adres</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(searchResult.companies || []).map((f) => (
                              <tr
                                key={f.id}
                                tabIndex={0}
                                onClick={() => {
                                  setSearchResult(null);
                                  router.push("/firmalar");
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSearchResult(null);
                                    router.push("/firmalar");
                                  }
                                }}
                                className="cursor-pointer hover:bg-blue-50/70 focus:outline-none focus-visible:bg-blue-50"
                              >
                                <td className="px-3 py-2.5 font-mono text-slate-700 whitespace-nowrap">{f.kod}</td>
                                <td className="px-3 py-2.5 font-semibold text-blue-700">{f.unvan}</td>
                                <td className="px-3 py-2.5">{f.yetkili || "-"}</td>
                                <td className="px-3 py-2.5 whitespace-nowrap">{f.cepTel || f.telefon || "-"}</td>
                                <td className="px-3 py-2.5 text-slate-600">{f.adres || "-"}</td>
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
                              <th className="px-3 py-2.5">Kod</th>
                              <th className="px-3 py-2.5">Ad Soyad</th>
                              <th className="px-3 py-2.5">Telefon</th>
                              <th className="px-3 py-2.5">Abone No</th>
                              <th className="px-3 py-2.5">Adres</th>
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
                                <td className="px-3 py-2.5 font-mono text-slate-700 whitespace-nowrap">{c.code}</td>
                                <td className="px-3 py-2.5 font-semibold text-blue-700">{c.fullName}</td>
                                <td className="px-3 py-2.5 whitespace-nowrap">{c.mobile || c.phone}</td>
                                <td className="px-3 py-2.5 font-mono whitespace-nowrap">{c.aboneNo}</td>
                                <td className="px-3 py-2.5 text-slate-600">{c.address}</td>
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
                        Satışlar / Projeler ({searchResult.sales.length})
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                            <tr>
                              <th className="px-3 py-2.5">Satış No</th>
                              <th className="px-3 py-2.5">Müşteri</th>
                              <th className="px-3 py-2.5">İş Adımı</th>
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
                                <td className="px-3 py-2.5 font-mono whitespace-nowrap">{s.saleNo}</td>
                                <td className="px-3 py-2.5 font-semibold text-blue-700">{s.customerName}</td>
                                <td className="px-3 py-2.5">{s.stageName}</td>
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
                        Firma / Hesaplar ({searchResult.accounts.length})
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                            <tr>
                              <th className="px-3 py-2.5">Hesap Kodu</th>
                              <th className="px-3 py-2.5">Ünvan</th>
                              <th className="px-3 py-2.5">Tip</th>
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
                                <td className="px-3 py-2.5 font-mono whitespace-nowrap">{a.code}</td>
                                <td className="px-3 py-2.5 font-semibold text-blue-700">{a.name}</td>
                                <td className="px-3 py-2.5">{a.type}</td>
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
