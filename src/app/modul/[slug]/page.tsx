"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { redirect, useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileSpreadsheet,
  FileText,
  Gift,
  Loader2,
  MapPin,
  MessageSquare,
  MessageSquareWarning,
  Pencil,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Send,
  ShoppingCart,
  Star,
  Tag,
  Trash2,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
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

function formatCurrencyTR(val: number): string {
  return `${(Number.isFinite(val) ? val : 0).toLocaleString("tr-TR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ₺`;
}

/** Canlı TL formatı: 48000 -> 48.000 ; virgülden sonra en fazla 2 hane */
function formatMoneyTyping(raw: string): string {
  const cleaned = raw.replace(/[^\d,]/g, "");
  if (!cleaned) return "";
  const commaIdx = cleaned.indexOf(",");
  let intPart = commaIdx >= 0 ? cleaned.slice(0, commaIdx) : cleaned;
  const decPart = commaIdx >= 0 ? cleaned.slice(commaIdx + 1).replace(/,/g, "").slice(0, 2) : null;
  intPart = intPart.replace(/^0+(?=\d)/, "");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decPart !== null ? `${grouped || "0"},${decPart}` : grouped;
}

function parseMoney(val?: string | null): number {
  if (!val) return 0;
  const s = String(val).trim();
  if (!s) return 0;
  // Saklanan değer "48000.5" (makine formatı) veya "48.000,50" (TR formatı) olabilir
  if (s.includes(",")) {
    const n = Number(s.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    const n = Number(s.replace(/\./g, ""));
    return Number.isFinite(n) ? n : 0;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function moneyToInput(val?: string | null): string {
  const n = parseMoney(val);
  if (!n) return "";
  const [i, d] = n.toFixed(2).split(".");
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return d === "00" ? grouped : `${grouped},${d}`;
}

function norm(val: unknown): string {
  return String(val ?? "").toLocaleLowerCase("tr-TR");
}

function daysBetween(fromIso: string, toIso: string): number | null {
  const a = Date.parse(fromIso.slice(0, 10));
  const b = Date.parse(toIso.slice(0, 10));
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, key: string) => (key in vars ? vars[key] : m));
}

/* ------------------------------------------------------------------ */
/* Module configuration                                                */
/* ------------------------------------------------------------------ */

type FieldType = "text" | "textarea" | "date" | "money" | "number" | "select" | "customer" | "usta" | "rating";

interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  placeholder?: string;
  wide?: boolean;
  inTable?: boolean;
  defaultValue?: string | ((today: string) => string);
}

type SourceKind = "catalog" | "campaigns" | "orders";

interface ModuleConfig {
  slug: string;
  title: string;
  subtitle: string;
  singular: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  source: SourceKind;
  nameKey: string;
  dateKey?: string;
  fields: FieldDef[];
  status?: { activeLabel: string; closedLabel: string; defaultFilter?: "tum" | "aktif" | "kapali" };
  computeActive?: (values: Record<string, string>, today: string) => boolean;
  moneyKey?: string;
  tabs?: { key: string; label: string }[];
}

const todayDefault = (today: string) => today;

const MODULES: Record<string, ModuleConfig> = {
  gorusmeler: {
    slug: "gorusmeler",
    title: "Görüşmeler",
    subtitle: "Müşteri görüşmeleri, takip tarihleri ve adres kartları",
    singular: "Görüşme",
    icon: MessageSquare,
    accent: "from-sky-500 to-indigo-600",
    source: "catalog",
    nameKey: "konu",
    dateKey: "tarih",
    status: { activeLabel: "Takipte", closedLabel: "Sonuçlandı" },
    tabs: [
      { key: "liste", label: "Görüşme Listesi" },
      { key: "adres", label: "Adres Kartları" },
    ],
    fields: [
      { key: "tarih", label: "Görüşme Tarihi", type: "date", required: true, inTable: true, defaultValue: todayDefault },
      { key: "musteri", label: "Müşteri", type: "customer", required: true, inTable: true },
      { key: "konu", label: "Konu", type: "text", required: true, inTable: true, placeholder: "Kombi değişimi bilgi talebi" },
      {
        key: "gorusmeTipi",
        label: "Görüşme Tipi",
        type: "select",
        options: ["Telefon", "Yüz Yüze", "Saha Ziyareti", "E-posta", "WhatsApp"],
        inTable: true,
        defaultValue: "Telefon",
      },
      { key: "gorusen", label: "Görüşen Personel", type: "text", inTable: true },
      {
        key: "sonuc",
        label: "Sonuç",
        type: "select",
        options: ["Takipte", "Teklif Verilecek", "Olumlu", "Olumsuz"],
        inTable: true,
        defaultValue: "Takipte",
      },
      { key: "sonrakiTarih", label: "Sonraki Arama", type: "date", inTable: true },
      { key: "telefon", label: "Telefon", type: "text" },
      { key: "notlar", label: "Görüşme Notları", type: "textarea", wide: true },
    ],
  },
  teklifler: {
    slug: "teklifler",
    title: "Teklifler",
    subtitle: "Müşterilere verilen fiyat teklifleri ve teklif durum takibi",
    singular: "Teklif",
    icon: FileText,
    accent: "from-violet-500 to-fuchsia-600",
    source: "catalog",
    nameKey: "konu",
    dateKey: "tarih",
    moneyKey: "tutar",
    status: { activeLabel: "Aktif", closedLabel: "Kapanmış" },
    fields: [
      { key: "teklifNo", label: "Teklif No", type: "text", inTable: true, placeholder: "Otomatik" },
      { key: "tarih", label: "Teklif Tarihi", type: "date", required: true, inTable: true, defaultValue: todayDefault },
      { key: "musteri", label: "Müşteri", type: "customer", required: true, inTable: true },
      { key: "konu", label: "Teklif Konusu", type: "text", required: true, inTable: true, placeholder: "Yoğuşmalı kombi + tesisat" },
      { key: "tutar", label: "Teklif Tutarı (₺)", type: "money", required: true, inTable: true },
      { key: "gecerlilik", label: "Geçerlilik Tarihi", type: "date", inTable: true },
      {
        key: "sonuc",
        label: "Teklif Sonucu",
        type: "select",
        options: ["Bekliyor", "Kabul Edildi", "Reddedildi", "Revize Edilecek"],
        inTable: true,
        defaultValue: "Bekliyor",
      },
      { key: "hazirlayan", label: "Hazırlayan", type: "text" },
      { key: "notlar", label: "Teklif Detayı / Notlar", type: "textarea", wide: true },
    ],
  },
  sikayetler: {
    slug: "sikayetler",
    title: "Müşteri Şikayetleri",
    subtitle: "Şikayet kayıtları, öncelik ve çözüm takibi",
    singular: "Şikayet",
    icon: MessageSquareWarning,
    accent: "from-rose-500 to-orange-500",
    source: "catalog",
    nameKey: "konu",
    dateKey: "tarih",
    status: { activeLabel: "Aktif", closedLabel: "Çözüldü", defaultFilter: "aktif" },
    fields: [
      { key: "tarih", label: "Şikayet Tarihi", type: "date", required: true, inTable: true, defaultValue: todayDefault },
      { key: "musteri", label: "Müşteri", type: "customer", required: true, inTable: true },
      { key: "konu", label: "Şikayet Konusu", type: "text", required: true, inTable: true },
      {
        key: "kategori",
        label: "Kategori",
        type: "select",
        options: ["Cihaz Arızası", "Montaj / Tesisat", "Usta Davranışı", "Fatura / Ödeme", "Gecikme", "Diğer"],
        inTable: true,
        defaultValue: "Cihaz Arızası",
      },
      {
        key: "oncelik",
        label: "Öncelik",
        type: "select",
        options: ["Düşük", "Normal", "Yüksek", "Acil"],
        inTable: true,
        defaultValue: "Normal",
      },
      { key: "sorumlu", label: "Sorumlu", type: "text", inTable: true },
      { key: "aciklama", label: "Şikayet Detayı", type: "textarea", wide: true },
      { key: "cozum", label: "Çözüm / Yapılan İşlem", type: "textarea", wide: true },
    ],
  },
  servis: {
    slug: "servis",
    title: "Teknik Servis Kayıtları",
    subtitle: "Arıza, bakım ve garanti servis işleri",
    singular: "Servis Kaydı",
    icon: Wrench,
    accent: "from-amber-500 to-orange-600",
    source: "catalog",
    nameKey: "cihaz",
    dateKey: "tarih",
    moneyKey: "ucret",
    status: { activeLabel: "Aktif", closedLabel: "Kapanmış" },
    fields: [
      { key: "servisNo", label: "Servis No", type: "text", inTable: true, placeholder: "Otomatik" },
      { key: "tarih", label: "Servis Tarihi", type: "date", required: true, inTable: true, defaultValue: todayDefault },
      { key: "musteri", label: "Müşteri", type: "customer", required: true, inTable: true },
      { key: "cihaz", label: "Cihaz", type: "text", required: true, inTable: true, placeholder: "Kombi - Marka / Model" },
      { key: "seriNo", label: "Cihaz Seri No", type: "text" },
      {
        key: "servisTipi",
        label: "Servis Tipi",
        type: "select",
        options: ["Arıza", "Periyodik Bakım", "Montaj", "Garanti", "Kontrol / Gaz Açma"],
        inTable: true,
        defaultValue: "Arıza",
      },
      { key: "usta", label: "Usta / Firma", type: "usta", inTable: true },
      { key: "ucret", label: "Servis Ücreti (₺)", type: "money", inTable: true },
      { key: "ariza", label: "Arıza / Talep", type: "textarea", wide: true },
      { key: "yapilan", label: "Yapılan İşlem", type: "textarea", wide: true },
    ],
  },
  gorevler: {
    slug: "gorevler",
    title: "Görevler",
    subtitle: "Personel görevleri, sorumlular ve termin tarihleri",
    singular: "Görev",
    icon: ClipboardList,
    accent: "from-emerald-500 to-teal-600",
    source: "catalog",
    nameKey: "baslik",
    dateKey: "terminTarihi",
    status: { activeLabel: "Aktif", closedLabel: "Tamamlandı" },
    fields: [
      { key: "baslik", label: "Görev Başlığı", type: "text", required: true, inTable: true },
      { key: "sorumlu", label: "Sorumlu", type: "text", required: true, inTable: true },
      { key: "baslangic", label: "Veriliş Tarihi", type: "date", inTable: true, defaultValue: todayDefault },
      { key: "terminTarihi", label: "Termin Tarihi", type: "date", required: true, inTable: true },
      {
        key: "oncelik",
        label: "Öncelik",
        type: "select",
        options: ["Düşük", "Normal", "Yüksek", "Acil"],
        inTable: true,
        defaultValue: "Normal",
      },
      { key: "musteri", label: "İlgili Müşteri", type: "customer", inTable: true },
      { key: "aciklama", label: "Açıklama", type: "textarea", wide: true },
    ],
  },
  anketler: {
    slug: "anketler",
    title: "Müşteri Memnuniyet Anketleri",
    subtitle: "Montaj ve servis sonrası memnuniyet puanları",
    singular: "Anket",
    icon: Star,
    accent: "from-yellow-400 to-amber-600",
    source: "catalog",
    nameKey: "anketKonusu",
    dateKey: "tarih",
    fields: [
      { key: "tarih", label: "Anket Tarihi", type: "date", required: true, inTable: true, defaultValue: todayDefault },
      { key: "musteri", label: "Müşteri", type: "customer", required: true, inTable: true },
      {
        key: "anketKonusu",
        label: "Anket Konusu",
        type: "select",
        options: ["Montaj Sonrası Memnuniyet", "Servis Memnuniyeti", "Satış Süreci", "Genel Memnuniyet"],
        required: true,
        inTable: true,
        defaultValue: "Montaj Sonrası Memnuniyet",
      },
      { key: "puan", label: "Genel Puan", type: "rating", inTable: true, defaultValue: "5" },
      { key: "ustaPuan", label: "Usta Puanı", type: "rating", inTable: true, defaultValue: "5" },
      {
        key: "tavsiye",
        label: "Bizi Tavsiye Eder mi?",
        type: "select",
        options: ["Evet", "Belki", "Hayır"],
        inTable: true,
        defaultValue: "Evet",
      },
      { key: "anketor", label: "Anketi Yapan", type: "text" },
      { key: "notlar", label: "Müşteri Görüşü / Notlar", type: "textarea", wide: true },
    ],
  },
  sms: {
    slug: "sms",
    title: "SMS",
    subtitle: "Doğum günü mesajları, ödeme hatırlatmaları ve SMS kalıpları",
    singular: "SMS Kalıbı",
    icon: Send,
    accent: "from-cyan-500 to-blue-600",
    source: "catalog",
    nameKey: "kalipAdi",
    tabs: [
      { key: "dogumgunu", label: "Doğum Günü Mesajı" },
      { key: "odeme", label: "Ödeme Hatırlatma" },
      { key: "kaliplar", label: "SMS Kalıpları" },
    ],
    fields: [
      { key: "kalipAdi", label: "Kalıp Adı", type: "text", required: true, inTable: true },
      {
        key: "tur",
        label: "Kalıp Türü",
        type: "select",
        options: ["Doğum Günü", "Ödeme Hatırlatma", "Genel Duyuru", "Randevu / Servis"],
        inTable: true,
        defaultValue: "Genel Duyuru",
      },
      {
        key: "metin",
        label: "Mesaj Metni ({AD}, {TUTAR}, {VADE}, {SATISNO} kullanılabilir)",
        type: "textarea",
        required: true,
        inTable: true,
        wide: true,
      },
    ],
  },
  kampanyalar: {
    slug: "kampanyalar",
    title: "Kampanya Kaydı",
    subtitle: "Sezonluk kombi, tesisat ve vade kampanyaları",
    singular: "Kampanya",
    icon: Tag,
    accent: "from-pink-500 to-rose-600",
    source: "campaigns",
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
    title: "Siparişler",
    subtitle: "Tedarikçi siparişleri, sorumlular ve termin takibi",
    singular: "Sipariş",
    icon: ShoppingCart,
    accent: "from-indigo-500 to-blue-700",
    source: "orders",
    nameKey: "orderNo",
    dateKey: "orderDate",
    status: { activeLabel: "Termin İçinde", closedLabel: "Termini Geçmiş" },
    computeActive: (v, today) => !v.dueDate || v.dueDate >= today,
    fields: [
      { key: "orderNo", label: "Sipariş No", type: "text", required: true, inTable: true },
      { key: "orderDate", label: "Sipariş Tarihi", type: "date", required: true, inTable: true, defaultValue: todayDefault },
      { key: "company", label: "Firma", type: "usta", required: true, inTable: true },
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

/* ------------------------------------------------------------------ */
/* Record adapter                                                      */
/* ------------------------------------------------------------------ */

interface ModRecord {
  id: number;
  name: string;
  active: boolean;
  values: Record<string, string>;
}

function parseJsonValues(desc: string): Record<string, string> {
  if (!desc) return {};
  try {
    const parsed: unknown = JSON.parse(desc);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        out[k] = v === null || v === undefined ? "" : String(v);
      }
      return out;
    }
  } catch {
    /* düz metin açıklama */
  }
  return { notlar: desc };
}

function loadRecords(cfg: ModuleConfig, data: GasProData | null, today: string): ModRecord[] {
  if (!data) return [];
  if (cfg.source === "catalog") {
    const key = `mod_${cfg.slug}`;
    return (data.catalogs || [])
      .filter((c) => c.catalogKey === key)
      .map((c) => {
        const values = parseJsonValues(c.description);
        if (!values[cfg.nameKey]) values[cfg.nameKey] = c.name;
        return { id: c.id, name: c.name, active: c.active !== false, values };
      });
  }
  const list: { id: number }[] = (cfg.source === "campaigns" ? data.campaigns : data.orders) || [];
  return list.map((item) => {
    const values: Record<string, string> = {};
    for (const [k, v] of Object.entries(item as unknown as Record<string, unknown>)) {
      if (k !== "id") values[k] = v === null || v === undefined ? "" : String(v);
    }
    return {
      id: item.id,
      name: values[cfg.nameKey] || `#${item.id}`,
      active: cfg.computeActive ? cfg.computeActive(values, today) : true,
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

function RatingStars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} / 5 puan`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`h-3.5 w-3.5 ${i <= value ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
      ))}
    </span>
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
  initialActive,
  customerNames,
  ustaNames,
  busy,
  onClose,
  onSubmit,
}: {
  cfg: ModuleConfig;
  initial: Record<string, string>;
  editingId: number | null;
  initialActive: boolean;
  customerNames: string[];
  ustaNames: string[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: Record<string, string>, active: boolean) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v = { ...initial };
    for (const f of cfg.fields) {
      if (f.type === "money") v[f.key] = moneyToInput(v[f.key]);
    }
    return v;
  });
  const [active, setActive] = useState(initialActive);
  const setVal = (key: string, val: string) => setValues((prev) => ({ ...prev, [key]: val }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(values)) out[k] = v;
    for (const f of cfg.fields) {
      const raw = (values[f.key] ?? "").trim();
      out[f.key] = f.type === "money" ? (raw ? String(parseMoney(raw)) : "") : raw;
    }
    onSubmit(out, active);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`${cfg.singular} formu`}
    >
      <form onSubmit={handleSubmit} className="my-8 w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className={`flex items-center justify-between bg-linear-to-r ${cfg.accent} px-5 py-4 text-white`}>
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
              <div key={f.key} className={f.wide || f.type === "textarea" ? "sm:col-span-2" : ""}>
                <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-600">
                  {f.label}
                  {f.required ? " *" : ""}
                </label>
                {f.type === "textarea" ? (
                  <textarea
                    id={id}
                    required={f.required}
                    rows={3}
                    value={val}
                    placeholder={f.placeholder}
                    onChange={(e) => setVal(f.key, e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100"
                  />
                ) : f.type === "select" ? (
                  <select id={id} required={f.required} value={val} onChange={(e) => setVal(f.key, e.target.value)} className={inputCls}>
                    <option value="">Seçiniz...</option>
                    {(f.options || []).map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                    {val && !(f.options || []).includes(val) && <option value={val}>{val}</option>}
                  </select>
                ) : f.type === "rating" ? (
                  <div className="flex h-9 items-center gap-1" id={id}>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={`${i} puan`}
                        onClick={() => setVal(f.key, String(i))}
                        className="rounded p-0.5 hover:bg-amber-50"
                      >
                        <Star className={`h-6 w-6 ${i <= Number(val || 0) ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
                      </button>
                    ))}
                    <span className="ml-2 text-xs font-semibold text-slate-500">{val || 0} / 5</span>
                  </div>
                ) : f.type === "customer" || f.type === "usta" ? (
                  <>
                    <input
                      id={id}
                      required={f.required}
                      list={`${id}-list`}
                      value={val}
                      autoComplete="off"
                      placeholder={f.type === "customer" ? "Müşteri adı yazın / seçin" : "Firma / usta seçin"}
                      onChange={(e) => setVal(f.key, e.target.value)}
                      className={inputCls}
                    />
                    <datalist id={`${id}-list`}>
                      {(f.type === "customer" ? customerNames : ustaNames).map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  </>
                ) : f.type === "money" ? (
                  <input
                    id={id}
                    required={f.required}
                    inputMode="decimal"
                    value={val}
                    placeholder="0"
                    onChange={(e) => setVal(f.key, formatMoneyTyping(e.target.value))}
                    className={`${inputCls} text-right font-semibold tabular-nums`}
                  />
                ) : (
                  <input
                    id={id}
                    required={f.required}
                    type={f.type === "date" ? "date" : f.type === "number" ? "number" : "text"}
                    value={val}
                    placeholder={f.placeholder}
                    onChange={(e) => setVal(f.key, e.target.value)}
                    className={inputCls}
                  />
                )}
              </div>
            );
          })}

          {cfg.status && !cfg.computeActive && (
            <div className="sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Durum</span>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setActive(true)}
                  className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
                    active ? "bg-emerald-600 text-white shadow-xs" : "text-slate-600 hover:bg-white"
                  }`}
                >
                  {cfg.status.activeLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setActive(false)}
                  className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
                    !active ? "bg-slate-700 text-white shadow-xs" : "text-slate-600 hover:bg-white"
                  }`}
                >
                  {cfg.status.closedLabel}
                </button>
              </div>
            </div>
          )}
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
/* Address cards (Görüşmeler > Adres Kartları)                         */
/* ------------------------------------------------------------------ */

interface AddressRow {
  customerId: number;
  name: string;
  tip: string;
  adres: string;
  aboneNo: string;
  telefon: string;
  semt: string;
}

function AddressCardsView({ data, search }: { data: GasProData | null; search: string }) {
  const q = norm(search.trim());
  const rows = useMemo(() => {
    if (!data) return [] as AddressRow[];
    const out: AddressRow[] = [];
    for (const c of data.customers) {
      const main = [
        c.neighborhood,
        c.avenue,
        c.street,
        c.siteName,
        c.apartment,
        c.kapiNo ? `No:${c.kapiNo}` : "",
        c.daireNo ? `D:${c.daireNo}` : "",
        c.ilce,
        c.il,
      ]
        .filter(Boolean)
        .join(" ");
      out.push({
        customerId: c.id,
        name: c.fullName,
        tip: "Ana Adres",
        adres: c.address || main || "-",
        aboneNo: c.aboneNo || "-",
        telefon: c.mobile || c.phone || "-",
        semt: c.semt || c.neighborhood || "-",
      });
      for (const a of c.addresses || []) {
        out.push({
          customerId: c.id,
          name: c.fullName,
          tip: a.adresTipi || "Ek Adres",
          adres:
            [a.mahalle, a.cadde, a.sokak, a.site, a.apartman, a.kapiNo ? `No:${a.kapiNo}` : "", a.daireNo ? `D:${a.daireNo}` : "", a.ilce, a.il]
              .filter(Boolean)
              .join(" ") || "-",
          aboneNo: a.aboneNo || "-",
          telefon: a.telefon || c.mobile || c.phone || "-",
          semt: a.semt || a.mahalle || "-",
        });
      }
    }
    return out.filter(
      (r) => !q || norm(r.name).includes(q) || norm(r.adres).includes(q) || norm(r.aboneNo).includes(q) || norm(r.telefon).includes(q)
    );
  }, [data, q]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between print:hidden">
        <span className="text-xs font-semibold text-slate-500">{rows.length} adres kartı</span>
        <button
          type="button"
          onClick={() =>
            exportRowsToCsv(
              "adres-kartlari",
              ["Müşteri", "Adres Tipi", "Semt", "Adres", "Abone No", "Telefon"],
              rows.map((r) => [r.name, r.tip, r.semt, r.adres, r.aboneNo, r.telefon])
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          <FileSpreadsheet className="h-4 w-4" /> Excel / CSV
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400">
            Adres kaydı bulunamadı.
          </div>
        ) : (
          rows.slice(0, 300).map((r, idx) => (
            <div key={`${r.customerId}-${idx}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/musteriler?id=${r.customerId}`} className="font-semibold text-sky-700 hover:underline">
                  {r.name}
                </Link>
                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">{r.tip}</span>
              </div>
              <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                <span>{r.adres}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                <span>Semt: {r.semt}</span>
                <span>Abone: {r.aboneNo}</span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3" /> {r.telefon}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
      {rows.length > 300 && (
        <p className="text-center text-xs text-slate-400">İlk 300 adres gösteriliyor. Aramayı daraltın veya CSV alın.</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SMS views                                                           */
/* ------------------------------------------------------------------ */

function SmsSendButton({ phone, text }: { phone: string; text: string }) {
  const { showToast } = useGasPro();
  const clean = phone.replace(/[^\d+]/g, "");
  return (
    <div className="inline-flex items-center gap-1">
      {clean ? (
        <a
          href={`sms:${clean}?body=${encodeURIComponent(text)}`}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
        >
          <Send className="h-3.5 w-3.5" /> Gönder
        </a>
      ) : (
        <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-400">
          <Send className="h-3.5 w-3.5" /> Tel yok
        </span>
      )}
      <button
        type="button"
        aria-label="Mesajı kopyala"
        onClick={() => {
          if (!navigator.clipboard) {
            showToast("Tarayıcı panoya kopyalamayı desteklemiyor.");
            return;
          }
          navigator.clipboard
            .writeText(text)
            .then(() => showToast("Mesaj panoya kopyalandı."))
            .catch(() => showToast("Kopyalanamadı."));
        }}
        className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface SmsTemplate {
  id: string;
  name: string;
  text: string;
}

function TemplatePicker({ templates, value, onChange }: { templates: SmsTemplate[]; value: string; onChange: (id: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} max-w-xs`} aria-label="SMS kalıbı">
      {templates.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  );
}

const DEFAULT_BIRTHDAY_TEXT =
  "Sayın {AD}, doğum gününüzü en içten dileklerimizle kutlarız. Sağlıklı ve mutlu nice yıllar dileriz. Boğaziçi Doğalgaz";
const DEFAULT_PAYMENT_TEXT =
  "Sayın {AD}, {SATISNO} numaralı işinize ait {TUTAR} tutarındaki ödemenizin vadesi {VADE} tarihinde dolmuştur. Bilgilerinize sunarız. Boğaziçi Doğalgaz";

function BirthdayView({ data, records, search, today }: { data: GasProData | null; records: ModRecord[]; search: string; today: string }) {
  const [range, setRange] = useState<"bugun" | "hafta" | "ay" | "tum">("ay");
  const templates = useMemo<SmsTemplate[]>(() => {
    const own = records
      .filter((r) => r.values.tur === "Doğum Günü" && r.values.metin)
      .map((r) => ({ id: String(r.id), name: r.name, text: r.values.metin }));
    return [{ id: "default", name: "Varsayılan Doğum Günü Mesajı", text: DEFAULT_BIRTHDAY_TEXT }, ...own];
  }, [records]);
  const [tplId, setTplId] = useState("default");
  const tpl = templates.find((t) => t.id === tplId) || templates[0];
  const q = norm(search.trim());

  const rows = useMemo(() => {
    if (!data) return [];
    const year = Number(today.slice(0, 4));
    return data.customers
      .filter((c) => c.dogumTarihi && /^\d{4}-\d{2}-\d{2}/.test(c.dogumTarihi))
      .map((c) => {
        const birth = c.dogumTarihi as string;
        const md = birth.slice(5, 10);
        let next = `${year}-${md}`;
        let diff = daysBetween(today, next) ?? 0;
        if (diff < 0) {
          next = `${year + 1}-${md}`;
          diff = daysBetween(today, next) ?? 0;
        }
        const age = Number(next.slice(0, 4)) - Number(birth.slice(0, 4));
        return { c, next, diff, age };
      })
      .filter((r) => {
        if (range === "bugun") return r.diff === 0;
        if (range === "hafta") return r.diff <= 7;
        if (range === "ay") return r.diff <= 31;
        return true;
      })
      .filter((r) => !q || norm(r.c.fullName).includes(q) || norm(r.c.mobile).includes(q))
      .sort((a, b) => a.diff - b.diff);
  }, [data, today, range, q]);

  const withBirth = (data?.customers || []).filter((c) => c.dogumTarihi).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Doğum Tarihi Kayıtlı Müşteri" value={String(withBirth)} tone="bg-pink-50 text-pink-600" icon={Gift} />
        <StatCard label="Listelenen" value={String(rows.length)} tone="bg-sky-50 text-sky-600" icon={CalendarClock} />
        <StatCard label="Bugün Doğum Günü" value={String(rows.filter((r) => r.diff === 0).length)} tone="bg-amber-50 text-amber-600" icon={Star} />
      </div>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {(
          [
            ["bugun", "Bugün"],
            ["hafta", "7 Gün"],
            ["ay", "30 Gün"],
            ["tum", "Tümü"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setRange(k)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              range === k ? "bg-pink-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <TemplatePicker templates={templates} value={tpl.id} onChange={setTplId} />
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                "dogum-gunu-sms",
                ["Müşteri", "Cep Tel", "Doğum Tarihi", "Doğum Günü", "Kalan Gün", "Mesaj"],
                rows.map((r) => [
                  r.c.fullName,
                  r.c.mobile || r.c.phone,
                  formatDateTR(r.c.dogumTarihi),
                  formatDateTR(r.next),
                  r.diff,
                  fillTemplate(tpl.text, { AD: r.c.fullName }),
                ])
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-4 w-4" /> CSV
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Müşteri</th>
              <th className="px-4 py-3">Cep Tel</th>
              <th className="px-4 py-3">Doğum Tarihi</th>
              <th className="px-4 py-3">Doğum Günü</th>
              <th className="px-4 py-3">Yaş</th>
              <th className="px-4 py-3">Kalan</th>
              <th className="px-4 py-3 text-right print:hidden">SMS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  Seçilen aralıkta doğum günü olan müşteri yok. (Müşteri kartlarına doğum tarihi girilmelidir.)
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.c.id} className={r.diff === 0 ? "bg-pink-50/60" : "hover:bg-sky-50/40"}>
                  <td className="px-4 py-2.5">
                    <Link href={`/musteriler?id=${r.c.id}`} className="font-semibold text-sky-700 hover:underline">
                      {r.c.fullName}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{r.c.mobile || r.c.phone || "-"}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTR(r.c.dogumTarihi)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTR(r.next)}</td>
                  <td className="px-4 py-2.5">{r.age}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {r.diff === 0 ? (
                      <span className="rounded-full bg-pink-600 px-2 py-0.5 text-xs font-semibold text-white">Bugün</span>
                    ) : (
                      `${r.diff} gün`
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right print:hidden">
                    <SmsSendButton phone={r.c.mobile || r.c.phone || ""} text={fillTemplate(tpl.text, { AD: r.c.fullName })} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface PaymentRow {
  key: string;
  saleNo: string;
  customerId: number;
  customer: string;
  phone: string;
  vade: string;
  tutar: number;
  kalan: number;
  gecikme: number;
}

function PaymentReminderView({ data, records, search, today }: { data: GasProData | null; records: ModRecord[]; search: string; today: string }) {
  const [onlyOverdue, setOnlyOverdue] = useState(true);
  const templates = useMemo<SmsTemplate[]>(() => {
    const own = records
      .filter((r) => r.values.tur === "Ödeme Hatırlatma" && r.values.metin)
      .map((r) => ({ id: String(r.id), name: r.name, text: r.values.metin }));
    return [{ id: "default", name: "Varsayılan Ödeme Hatırlatma", text: DEFAULT_PAYMENT_TEXT }, ...own];
  }, [records]);
  const [tplId, setTplId] = useState("default");
  const tpl = templates.find((t) => t.id === tplId) || templates[0];
  const q = norm(search.trim());

  const rows = useMemo(() => {
    if (!data) return [] as PaymentRow[];
    const phoneById = new Map(data.customers.map((c) => [c.id, c.mobile || c.phone || ""]));
    const out: PaymentRow[] = [];
    for (const s of data.sales) {
      if (s.iptal) continue;
      const kalan = (s.totalAmount || 0) - (s.paidAmount || 0);
      if (kalan <= 0.5) continue;
      const phone = phoneById.get(s.customerId) || s.phone || "";
      const payments = (s.payments || []).filter((p) => p.vade);
      if (payments.length > 0) {
        for (const p of payments) {
          out.push({
            key: `${s.id}-${p.id}`,
            saleNo: s.saleNo,
            customerId: s.customerId,
            customer: s.customerName,
            phone,
            vade: p.vade,
            tutar: p.tutar || 0,
            kalan,
            gecikme: daysBetween(p.vade, today) ?? 0,
          });
        }
      } else {
        const vade = s.faturaTarihi || s.saleDate || today;
        out.push({
          key: `${s.id}`,
          saleNo: s.saleNo,
          customerId: s.customerId,
          customer: s.customerName,
          phone,
          vade,
          tutar: kalan,
          kalan,
          gecikme: daysBetween(vade, today) ?? 0,
        });
      }
    }
    return out
      .filter((r) => !onlyOverdue || r.gecikme > 0)
      .filter((r) => !q || norm(r.customer).includes(q) || norm(r.saleNo).includes(q) || norm(r.phone).includes(q))
      .sort((a, b) => b.gecikme - a.gecikme);
  }, [data, today, onlyOverdue, q]);

  const totalKalan = rows.reduce((s, r) => s + r.tutar, 0);
  const msgFor = (r: PaymentRow) =>
    fillTemplate(tpl.text, {
      AD: r.customer,
      TUTAR: formatCurrencyTR(r.tutar),
      VADE: formatDateTR(r.vade),
      SATISNO: r.saleNo,
    });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Hatırlatılacak Ödeme" value={String(rows.length)} tone="bg-rose-50 text-rose-600" icon={Wallet} />
        <StatCard label="Toplam Tutar" value={formatCurrencyTR(totalKalan)} tone="bg-amber-50 text-amber-600" icon={CalendarClock} />
        <StatCard
          label="30+ Gün Gecikmiş"
          value={String(rows.filter((r) => r.gecikme > 30).length)}
          tone="bg-red-50 text-red-600"
          icon={MessageSquareWarning}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
          <input type="checkbox" checked={onlyOverdue} onChange={(e) => setOnlyOverdue(e.target.checked)} />
          Sadece vadesi geçenler
        </label>
        <div className="ml-auto flex items-center gap-2">
          <TemplatePicker templates={templates} value={tpl.id} onChange={setTplId} />
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                "odeme-hatirlatma-sms",
                ["Satış No", "Müşteri", "Telefon", "Vade", "Gecikme (Gün)", "Tutar", "Kalan Bakiye", "Mesaj"],
                rows.map((r) => [r.saleNo, r.customer, r.phone, formatDateTR(r.vade), r.gecikme, Math.round(r.tutar), Math.round(r.kalan), msgFor(r)])
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-4 w-4" /> CSV
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Satış No</th>
              <th className="px-4 py-3">Müşteri</th>
              <th className="px-4 py-3">Telefon</th>
              <th className="px-4 py-3">Vade</th>
              <th className="px-4 py-3">Gecikme</th>
              <th className="px-4 py-3 text-right">Tutar</th>
              <th className="px-4 py-3 text-right">Kalan Bakiye</th>
              <th className="px-4 py-3 text-right print:hidden">SMS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Hatırlatılacak ödeme bulunmuyor.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.key} className="hover:bg-sky-50/40">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <Link
                      href={`/satislar?ara=${encodeURIComponent(r.saleNo)}`}
                      className="font-mono text-xs font-semibold text-sky-700 hover:underline"
                    >
                      {r.saleNo}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <Link href={`/musteriler?id=${r.customerId}`} className="font-semibold text-slate-800 hover:text-sky-700 hover:underline">
                      {r.customer}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{r.phone || "-"}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTR(r.vade)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {r.gecikme > 0 ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          r.gecikme > 30 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {r.gecikme} gün
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500">{Math.abs(r.gecikme)} gün var</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatCurrencyTR(r.tutar)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-rose-600">{formatCurrencyTR(r.kalan)}</td>
                  <td className="px-4 py-2.5 text-right print:hidden">
                    <SmsSendButton phone={r.phone} text={msgFor(r)} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Generic module                                                      */
/* ------------------------------------------------------------------ */

interface FormState {
  id: number | null;
  values: Record<string, string>;
  active: boolean;
}

function ModuleView({ cfg }: { cfg: ModuleConfig }) {
  const { data, loading, refresh, showToast, confirmDelete } = useGasPro();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const [statusFilter, setStatusFilter] = useState<"tum" | "aktif" | "kapali">(() => {
    const d = searchParams.get("durum");
    return d === "aktif" || d === "kapali" ? d : cfg.status?.defaultFilter || "tum";
  });
  const [tab, setTab] = useState<string>(() => {
    if (!cfg.tabs) return "";
    const s = searchParams.get("sekme");
    const found = cfg.tabs.find((t) => t.key === s);
    return found ? found.key : cfg.tabs[0].key;
  });
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<FormState | null>(() =>
    searchParams.get("yeni") === "1" ? { id: null, values: defaultValuesFor(cfg, today), active: true } : null
  );

  const records = useMemo(() => loadRecords(cfg, data, today), [cfg, data, today]);
  const customerNames = useMemo(
    () =>
      Array.from(new Set((data?.customers || []).map((c) => c.fullName).filter(Boolean))).sort((a, b) => a.localeCompare(b, "tr")),
    [data?.customers]
  );
  const ustaNames = useMemo(
    () => Array.from(new Set((data?.companies || []).map((c) => c.unvan).filter(Boolean))).sort((a, b) => a.localeCompare(b, "tr")),
    [data?.companies]
  );
  const customerIdByName = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of data?.customers || []) m.set(norm(c.fullName), c.id);
    return m;
  }, [data?.customers]);
  const companyIdByName = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of data?.companies || []) m.set(norm(c.unvan), c.id);
    return m;
  }, [data?.companies]);

  const isSms = cfg.slug === "sms";
  const listMode = !cfg.tabs || tab === "liste" || tab === "kaliplar";

  const q = norm(search.trim());
  const filtered = useMemo(() => {
    return records
      .filter((r) => {
        if (!cfg.status) return true;
        if (statusFilter === "aktif") return r.active;
        if (statusFilter === "kapali") return !r.active;
        return true;
      })
      .filter((r) => {
        if (!cfg.dateKey || (!startDate && !endDate)) return true;
        const d = (r.values[cfg.dateKey] || "").slice(0, 10);
        if (!d) return false;
        if (startDate && d < startDate) return false;
        if (endDate && d > endDate) return false;
        return true;
      })
      .filter((r) => !q || Object.values(r.values).some((v) => norm(v).includes(q)))
      .sort((a, b) => {
        if (cfg.dateKey) {
          const da = a.values[cfg.dateKey] || "";
          const db = b.values[cfg.dateKey] || "";
          if (da !== db) return db.localeCompare(da);
        }
        return b.id - a.id;
      });
  }, [records, cfg, statusFilter, startDate, endDate, q]);

  const tableFields = cfg.fields.filter((f) => f.inTable);

  const closeForm = () => {
    setForm(null);
    if (searchParams.get("yeni")) {
      const sp = new URLSearchParams(searchParams.toString());
      sp.delete("yeni");
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    }
  };

  const openNew = () => setForm({ id: null, values: defaultValuesFor(cfg, today), active: true });

  const nextNumber = (prefix: string, key: string) => {
    let max = 0;
    for (const r of records) {
      const m = /(\d+)\s*$/.exec(r.values[key] || "");
      if (m) max = Math.max(max, Number(m[1]));
    }
    return `${prefix}-${String(max + 1).padStart(4, "0")}`;
  };

  const handleSubmit = async (values: Record<string, string>, active: boolean) => {
    if (!form) return;
    const v = { ...values };
    if (cfg.slug === "teklifler" && !v.teklifNo) v.teklifNo = nextNumber("TKL", "teklifNo");
    if (cfg.slug === "servis" && !v.servisNo) v.servisNo = nextNumber("SRV", "servisNo");
    if (cfg.source === "catalog") {
      for (const f of cfg.fields) {
        if (f.type === "customer") {
          const id = customerIdByName.get(norm(v[f.key]));
          v[`${f.key}Id`] = id ? String(id) : "";
        }
        if (f.type === "usta") {
          const id = companyIdByName.get(norm(v[f.key]));
          v[`${f.key}Id`] = id ? String(id) : "";
        }
      }
    }

    const name = (v[cfg.nameKey] || "").trim() || cfg.singular;
    const entity = cfg.source === "catalog" ? "catalogs" : cfg.source;
    let body: Record<string, unknown>;
    if (cfg.source === "catalog") {
      body = {
        catalogKey: `mod_${cfg.slug}`,
        name,
        description: JSON.stringify({ ...v, updatedAt: new Date().toISOString() }),
        active,
      };
    } else {
      body = {};
      for (const f of cfg.fields) body[f.key] = v[f.key] ?? "";
      if (cfg.slug === "kampanyalar" && !body.saleCode) body.saleCode = `KMP-${records.length + 1}`;
    }
    if (form.id !== null) body.id = form.id;

    setBusy(true);
    try {
      const res = await fetch(`/api/gaspro/${entity}`, {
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

  const toggleStatus = async (r: ModRecord) => {
    if (cfg.source !== "catalog") return;
    try {
      const res = await fetch("/api/gaspro/catalogs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: r.id, active: !r.active }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Durum güncellenemedi.");
      }
      await refresh();
      const label = !r.active ? cfg.status?.activeLabel ?? "Aktif" : cfg.status?.closedLabel ?? "Kapalı";
      showToast(`${r.name}: ${label} olarak işaretlendi.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Durum güncellenemedi.");
    }
  };

  const handleDelete = (r: ModRecord) => {
    const entity = cfg.source === "catalog" ? "catalogs" : cfg.source;
    confirmDelete(`"${r.name}" ${cfg.singular.toLocaleLowerCase("tr-TR")} kaydını silmek istediğinize emin misiniz?`, async () => {
      try {
        const res = await fetch(`/api/gaspro/${entity}?id=${r.id}`, { method: "DELETE" });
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

  const exportCsv = () => {
    const headers = [...tableFields.map((f) => f.label), ...(cfg.status ? ["Durum"] : [])];
    const rows = filtered.map((r) => [
      ...tableFields.map((f) => {
        const val = r.values[f.key] || "";
        if (f.type === "money") return Math.round(parseMoney(val) * 100) / 100;
        if (f.type === "date") return val ? formatDateTR(val) : "";
        return val;
      }),
      ...(cfg.status ? [r.active ? cfg.status.activeLabel : cfg.status.closedLabel] : []),
    ]);
    exportRowsToCsv(`${cfg.slug}-${today}`, headers, rows);
    showToast(`${rows.length} kayıt CSV olarak indirildi.`);
  };

  const switchTab = (key: string) => {
    setTab(key);
    const sp = new URLSearchParams(searchParams.toString());
    sp.set("sekme", key);
    sp.delete("yeni");
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  /* Summary stats */
  const activeCount = records.filter((r) => r.active).length;
  const moneyKey = cfg.moneyKey;
  const moneyTotal = moneyKey ? filtered.reduce((s, r) => s + parseMoney(r.values[moneyKey]), 0) : 0;
  const ratingVals = cfg.slug === "anketler" ? filtered.map((r) => Number(r.values.puan || 0)).filter((n) => n > 0) : [];
  const ratingAvg = ratingVals.length ? ratingVals.reduce((a, b) => a + b, 0) / ratingVals.length : 0;
  const overdueTasks =
    cfg.slug === "gorevler" ? records.filter((r) => r.active && r.values.terminTarihi && r.values.terminTarihi < today).length : 0;
  const followUpsDue =
    cfg.slug === "gorusmeler" ? records.filter((r) => r.active && r.values.sonrakiTarih && r.values.sonrakiTarih <= today).length : 0;

  const renderCell = (f: FieldDef, r: ModRecord): React.ReactNode => {
    const val = r.values[f.key] || "";
    if (f.type === "customer" && val) {
      const id = r.values[`${f.key}Id`] || String(customerIdByName.get(norm(val)) ?? "");
      return id ? (
        <Link href={`/musteriler?id=${id}`} className="font-semibold text-sky-700 hover:underline">
          {val}
        </Link>
      ) : (
        <span className="font-semibold text-slate-800">{val}</span>
      );
    }
    if (f.type === "usta" && val) {
      const id = companyIdByName.get(norm(val));
      return id ? (
        <Link href={`/firmalar?id=${id}`} className="text-indigo-700 hover:underline">
          {val}
        </Link>
      ) : (
        val
      );
    }
    if (f.type === "rating") return <RatingStars value={Number(val || 0)} />;
    if (f.type === "money") return <span className="font-semibold tabular-nums">{val ? formatCurrencyTR(parseMoney(val)) : "-"}</span>;
    if (f.key === "terminTarihi" && val && r.active && val < today) {
      return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">{formatDateTR(val)} (gecikti)</span>;
    }
    if ((f.key === "oncelik" && (val === "Acil" || val === "Yüksek")) || (f.key === "sonuc" && (val === "Reddedildi" || val === "Olumsuz"))) {
      return <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">{val}</span>;
    }
    if (f.key === "sonuc" && (val === "Kabul Edildi" || val === "Olumlu")) {
      return <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">{val}</span>;
    }
    if (f.type === "textarea") return <span className="line-clamp-2 max-w-md text-xs text-slate-600">{val || "-"}</span>;
    if (!val) return "-";
    if (f.type === "date") return formatDateTR(val);
    return val;
  };

  const Icon = cfg.icon;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className={`relative overflow-hidden rounded-2xl bg-linear-to-r ${cfg.accent} p-5 text-white shadow-md`}>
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
            {listMode && (
              <button
                type="button"
                onClick={openNew}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-100"
              >
                <Plus className="h-4 w-4" /> Yeni {cfg.singular}
              </button>
            )}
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

      {/* Tabs */}
      {cfg.tabs && (
        <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs print:hidden">
          {cfg.tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => switchTab(t.key)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                tab === t.key ? `bg-linear-to-r ${cfg.accent} text-white shadow-xs` : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs print:hidden">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ara (müşteri, konu, telefon, not...)"
            aria-label="Ara"
            className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none"
          />
        </div>
        {listMode && cfg.dateKey && (
          <>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Başlangıç tarihi"
              className={`${inputCls} w-auto`}
            />
            <span className="text-xs text-slate-400">—</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Bitiş tarihi"
              className={`${inputCls} w-auto`}
            />
          </>
        )}
        {listMode && cfg.status && (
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
                onClick={() => setStatusFilter(k)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  statusFilter === k ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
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
        {listMode && (
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-4 w-4" /> Excel / CSV
          </button>
        )}
      </div>

      {loading && !data ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Veriler yükleniyor...
        </div>
      ) : cfg.slug === "gorusmeler" && tab === "adres" ? (
        <AddressCardsView data={data} search={search} />
      ) : isSms && tab === "dogumgunu" ? (
        <BirthdayView data={data} records={records} search={search} today={today} />
      ) : isSms && tab === "odeme" ? (
        <PaymentReminderView data={data} records={records} search={search} today={today} />
      ) : (
        <>
          {/* Stats */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={`Toplam ${cfg.singular}`} value={String(records.length)} tone="bg-sky-50 text-sky-600" icon={Icon} />
            {cfg.status ? (
              <>
                <StatCard label={cfg.status.activeLabel} value={String(activeCount)} tone="bg-emerald-50 text-emerald-600" icon={CheckCircle2} />
                <StatCard label={cfg.status.closedLabel} value={String(records.length - activeCount)} tone="bg-slate-100 text-slate-600" icon={X} />
              </>
            ) : (
              <StatCard label="Listelenen" value={String(filtered.length)} tone="bg-emerald-50 text-emerald-600" icon={CheckCircle2} />
            )}
            {moneyKey ? (
              <StatCard label="Listelenen Toplam" value={formatCurrencyTR(moneyTotal)} tone="bg-violet-50 text-violet-600" icon={Wallet} />
            ) : cfg.slug === "anketler" ? (
              <>
                <StatCard label="Ortalama Puan" value={ratingAvg ? `${ratingAvg.toFixed(2)} / 5` : "-"} tone="bg-amber-50 text-amber-600" icon={Star} />
                <StatCard
                  label="Tavsiye Oranı"
                  value={
                    filtered.length ? `%${Math.round((filtered.filter((r) => r.values.tavsiye === "Evet").length / filtered.length) * 100)}` : "-"
                  }
                  tone="bg-pink-50 text-pink-600"
                  icon={CheckCircle2}
                />
              </>
            ) : cfg.slug === "gorevler" ? (
              <StatCard label="Termini Geçen" value={String(overdueTasks)} tone="bg-red-50 text-red-600" icon={CalendarClock} />
            ) : cfg.slug === "gorusmeler" ? (
              <StatCard label="Araması Gelen Takip" value={String(followUpsDue)} tone="bg-amber-50 text-amber-600" icon={CalendarClock} />
            ) : (
              <StatCard label="Listelenen" value={String(filtered.length)} tone="bg-indigo-50 text-indigo-600" icon={ClipboardList} />
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  {tableFields.map((f) => (
                    <th key={f.key} className={`px-4 py-3 whitespace-nowrap ${f.type === "money" ? "text-right" : ""}`}>
                      {f.label.replace(/\s*\(.*\)$/, "")}
                    </th>
                  ))}
                  {cfg.status && <th className="px-4 py-3 whitespace-nowrap">Durum</th>}
                  <th className="px-4 py-3 text-right whitespace-nowrap print:hidden">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={tableFields.length + (cfg.status ? 2 : 1)} className="px-4 py-10 text-center text-slate-400">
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
                        <td
                          key={f.key}
                          className={`px-4 py-2.5 ${
                            f.type === "money" ? "text-right whitespace-nowrap" : f.type === "textarea" ? "" : "whitespace-nowrap"
                          }`}
                        >
                          {renderCell(f, r)}
                        </td>
                      ))}
                      {cfg.status && (
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {cfg.source === "catalog" ? (
                            <button
                              type="button"
                              onClick={() => void toggleStatus(r)}
                              title="Durumu değiştir"
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                                r.active ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              }`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${r.active ? "bg-emerald-500" : "bg-slate-400"}`} />
                              {r.active ? cfg.status.activeLabel : cfg.status.closedLabel}
                            </button>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                r.active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {r.active ? cfg.status.activeLabel : cfg.status.closedLabel}
                            </span>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-2.5 text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`${r.name} düzenle`}
                            onClick={() => setForm({ id: r.id, values: { ...r.values }, active: r.active })}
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

      {form && (
        <RecordFormModal
          key={form.id ?? "new"}
          cfg={cfg}
          initial={form.values}
          editingId={form.id}
          initialActive={form.active}
          customerNames={customerNames}
          ustaNames={ustaNames}
          busy={busy}
          onClose={closeForm}
          onSubmit={(v, a) => void handleSubmit(v, a)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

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
  if (!cfg) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <h1 className="text-lg font-bold text-slate-900">Modül bulunamadı</h1>
        <p className="mt-1 text-sm text-slate-500">&quot;{slug}&quot; adlı bir modül tanımlı değil.</p>
        <Link href="/" className="mt-4 inline-flex rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700">
          İş Paneline Dön
        </Link>
      </div>
    );
  }

  // URL parametreleri (durum / sekme / yeni) değişince modül yeniden başlatılır — useEffect içinde setState yok.
  const resetKey = `${slug}|${searchParams.get("durum") || ""}|${searchParams.get("sekme") || ""}|${searchParams.get("yeni") || ""}`;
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
