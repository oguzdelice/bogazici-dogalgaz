"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface ComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  badgeTone?: "sky" | "amber" | "emerald" | "violet" | "slate";
  meta?: string;
  keywords?: string;
}

interface SearchableComboboxProps {
  id?: string;
  value: string;
  onChange: (value: string, option?: ComboboxOption) => void;
  options: ComboboxOption[];
  placeholder?: string;
  required?: boolean;
  emptyMessage?: string;
  maxResults?: number;
  accent?: "teal" | "amber" | "indigo" | "violet" | "sky";
  ariaLabel?: string;
  className?: string;
}

function foldTr(input: string): string {
  return input
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");
}

const BADGE_CLASSES: Record<NonNullable<ComboboxOption["badgeTone"]>, string> = {
  sky: "bg-sky-50 text-sky-700 border-sky-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  violet: "bg-violet-50 text-violet-700 border-violet-200",
  slate: "bg-slate-100 text-slate-600 border-slate-200",
};

const FOCUS_BORDER: Record<NonNullable<SearchableComboboxProps["accent"]>, string> = {
  teal: "focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15",
  amber: "focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15",
  indigo: "focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15",
  violet: "focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15",
  sky: "focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15",
};

export function SearchableCombobox({
  id,
  value,
  onChange,
  options,
  placeholder = "Ara veya seçin...",
  required,
  emptyMessage = "Eşleşen kayıt bulunamadı.",
  maxResults = 50,
  accent = "teal",
  ariaLabel,
  className,
}: SearchableComboboxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const { visible, totalMatches } = useMemo(() => {
    const qRaw = value.trim();
    if (!qRaw) {
      return { visible: options.slice(0, maxResults), totalMatches: options.length };
    }
    const qFold = foldTr(qRaw);
    const tokens = qFold.split(/\s+/).filter(Boolean);
    const prefix: ComboboxOption[] = [];
    const sub: ComboboxOption[] = [];

    for (const opt of options) {
      const lblFold = foldTr(opt.label);
      const haystack = foldTr(
        [opt.label, opt.sublabel, opt.badge, opt.keywords].filter(Boolean).join(" ")
      );
      if (!tokens.every((t) => haystack.includes(t))) continue;
      if (lblFold.startsWith(qFold)) prefix.push(opt);
      else sub.push(opt);
    }

    const combined = [...prefix, ...sub];
    return {
      visible: combined.slice(0, maxResults),
      totalMatches: combined.length,
    };
  }, [options, value, maxResults]);

  const safeActiveIndex = visible.length === 0 ? -1 : Math.min(activeIndex, visible.length - 1);

  const selectOption = (opt: ComboboxOption) => {
    onChange(opt.value, opt);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (visible.length > 0) setActiveIndex((prev) => (prev + 1) % visible.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (visible.length > 0) setActiveIndex((prev) => (prev - 1 + visible.length) % visible.length);
    } else if (e.key === "Enter" && safeActiveIndex >= 0 && visible[safeActiveIndex]) {
      e.preventDefault();
      selectOption(visible[safeActiveIndex]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className || ""}`}>
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-controls={listboxId}
          aria-expanded={open}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          autoComplete="off"
          required={required}
          value={value}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onChange={(e) => {
            onChange(e.target.value, undefined);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-16 text-sm text-slate-900 outline-none transition-shadow ${FOCUS_BORDER[accent]}`}
        />
        <div className="absolute right-2 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Aramayı temizle"
              onClick={() => {
                onChange("", undefined);
                setOpen(true);
                setActiveIndex(0);
                inputRef.current?.focus();
              }}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Listeyi aç veya kapat"
            onClick={() => {
              setOpen((prev) => !prev);
              inputRef.current?.focus();
            }}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {visible.length === 0 ? (
              <div className="px-3.5 py-3 text-xs text-slate-500">{emptyMessage}</div>
            ) : (
              visible.map((opt, idx) => {
                const isActive = idx === safeActiveIndex;
                const isSelected = value.trim() !== "" && opt.value === value;
                return (
                  <button
                    key={`${opt.value}-${opt.badge || ""}-${idx}`}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectOption(opt);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm transition-colors ${
                      isActive ? "bg-slate-100/90" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-slate-900">{opt.label}</span>
                        {opt.badge && (
                          <span
                            className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                              BADGE_CLASSES[opt.badgeTone || "slate"]
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.sublabel && (
                        <div className="mt-0.5 truncate text-xs text-slate-500">{opt.sublabel}</div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {opt.meta && (
                        <span className="text-xs font-semibold text-slate-700">{opt.meta}</span>
                      )}
                      {isSelected && <Check className="h-4 w-4 text-teal-600" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
          {totalMatches > 0 && (
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3.5 py-1.5 text-[11px] text-slate-500">
              <span>
                {totalMatches > visible.length
                  ? `${totalMatches} kayıttan ilk ${visible.length} tanesi gösteriliyor`
                  : `${totalMatches} kayıt listelendi`}
              </span>
              <span>↑↓ seç • Enter onayla</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
