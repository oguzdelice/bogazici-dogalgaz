"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { redirect, useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShoppingCart,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import { SearchableCombobox } from "@/components/SearchableCombobox";
import type { GasProData } from "@/types/gaspro";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function formatDateTR(val?: string | null): string {
  if (!val) return "-";
  const trimmed = String(val).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return trimmed || "-";
}

function norm(val: unknown): string {
  return String(val ?? "").toLocaleLowerCase("tr-TR");
}

/* ------------------------------------------------------------------ */
/* Module configuration (yalnızca aktif kullanılan modüller)           */
/* ------------------------------------------------------------------ */

type FieldType = "text" | "date" | "company";

interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  inTable?: boolean;
  defaultValue?: string | ((today: string) => string);
}

interface ModuleConfig {
  slug: "kampanyalar" | "siparisler";
  entity: "campaigns" | "orders";
  title: string;
  subtitle: string;
  singular: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  nameKey: string;
  dateKey: string;
  fields: FieldDef[];
  status: { activeLabel: string; closedLabel: string };
  computeActive: (values: Record<string, string>, today: string) => boolean;
}

const todayDefault = (today: string) => today;

const MODULES: Record<string, ModuleConfig> = {
  kampanyalar: {
    slug: "kampanyalar",
    entity: "campaigns",
    title: "Kampanya Kaydı",
    subtitle: "Sezonluk kombi, tesisat ve vade kampanyaları",
    singular: "Kampanya",
    icon: Tag,
    accent: "from-pink-500 to-rose-600",
    nameKey: "name",
    dateKey: "date",
    status: { activeLabel: "Geçerli", closedLabel: "Süresi Doldu" },
    computeActive: (v, today) => !v.validUntil || v.validUntil >= today,
    fields: [
      { key: "saleCode", label: "Satış / Kampanya Kodu", type: "text", inTable: true, placeholder: "KMP-2026" },
      { key: "name", label: "Kampanya Adı", type: "text", required: true, inTable: true },
      { key: "date", label: "Başlangıç", type: "date", required: true, inTable: true, defaultValue: todayDefault },
      { key: "validUntil", label: "Geçerlilik Tarihi", type: "date", inTable: true },
      { key: "productType", label: "Ürün Tipi", type: "text", inTable: true, defaultValue: "Yoğuşmalı Kombi" },
    ],
  },
  siparisler: {
    slug: "siparisler",
    entity: "orders",
    title: "Siparişler",
    subtitle: "Tedarikçi siparişleri, sorumlular ve termin takibi",
    singular: "Sipariş",
    icon: ShoppingCart,
    accent: "from-indigo-500 to-blue-700",
    nameKey: "orderNo",
    dateKey: "orderDate",
    status: { activeLabel: "Termin İçinde", closedLabel: "Termini Geçmiş" },
    computeActive: (v, today) => !v.dueDate || v.dueDate >= today,
    fields: [
      { key: "orderNo", label: "Sipariş No", type: "text", required: true, inTable: true },
      { key: "orderDate", label: "Sipariş Tarihi", type: "date", required: true, inTable: true, defaultValue: todayDefault },
      { key: "company", label: "Firma", type: "company", required: true, inTable: true },
      { key: "warehouse", label: "Depo", type: "text", inTable: true, defaultValue: "Merkez Depo" },
      { key: "procedure", label: "Prosedür", type: "text" },
      { key: "jobDesc", label: "İş Tanımı", type: "text", inTable: true },
      { key: "dept", label: "Sorumlu Bölüm", type: "text" },
      { key: "owner", label: "Sorumlu Kişi", type: "text", inTable: true },
      { key: "startDate", label: "Başlangıç", type: "date" },
      { key: "dueDate", label: "Termin Tarihi", type: "date", inTable: true },
      { key: "duration", label: "Süre", type: "text", placeholder: "3 gün" },
    ],
  },
};

/** Müşterinin kaldırttığı eski modüller */
const REMOVED_SLUGS = new Set(["gorusmeler", "teklifler", "sikayetler", "servis", "gorevler", "anketler", "sms"]);

/* ------------------------------------------------------------------ */
/* Records                                                             */
/* ------------------------------------------------------------------ */

interface ModRecord {
  id: number;
  name: string;
  active: boolean;
  values: Record<string, string>;
}

function loadRecords(cfg: ModuleConfig, data: GasProData | null, today: string): ModRecord[] {
  if (!data) return [];
  const list: { id: number }[] = (cfg.entity === "campaigns" ? data.campaigns : data.orders) || [];
  return list.map((item) => {
    const values: Record<string, string> = {};
    for (const [k, v] of Object.entries(item as unknown as Record<string, unknown>)) {
      if (k !== "id") values[k] = v === null || v === undefined ? "" : String(v);
    }
    return {
      id: item.id,
      name: values[cfg.nameKey] || `#${item.id}`,
      active: cfg.computeActive(values, today),
      values,
    };
  });
}

function defaultValuesFor(cfg: ModuleConfig, today: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const f of cfg.fields) {
    if (f.defaultValue) values[f.key] = typeof f.defaultValue === "function" ? f.defaultValue(today) : f.defaultValue;
  }
  return values;
}

/* ------------------------------------------------------------------ */
/* Shared UI                                                           */
/* ------------------------------------------------------------------ */

function StatCard({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  tone: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-500">{label}</div>
          <div className="truncate text-lg font-bold text-slate-900">{value}</div>
        </div>
      </div>
    </div>
  );
}

const inputCls =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100";

/* ------------------------------------------------------------------ */
/* Record form modal                                                   */
/* ------------------------------------------------------------------ */

function RecordFormModal({
  cfg,
  initial,
  editingId,
  companyNames,
  busy,
  onClose,
  onSubmit,
}: {
  cfg: ModuleConfig;
  initial: Record<string, string>;
  editingId: number | null;
  companyNames: string[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: Record<string, string>) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...initial }));
  const setVal = (key: string, val: string) => setValues((prev) => ({ ...prev, [key]: val }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const out: Record<string, string> = {};
    for (const f of cfg.fields) out[f.key] = (values[f.key] ?? "").trim();
    onSubmit(out);
  };

  return (
    <div className="space-y-4 print:hidden">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Listeye Dön
        </button>
      </div>
      <form onSubmit={handleSubmit} className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className={`flex items-center justify-between rounded-t-2xl bg-linear-to-r ${cfg.accent} px-5 py-4 text-white`}>
          <div className="flex items-center gap-2.5">
            <cfg.icon className="h-5 w-5" />
            <h2 className="text-base font-bold">{editingId ? `${cfg.singular} Düzenle` : `Yeni ${cfg.singular}`}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-lg p-1.5 hover:bg-white/20">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
          {cfg.fields.map((f) => {
            const id = `fld-${cfg.slug}-${f.key}`;
            const val = values[f.key] ?? "";
            return (
              <div key={f.key}>
                <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-600">
                  {f.label}
                  {f.required ? " *" : ""}
                </label>
                {f.type === "company" ? (
                  <SearchableCombobox
                    id={id}
                    required={f.required}
                    value={val}
                    onChange={(nextVal) => setVal(f.key, nextVal)}
                    options={companyNames.map((n) => ({ value: n, label: n, badge: "Firma/Usta", badgeTone: "amber" as const }))}
                    accent="sky"
                    placeholder="Firma veya usta ara..."
                  />
                ) : (
                  <input
                    id={id}
                    required={f.required}
                    type={f.type === "date" ? "date" : "text"}
                    value={val}
                    placeholder={f.placeholder}
                    onChange={(e) => setVal(f.key, e.target.value)}
                    className={inputCls}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-sky-700 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {busy ? "Kaydediliyor..." : "Kaydet"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Module view                                                         */
/* ------------------------------------------------------------------ */

interface FormState {
  id: number | null;
  values: Record<string, string>;
}

function ModuleView({ cfg }: { cfg: ModuleConfig }) {
  const { data, loading, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [statusFilter, setStatusFilter] = useState<"tum" | "aktif" | "kapali">(() => {
    const d = searchParams.get("durum");
    return d === "aktif" || d === "kapali" ? d : "tum";
  });
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<FormState | null>(() =>
    searchParams.get("yeni") === "1" ? { id: null, values: defaultValuesFor(cfg, today) } : null
  );

  const records = useMemo(() => loadRecords(cfg, data, today), [cfg, data, today]);
  const companyNames = useMemo(
    () => Array.from(new Set((data?.companies || []).map((c) => c.unvan).filter(Boolean))).sort((a, b) => a.localeCompare(b, "tr")),
    [data?.companies]
  );
  const companyIdByName = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of data?.companies || []) m.set(norm(c.unvan), c.id);
    return m;
  }, [data?.companies]);

  const q = norm(search.trim());
  const filtered = useMemo(() => {
    return records
      .filter((r) => (statusFilter === "aktif" ? r.active : statusFilter === "kapali" ? !r.active : true))
      .filter((r) => {
        if (!startDate && !endDate) return true;
        const d = (r.values[cfg.dateKey] || "").slice(0, 10);
        if (!d) return false;
        if (startDate && d < startDate) return false;
        if (endDate && d > endDate) return false;
        return true;
      })
      .filter((r) => !q || Object.values(r.values).some((v) => norm(v).includes(q)))
      .sort((a, b) => {
        const da = a.values[cfg.dateKey] || "";
        const db = b.values[cfg.dateKey] || "";
        if (da !== db) return db.localeCompare(da);
        return b.id - a.id;
      });
  }, [records, cfg.dateKey, statusFilter, startDate, endDate, q]);

  const tableFields = cfg.fields.filter((f) => f.inTable);
  const activeCount = records.filter((r) => r.active).length;

  const closeForm = () => {
    setForm(null);
    if (searchParams.get("yeni")) {
      const sp = new URLSearchParams(searchParams.toString());
      sp.delete("yeni");
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    }
  };

  const openNew = useCallback(
    () => setForm({ id: null, values: defaultValuesFor(cfg, today) }),
    [cfg, today]
  );

  const selectStatusFilter = (next: "tum" | "aktif" | "kapali") => {
    setStatusFilter(next);
    const sp = new URLSearchParams(searchParams.toString());
    if (next === "tum") sp.delete("durum");
    else sp.set("durum", next);
    sp.delete("yeni");
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleSubmit = async (values: Record<string, string>) => {
    if (!form) return;
    const body: Record<string, unknown> = { ...values };
    if (cfg.slug === "kampanyalar" && !body.saleCode) body.saleCode = `KMP-${records.length + 1}`;
    if (form.id !== null) body.id = form.id;

    setBusy(true);
    try {
      const res = await fetch(`/api/gaspro/${cfg.entity}`, {
        method: form.id !== null ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `${cfg.singular} kaydedilemedi.`);
      }
      await refresh();
      showToast(form.id !== null ? `${cfg.singular} güncellendi.` : `${cfg.singular} kaydedildi.`);
      closeForm();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Kayıt sırasında hata oluştu.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = (r: ModRecord) => {
    confirmDelete(`"${r.name}" ${cfg.singular.toLocaleLowerCase("tr-TR")} kaydını silmek istediğinize emin misiniz?`, async () => {
      try {
        const res = await fetch(`/api/gaspro/${cfg.entity}?id=${r.id}`, { method: "DELETE" });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Kayıt silinemedi.");
        }
        await refresh();
        showToast(`${cfg.singular} silindi.`);
      } catch (error) {
        showToast(error instanceof Error ? error.message : "Silme sırasında hata oluştu.");
      }
    });
  };

  const exportCsv = useCallback(() => {
    const headers = [...tableFields.map((f) => f.label), "Durum"];
    const rows = filtered.map((r) => [
      ...tableFields.map((f) => {
        const val = r.values[f.key] || "";
        return f.type === "date" ? (val ? formatDateTR(val) : "") : val;
      }),
      r.active ? cfg.status.activeLabel : cfg.status.closedLabel,
    ]);
    exportRowsToCsv(`${cfg.slug}-${today}`, headers, rows);
    showToast(`${rows.length} kayıt CSV olarak indirildi.`);
  }, [tableFields, filtered, cfg.status.activeLabel, cfg.status.closedLabel, cfg.slug, today, showToast]);

  useEffect(() => {
    registerHandlers({ onNew: openNew, onExportCsv: exportCsv });
    return () => registerHandlers({});
  }, [registerHandlers, openNew, exportCsv]);

  const renderCell = (f: FieldDef, r: ModRecord): React.ReactNode => {
    const val = r.values[f.key] || "";
    if (!val) return "-";
    if (f.type === "company") {
      const id = companyIdByName.get(norm(val));
      return (
        <Link
          href={id ? `/firmalar?id=${id}` : `/firmalar?ara=${encodeURIComponent(val)}`}
          className="font-semibold text-indigo-700 hover:underline"
        >
          {val}
        </Link>
      );
    }
    if (f.type === "date") {
      const overdue = (f.key === "dueDate" || f.key === "validUntil") && val < today;
      return overdue ? (
        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">{formatDateTR(val)}</span>
      ) : (
        formatDateTR(val)
      );
    }
    if (f.key === cfg.nameKey) return <span className="font-semibold text-slate-900">{val}</span>;
    return val;
  };

  const Icon = cfg.icon;

  if (form) {
    return (
      <RecordFormModal
        key={form.id ?? "new"}
        cfg={cfg}
        initial={form.values}
        editingId={form.id}
        companyNames={companyNames}
        busy={busy}
        onClose={closeForm}
        onSubmit={(v) => void handleSubmit(v)}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className={`rounded-2xl bg-linear-to-r ${cfg.accent} p-5 text-white shadow-md`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
              <Icon className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-xl font-bold">{cfg.title}</h1>
              <p className="text-xs text-white/85">{cfg.subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-100"
            >
              <Plus className="h-4 w-4" /> Yeni {cfg.singular}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold text-white hover:bg-white/25"
            >
              <Printer className="h-4 w-4" /> Yazdır
            </button>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs print:hidden">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ara..."
            aria-label="Ara"
            className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none"
          />
        </div>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          aria-label="Başlangıç tarihi"
          className={`${inputCls} w-auto`}
        />
        <span className="text-xs text-slate-400">—</span>
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-label="Bitiş tarihi" className={`${inputCls} w-auto`} />
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          {(
            [
              ["tum", "Tümü"],
              ["aktif", cfg.status.activeLabel],
              ["kapali", cfg.status.closedLabel],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => selectStatusFilter(k)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                statusFilter === k ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {(search || startDate || endDate) && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStartDate("");
              setEndDate("");
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Temizle
          </button>
        )}
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          <FileSpreadsheet className="h-4 w-4" /> Excel / CSV
        </button>
      </div>

      {loading && !data ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Veriler yükleniyor...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={`Toplam ${cfg.singular}`} value={String(records.length)} tone="bg-sky-50 text-sky-600" icon={Icon} />
            <StatCard label={cfg.status.activeLabel} value={String(activeCount)} tone="bg-emerald-50 text-emerald-600" icon={CheckCircle2} />
            <StatCard label={cfg.status.closedLabel} value={String(records.length - activeCount)} tone="bg-rose-50 text-rose-600" icon={CalendarClock} />
            <StatCard label="Listelenen" value={String(filtered.length)} tone="bg-indigo-50 text-indigo-600" icon={Search} />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  {tableFields.map((f) => (
                    <th key={f.key} className="px-4 py-3 whitespace-nowrap">
                      {f.label}
                    </th>
                  ))}
                  <th className="px-4 py-3 whitespace-nowrap">Durum</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap print:hidden">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={tableFields.length + 2} className="px-4 py-10 text-center text-slate-400">
                      Kayıt bulunamadı.{" "}
                      <button type="button" onClick={openNew} className="font-semibold text-sky-600 hover:underline print:hidden">
                        Yeni {cfg.singular.toLocaleLowerCase("tr-TR")} ekleyin
                      </button>
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r.id} className="hover:bg-sky-50/40">
                      {tableFields.map((f) => (
                        <td key={f.key} className="px-4 py-2.5 whitespace-nowrap">
                          {renderCell(f, r)}
                        </td>
                      ))}
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            r.active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${r.active ? "bg-emerald-500" : "bg-rose-500"}`} />
                          {r.active ? cfg.status.activeLabel : cfg.status.closedLabel}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`${r.name} düzenle`}
                            onClick={() => setForm({ id: r.id, values: { ...r.values } })}
                            className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`${r.name} sil`}
                            onClick={() => handleDelete(r)}
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className="text-right text-xs text-slate-400">
            {filtered.length} / {records.length} kayıt gösteriliyor
          </p>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

function ModuleUnavailable({ slug, removed }: { slug: string; removed: boolean }) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
      <h1 className="text-lg font-bold text-slate-900">{removed ? "Bu modül kaldırılmıştır" : "Modül bulunamadı"}</h1>
      <p className="mt-1 text-sm text-slate-500">
        {removed
          ? "Bu ekran artık sistemde kullanılmamaktadır."
          : <>&quot;{slug}&quot; adlı bir modül tanımlı değil.</>}
      </p>
      <Link href="/" className="mt-4 inline-flex rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700">
        İş Paneline Dön
      </Link>
    </div>
  );
}

function ModulePageInner() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const slug = String(params?.slug || "");

  if (slug === "sifre-degistirme") {
    redirect("/ayarlar?sekme=sifre");
  }
  if (slug === "kampanya-kaydi") {
    redirect("/modul/kampanyalar");
  }

  const cfg = MODULES[slug];
  if (!cfg) return <ModuleUnavailable slug={slug} removed={REMOVED_SLUGS.has(slug)} />;

  // URL parametreleri (durum / yeni) değişince modül yeniden başlatılır — useEffect içinde setState yok.
  const resetKey = `${slug}|${searchParams.get("durum") || ""}|${searchParams.get("yeni") || ""}`;
  return <ModuleView key={resetKey} cfg={cfg} />;
}

export default function ModulePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Modül yükleniyor...
        </div>
      }
    >
      <ModulePageInner />
    </Suspense>
  );
}
