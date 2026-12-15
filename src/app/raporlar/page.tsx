"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BarChart3,
  Building2,
  CalendarRange,
  FileSpreadsheet,
  HardHat,
  Landmark,
  Loader2,
  Package,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
  Wallet,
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

function tl(val: number): string {
  return `${Math.round(Number.isFinite(val) ? val : 0).toLocaleString("tr-TR")} ₺`;
}

function norm(val: unknown): string {
  return String(val ?? "").toLocaleLowerCase("tr-TR");
}

function diffDays(startIso?: string | null, endIso?: string | null): number | null {
  if (!startIso || !endIso) return null;
  const s = Date.parse(startIso.slice(0, 10));
  const e = Date.parse(endIso.slice(0, 10));
  if (Number.isNaN(s) || Number.isNaN(e)) return null;
  return Math.round((e - s) / 86400000);
}

function isOutflow(fisTuru: string): boolean {
  const t = norm(fisTuru);
  return t.includes("ödeme") || t.includes("odeme") || t.includes("gider") || t.includes("hakediş") || t.includes("hakedis");
}

/* ------------------------------------------------------------------ */
/* Report types                                                        */
/* ------------------------------------------------------------------ */

type Tone = "sky" | "emerald" | "rose" | "amber" | "violet" | "slate" | "indigo" | "pink";

interface Cell {
  v: string | number;
  href?: string;
  align?: "right";
  badge?: Tone;
  bold?: boolean;
}

interface SummaryItem {
  label: string;
  value: string;
  tone: Tone;
}

interface ReportResult {
  summary: SummaryItem[];
  headers: string[];
  rows: Cell[][];
  footer?: Cell[];
  usesDate: boolean;
}

type ReportKey =
  | "kasa"
  | "nakit"
  | "satis"
  | "stok"
  | "stok-sevk"
  | "ceksenet"
  | "musteri-acik"
  | "firma-acik"
  | "usta-plan"
  | "musteri";

interface ReportMeta {
  key: ReportKey;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}

const REPORTS: ReportMeta[] = [
  { key: "kasa", title: "Günlük Kasa Raporu", subtitle: "Tahsilat, ödeme ve gider fişlerinin günlük kasa hareketleri", icon: Wallet, accent: "from-emerald-500 to-teal-600" },
  { key: "nakit", title: "Nakit Akışı", subtitle: "Kasa, banka, alacak ve borç pozisyonu", icon: TrendingUp, accent: "from-sky-500 to-blue-600" },
  { key: "satis", title: "Satış Analizleri", subtitle: "Satış adetleri, ciro, tahsilat ve kalan bakiyeler", icon: ShoppingBag, accent: "from-violet-500 to-fuchsia-600" },
  { key: "stok", title: "Günlük Stok Raporu", subtitle: "Stok miktarları, kritik seviyeler ve stok değeri", icon: Package, accent: "from-amber-500 to-orange-600" },
  { key: "stok-sevk", title: "Stok Sevk Planı", subtitle: "Sevk bekleyen işler ve malzeme durumu", icon: Truck, accent: "from-orange-500 to-red-500" },
  { key: "ceksenet", title: "Ödenmeyen Çek / Senet Vadeleri", subtitle: "Vadesi yaklaşan ve geçen çek/senetler", icon: Receipt, accent: "from-rose-500 to-pink-600" },
  { key: "musteri-acik", title: "Müşteri Açık Hesaplar", subtitle: "Bakiyesi kapanmamış müşteri hesapları", icon: Users, accent: "from-indigo-500 to-violet-600" },
  { key: "firma-acik", title: "Firma / Usta Açık Hesaplar", subtitle: "Firma ve usta cari bakiyeleri", icon: Building2, accent: "from-slate-600 to-slate-800" },
  { key: "usta-plan", title: "Usta İş Planı", subtitle: "Ustalara atanmış açık işler ve terminler", icon: HardHat, accent: "from-yellow-500 to-amber-600" },
  { key: "musteri", title: "Müşteri Raporu", subtitle: "Müşteri kartları, satış adetleri ve ciro", icon: Users, accent: "from-cyan-500 to-sky-600" },
];

const TONE_CARD: Record<Tone, string> = {
  sky: "bg-sky-50 text-sky-700 border-sky-100",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-100",
  rose: "bg-rose-50 text-rose-700 border-rose-100",
  amber: "bg-amber-50 text-amber-700 border-amber-100",
  violet: "bg-violet-50 text-violet-700 border-violet-100",
  slate: "bg-slate-50 text-slate-700 border-slate-200",
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-100",
  pink: "bg-pink-50 text-pink-700 border-pink-100",
};

const TONE_BADGE: Record<Tone, string> = {
  sky: "bg-sky-100 text-sky-800",
  emerald: "bg-emerald-100 text-emerald-800",
  rose: "bg-rose-100 text-rose-800",
  amber: "bg-amber-100 text-amber-800",
  violet: "bg-violet-100 text-violet-800",
  slate: "bg-slate-100 text-slate-700",
  indigo: "bg-indigo-100 text-indigo-800",
  pink: "bg-pink-100 text-pink-800",
};

const saleHref = (saleNo: string) => `/satislar?durum=tumu&ara=${encodeURIComponent(saleNo)}`;
const customerHref = (id: number) => `/musteriler?id=${id}`;
const companyHref = (id: number) => `/firmalar?id=${id}`;

/* ------------------------------------------------------------------ */
/* Report builder                                                      */
/* ------------------------------------------------------------------ */

function buildReport(
  key: ReportKey,
  data: GasProData,
  q: string,
  startDate: string,
  endDate: string,
  today: string
): ReportResult {
  const inRange = (dt?: string | null) => {
    if (!startDate && !endDate) return true;
    if (!dt) return false;
    const iso = dt.slice(0, 10);
    if (startDate && iso < startDate) return false;
    if (endDate && iso > endDate) return false;
    return true;
  };
  const match = (...vals: unknown[]) => !q || vals.some((v) => norm(v).includes(q));

  const customerIdByName = new Map<string, number>();
  for (const c of data.customers) customerIdByName.set(norm(c.fullName), c.id);
  const companyIdByName = new Map<string, number>();
  for (const c of data.companies) companyIdByName.set(norm(c.unvan), c.id);

  const partyCell = (musteri?: string, firma?: string): Cell => {
    if (musteri) {
      const id = customerIdByName.get(norm(musteri));
      return { v: musteri, href: id ? customerHref(id) : undefined };
    }
    if (firma) {
      const id = companyIdByName.get(norm(firma));
      return { v: firma, href: id ? companyHref(id) : `/firmalar?ara=${encodeURIComponent(firma)}` };
    }
    return { v: "-" };
  };

  switch (key) {
    /* ---------------- KASA ---------------- */
    case "kasa": {
      const kasaBakiye = data.accounts.filter((a) => a.type === "Kasa").reduce((s, a) => s + (a.debit - a.credit), 0);
      const list = (data.accountVouchers || [])
        .filter((v) => inRange(v.fisTarihi))
        .filter((v) => match(v.fisNo, v.fisTuru, v.musteriAdi, v.firmaAdi, v.aciklama, v.satisNo))
        .sort((a, b) => (b.fisTarihi || "").localeCompare(a.fisTarihi || "") || b.id - a.id);
      let giris = 0;
      let cikis = 0;
      const rows: Cell[][] = list.map((v) => {
        const out = isOutflow(v.fisTuru);
        const amt = v.toplamTutar || v.tutar || 0;
        if (out) cikis += amt;
        else giris += amt;
        return [
          { v: formatDateTR(v.fisTarihi) },
          { v: v.fisTuru, badge: out ? "rose" : "emerald" },
          { v: v.fisNo || `#${v.id}` },
          partyCell(v.musteriAdi, v.firmaAdi),
          v.satisNo ? { v: v.satisNo, href: saleHref(v.satisNo) } : { v: "-" },
          { v: v.odemeCinsi || "-" },
          { v: v.aciklama || "-" },
          { v: out ? "" : tl(amt), align: "right" },
          { v: out ? tl(amt) : "", align: "right" },
        ];
      });
      return {
        usesDate: true,
        summary: [
          { label: "Güncel Kasa Bakiyesi", value: tl(kasaBakiye), tone: "emerald" },
          { label: "Dönem Giriş", value: tl(giris), tone: "sky" },
          { label: "Dönem Çıkış", value: tl(cikis), tone: "rose" },
          { label: "Dönem Net", value: tl(giris - cikis), tone: giris - cikis >= 0 ? "emerald" : "rose" },
        ],
        headers: ["Tarih", "Fiş Türü", "Fiş No", "Müşteri / Firma", "Satış No", "Ödeme Cinsi", "Açıklama", "Giriş (₺)", "Çıkış (₺)"],
        rows,
        footer: [
          { v: "TOPLAM", bold: true },
          { v: `${list.length} fiş` },
          { v: "" },
          { v: "" },
          { v: "" },
          { v: "" },
          { v: "" },
          { v: tl(giris), align: "right", bold: true },
          { v: tl(cikis), align: "right", bold: true },
        ],
      };
    }

    /* ---------------- NAKİT ---------------- */
    case "nakit": {
      const sum = (type: string, fn: (d: number, c: number) => number) =>
        data.accounts.filter((a) => a.type === type).reduce((s, a) => s + fn(a.debit, a.credit), 0);
      const kasa = sum("Kasa", (d, c) => d - c);
      const banka = sum("Banka", (d, c) => d - c);
      const alacak = sum("Müşteri", (d, c) => Math.max(0, d - c));
      const borc = sum("Firma/Usta", (d, c) => Math.max(0, c - d));
      const satisAlacak = data.sales.reduce((s, x) => s + Math.max(0, (x.totalAmount || 0) - (x.paidAmount || 0)), 0);
      const list = data.accounts
        .filter((a) => ["Kasa", "Banka", "Müşteri", "Firma/Usta"].includes(a.type))
        .filter((a) => match(a.name, a.code, a.type))
        .sort((a, b) => a.type.localeCompare(b.type, "tr") || a.code.localeCompare(b.code));
      const toneFor: Record<string, Tone> = { Kasa: "emerald", Banka: "sky", Müşteri: "indigo", "Firma/Usta": "amber" };
      return {
        usesDate: false,
        summary: [
          { label: "Likit Nakit (Kasa + Banka)", value: tl(kasa + banka), tone: "emerald" },
          { label: "Beklenen Tahsilat", value: tl(Math.max(alacak, satisAlacak)), tone: "sky" },
          { label: "Ödenecek Borçlar", value: tl(borc), tone: "rose" },
          { label: "Net Nakit Pozisyonu", value: tl(kasa + banka + Math.max(alacak, satisAlacak) - borc), tone: "violet" },
        ],
        headers: ["Nakit Kalemi", "Hesap Kodu", "Hesap Adı", "Borç / Giriş (₺)", "Alacak / Çıkış (₺)", "Net Etki (₺)"],
        rows: list.map((a) => {
          const net = a.debit - a.credit;
          const compId = a.type === "Firma/Usta" ? companyIdByName.get(norm(a.name)) : undefined;
          const custId = a.type === "Müşteri" ? customerIdByName.get(norm(a.name)) : undefined;
          return [
            { v: a.type, badge: toneFor[a.type] || "slate" },
            { v: a.code },
            { v: a.name, href: compId ? companyHref(compId) : custId ? customerHref(custId) : a.type === "Kasa" || a.type === "Banka" ? "/kasa" : undefined },
            { v: tl(a.debit), align: "right" },
            { v: tl(a.credit), align: "right" },
            { v: tl(net), align: "right", bold: true },
          ];
        }),
      };
    }

    /* ---------------- SATIŞ ---------------- */
    case "satis": {
      const list = data.sales
        .filter((s) => !s.iptal)
        .filter((s) => inRange(s.saleDate))
        .filter((s) => match(s.saleNo, s.customerName, s.phone, s.saleCode, s.stageName, s.salesperson, s.ustasi, s.neighborhood))
        .sort((a, b) => (b.saleDate || "").localeCompare(a.saleDate || ""));
      const ciro = list.reduce((s, x) => s + (x.totalAmount || 0), 0);
      const tahsil = list.reduce((s, x) => s + (x.paidAmount || 0), 0);
      const acik = list.filter((s) => !s.closed).length;
      return {
        usesDate: true,
        summary: [
          { label: "Satış Adedi", value: `${list.length} (${acik} aktif)`, tone: "violet" },
          { label: "Toplam Ciro", value: tl(ciro), tone: "sky" },
          { label: "Tahsil Edilen", value: tl(tahsil), tone: "emerald" },
          { label: "Kalan Alacak", value: tl(ciro - tahsil), tone: "rose" },
        ],
        headers: ["Satış No", "Tarih", "Müşteri", "Satış Kodu", "İş Adımı", "Satıcı", "Usta", "Durum", "Tutar (₺)", "Ödenen (₺)", "Kalan (₺)"],
        rows: list.map((s) => {
          const kalan = (s.totalAmount || 0) - (s.paidAmount || 0);
          const ustaId = s.ustasi ? companyIdByName.get(norm(s.ustasi)) : undefined;
          return [
            { v: s.saleNo, href: saleHref(s.saleNo), bold: true },
            { v: formatDateTR(s.saleDate) },
            { v: s.customerName, href: s.customerId ? customerHref(s.customerId) : undefined },
            { v: s.saleCode || "-" },
            { v: s.stageName || "-" },
            { v: s.salesperson || "-" },
            { v: s.ustasi || "-", href: ustaId ? companyHref(ustaId) : undefined },
            { v: s.closed ? "Kapandı" : s.beklemede ? "Beklemede" : "Aktif", badge: s.closed ? "slate" : s.beklemede ? "amber" : "emerald" },
            { v: tl(s.totalAmount), align: "right" },
            { v: tl(s.paidAmount), align: "right" },
            { v: tl(kalan), align: "right", bold: kalan > 0 },
          ];
        }),
        footer: [
          { v: "TOPLAM", bold: true },
          { v: `${list.length} satış` },
          { v: "" },
          { v: "" },
          { v: "" },
          { v: "" },
          { v: "" },
          { v: "" },
          { v: tl(ciro), align: "right", bold: true },
          { v: tl(tahsil), align: "right", bold: true },
          { v: tl(ciro - tahsil), align: "right", bold: true },
        ],
      };
    }

    /* ---------------- STOK ---------------- */
    case "stok": {
      const list = data.stocks
        .filter((s) => s.aktif !== false)
        .filter((s) => match(s.code, s.name, s.group1, s.manufacturer, s.barkod))
        .sort((a, b) => a.code.localeCompare(b.code));
      const value = list.reduce((s, x) => s + (x.unitPrice || 0) * Math.max(0, x.quantity || 0), 0);
      const critical = list.filter((s) => (s.quantity || 0) <= (s.criticalQty || 0)).length;
      return {
        usesDate: false,
        summary: [
          { label: "Stok Çeşidi", value: String(list.length), tone: "amber" },
          { label: "Toplam Miktar", value: list.reduce((s, x) => s + (x.quantity || 0), 0).toLocaleString("tr-TR"), tone: "sky" },
          { label: "Kritik Seviye Altı", value: String(critical), tone: "rose" },
          { label: "Stok Değeri", value: tl(value), tone: "emerald" },
        ],
        headers: ["Stok Kodu", "Stok Adı", "Grup", "Üretici", "Birim", "Miktar", "Kritik", "Durum", "Birim Fiyat (₺)", "Değer (₺)"],
        rows: list.map((s) => {
          const crit = (s.quantity || 0) <= (s.criticalQty || 0);
          return [
            { v: s.code, href: `/stoklar?ara=${encodeURIComponent(s.code)}`, bold: true },
            { v: s.name },
            { v: s.group1 || "-" },
            { v: s.manufacturer || "-" },
            { v: s.unit || "-" },
            { v: s.quantity || 0, align: "right", bold: true },
            { v: s.criticalQty || 0, align: "right" },
            { v: crit ? "Kritik" : "Yeterli", badge: crit ? "rose" : "emerald" },
            { v: tl(s.unitPrice), align: "right" },
            { v: tl((s.unitPrice || 0) * Math.max(0, s.quantity || 0)), align: "right" },
          ];
        }),
      };
    }

    /* ---------------- STOK SEVK ---------------- */
    case "stok-sevk": {
      const list = data.sales
        .filter((s) => !s.closed && !s.iptal)
        .filter((s) => inRange(s.saleDate))
        .filter((s) => match(s.saleNo, s.customerName, s.ustasi, s.neighborhood, s.stageName))
        .sort((a, b) => (a.saleDate || "").localeCompare(b.saleDate || ""));
      const shipped = list.filter((s) => Boolean(s.fiiliSevkTarihi)).length;
      const noMat = list.filter((s) => !s.materials || s.materials.length === 0).length;
      return {
        usesDate: true,
        summary: [
          { label: "Sevk Bekleyen İş", value: String(list.length - shipped), tone: "amber" },
          { label: "Sevk Edilmiş (Açık)", value: String(shipped), tone: "emerald" },
          { label: "Malzeme Girilmemiş", value: String(noMat), tone: "rose" },
          { label: "Toplam Tutar", value: tl(list.reduce((s, x) => s + (x.totalAmount || 0), 0)), tone: "sky" },
        ],
        headers: ["Satış No", "Tarih", "Müşteri", "Mahalle / Adres", "Usta", "İş Adımı", "Malzeme", "Fiili Sevk", "Tutar (₺)"],
        rows: list.map((s) => {
          const mats = s.materials || [];
          const ustaId = s.ustasi ? companyIdByName.get(norm(s.ustasi)) : undefined;
          return [
            { v: s.saleNo, href: saleHref(s.saleNo), bold: true },
            { v: formatDateTR(s.saleDate) },
            { v: s.customerName, href: s.customerId ? customerHref(s.customerId) : undefined },
            { v: s.satisAdresi || s.neighborhood || "-" },
            { v: s.ustasi || "-", href: ustaId ? companyHref(ustaId) : undefined },
            { v: s.stageName || "-" },
            mats.length ? { v: `${mats.length} kalem: ${mats.map((m) => m.adi).filter(Boolean).slice(0, 3).join(", ")}` } : { v: "Girilmemiş", badge: "rose" },
            s.fiiliSevkTarihi ? { v: formatDateTR(s.fiiliSevkTarihi), badge: "emerald" } : { v: "Bekliyor", badge: "amber" },
            { v: tl(s.totalAmount), align: "right" },
          ];
        }),
      };
    }

    /* ---------------- ÇEK / SENET ---------------- */
    case "ceksenet": {
      interface NoteRow {
        belgeNo: string;
        musteri?: string;
        firma?: string;
        saleNo?: string;
        cins: string;
        islem: string;
        vade: string;
        tutar: number;
      }
      const items: NoteRow[] = [];
      for (const v of data.accountVouchers || []) {
        const isNote = /çek|cek|senet/i.test(v.odemeCinsi || "") || /çek|cek|senet/i.test(v.fisTuru || "");
        if (!isNote) continue;
        items.push({
          belgeNo: v.belgeNo || v.makbuzNo || v.fisNo || `#${v.id}`,
          musteri: v.musteriAdi,
          firma: v.firmaAdi,
          saleNo: v.satisNo,
          cins: v.odemeCinsi || v.fisTuru,
          islem: v.fisTarihi,
          vade: v.vade || v.fisTarihi,
          tutar: v.toplamTutar || v.tutar || 0,
        });
      }
      for (const s of data.sales) {
        if ((s.totalAmount || 0) - (s.paidAmount || 0) <= 0) continue;
        for (const p of s.payments || []) {
          if (!/çek|cek|senet/i.test(p.cins || "")) continue;
          items.push({
            belgeNo: p.belgeNo || s.saleNo,
            musteri: s.customerName,
            saleNo: s.saleNo,
            cins: p.cins,
            islem: s.saleDate,
            vade: p.vade || s.saleDate,
            tutar: p.tutar || 0,
          });
        }
      }
      const list = items
        .filter((i) => inRange(i.vade))
        .filter((i) => match(i.belgeNo, i.musteri, i.firma, i.cins, i.saleNo))
        .sort((a, b) => (a.vade || "").localeCompare(b.vade || ""));
      const total = list.reduce((s, i) => s + i.tutar, 0);
      const overdue = list.filter((i) => (diffDays(today, i.vade) ?? 0) < 0);
      const weighted = list.reduce((s, i) => s + (diffDays(today, i.vade) ?? 0) * Math.max(1, i.tutar), 0);
      const avg = total > 0 ? Math.round(weighted / total) : 0;
      return {
        usesDate: true,
        summary: [
          { label: "Ödenmeyen Belge", value: String(list.length), tone: "rose" },
          { label: "Toplam Tutar", value: tl(total), tone: "sky" },
          { label: "Ağırlıklı Ort. Vade", value: `${avg} gün`, tone: "violet" },
          { label: "Vadesi Geçen", value: `${overdue.length} (${tl(overdue.reduce((s, i) => s + i.tutar, 0))})`, tone: "amber" },
        ],
        headers: ["Belge No", "Müşteri / Firma", "Satış No", "Cins", "İşlem Tarihi", "Vade", "Kalan / Gecikme", "Tutar (₺)"],
        rows: list.map((i) => {
          const d = diffDays(today, i.vade);
          return [
            { v: i.belgeNo, bold: true },
            partyCell(i.musteri, i.firma),
            i.saleNo ? { v: i.saleNo, href: saleHref(i.saleNo) } : { v: "-" },
            { v: i.cins },
            { v: formatDateTR(i.islem) },
            { v: formatDateTR(i.vade) },
            d === null
              ? { v: "-" }
              : d < 0
              ? { v: `${Math.abs(d)} gün gecikmiş`, badge: "rose" }
              : d <= 7
              ? { v: `${d} gün`, badge: "amber" }
              : { v: `${d} gün`, badge: "emerald" },
            { v: tl(i.tutar), align: "right", bold: true },
          ];
        }),
      };
    }

    /* ---------------- MÜŞTERİ AÇIK ---------------- */
    case "musteri-acik": {
      const map = new Map<string, { id: number; name: string; phone: string; count: number; total: number; paid: number; last: string }>();
      for (const s of data.sales) {
        if (s.iptal) continue;
        if (!inRange(s.saleDate)) continue;
        const k = s.customerId ? `id:${s.customerId}` : `n:${norm(s.customerName)}`;
        const cur = map.get(k) || { id: s.customerId, name: s.customerName, phone: s.phone, count: 0, total: 0, paid: 0, last: "" };
        cur.count += 1;
        cur.total += s.totalAmount || 0;
        cur.paid += s.paidAmount || 0;
        if ((s.saleDate || "") > cur.last) cur.last = s.saleDate || "";
        map.set(k, cur);
      }
      const accByName = new Map<string, number>();
      for (const a of data.accounts) if (a.type === "Müşteri") accByName.set(norm(a.name), a.debit - a.credit);
      const list = Array.from(map.values())
        .map((c) => ({ ...c, kalan: c.total - c.paid, cari: accByName.get(norm(c.name)) }))
        .filter((c) => c.kalan > 0.5)
        .filter((c) => match(c.name, c.phone))
        .sort((a, b) => b.kalan - a.kalan);
      const total = list.reduce((s, c) => s + c.kalan, 0);
      return {
        usesDate: true,
        summary: [
          { label: "Açık Hesaplı Müşteri", value: String(list.length), tone: "indigo" },
          { label: "Toplam Satış", value: tl(list.reduce((s, c) => s + c.total, 0)), tone: "sky" },
          { label: "Tahsil Edilen", value: tl(list.reduce((s, c) => s + c.paid, 0)), tone: "emerald" },
          { label: "Toplam Açık Bakiye", value: tl(total), tone: "rose" },
        ],
        headers: ["Müşteri", "Telefon", "Satış Adedi", "Son Satış", "Toplam (₺)", "Ödenen (₺)", "Cari Bakiye (₺)", "Açık Bakiye (₺)", "Satışlar"],
        rows: list.map((c) => [
          { v: c.name, href: c.id ? customerHref(c.id) : undefined, bold: true },
          { v: c.phone || "-" },
          { v: c.count, align: "right" },
          { v: formatDateTR(c.last) },
          { v: tl(c.total), align: "right" },
          { v: tl(c.paid), align: "right" },
          { v: c.cari === undefined ? "-" : tl(c.cari), align: "right" },
          { v: tl(c.kalan), align: "right", bold: true, badge: c.kalan > 50000 ? "rose" : undefined },
          { v: "Satışları Gör", href: `/satislar?durum=tumu&ara=${encodeURIComponent(c.name)}` },
        ]),
      };
    }

    /* ---------------- FİRMA AÇIK ---------------- */
    case "firma-acik": {
      const list = data.accounts
        .filter((a) => a.type === "Firma/Usta" && a.aktif !== false)
        .filter((a) => match(a.name, a.code))
        .map((a) => ({ a, bal: a.credit - a.debit }))
        .filter((x) => Math.abs(x.bal) > 0.5)
        .sort((x, y) => y.bal - x.bal);
      const listedNames = new Set(list.map((x) => norm(x.a.name)));
      const borc = list.filter((x) => x.bal > 0).reduce((s, x) => s + x.bal, 0);
      const alacak = list.filter((x) => x.bal < 0).reduce((s, x) => s - x.bal, 0);
      const extraCompanies = data.companies.filter((c) => c.aktif !== false && !listedNames.has(norm(c.unvan)) && match(c.unvan, c.kod)).length;
      return {
        usesDate: false,
        summary: [
          { label: "Açık Hesaplı Firma / Usta", value: String(list.length), tone: "slate" },
          { label: "Firmalara Borcumuz", value: tl(borc), tone: "rose" },
          { label: "Firmalardan Alacak", value: tl(alacak), tone: "emerald" },
          { label: "Bakiyesi Kapalı Firma", value: String(extraCompanies), tone: "sky" },
        ],
        headers: ["Hesap Kodu", "Firma / Usta", "Telefon", "Borç (₺)", "Alacak (₺)", "Bakiye (₺)", "Durum"],
        rows: list.map(({ a, bal }) => {
          const comp = data.companies.find((c) => norm(c.unvan) === norm(a.name) || (c.kod && c.kod === a.code));
          return [
            { v: a.code },
            { v: a.name, href: comp ? companyHref(comp.id) : `/firmalar?ara=${encodeURIComponent(a.name)}`, bold: true },
            { v: comp?.cepTel || comp?.telefon || "-" },
            { v: tl(a.debit), align: "right" },
            { v: tl(a.credit), align: "right" },
            { v: tl(Math.abs(bal)), align: "right", bold: true },
            { v: bal > 0 ? "Borçluyuz" : "Alacaklıyız", badge: bal > 0 ? "rose" : "emerald" },
          ];
        }),
      };
    }

    /* ---------------- USTA İŞ PLANI ---------------- */
    case "usta-plan": {
      const list = data.sales
        .filter((s) => !s.closed && !s.iptal)
        .filter((s) => inRange(s.imalatBaslangic || s.saleDate))
        .filter((s) => match(s.ustasi, s.customerName, s.saleNo, s.stageName, s.neighborhood))
        .sort(
          (a, b) =>
            (a.ustasi || "~").localeCompare(b.ustasi || "~", "tr") ||
            (a.imalatBaslangic || a.saleDate || "").localeCompare(b.imalatBaslangic || b.saleDate || "")
        );
      const ustalar = new Set(list.map((s) => s.ustasi || ""));
      const unassigned = list.filter((s) => !s.ustasi).length;
      const late = list.filter((s) => s.imalatBitis && s.imalatBitis < today).length;
      return {
        usesDate: true,
        summary: [
          { label: "Açık İş", value: String(list.length), tone: "amber" },
          { label: "Usta Sayısı", value: String(Array.from(ustalar).filter(Boolean).length), tone: "sky" },
          { label: "Usta Atanmamış", value: String(unassigned), tone: "rose" },
          { label: "Bitişi Gecikmiş", value: String(late), tone: "violet" },
        ],
        headers: ["Usta", "Satış No", "Müşteri", "Adres", "İş Adımı", "İmalat Başlangıç", "İmalat Bitiş", "Bekleyen Adım", "Durum"],
        rows: list.map((s) => {
          const ustaId = s.ustasi ? companyIdByName.get(norm(s.ustasi)) : undefined;
          const pending = (s.steps || []).filter((st) => !st.tamamlandi).length;
          const isLate = Boolean(s.imalatBitis && s.imalatBitis < today);
          return [
            s.ustasi ? { v: s.ustasi, href: ustaId ? companyHref(ustaId) : undefined, bold: true } : { v: "Atanmamış", badge: "rose" },
            { v: s.saleNo, href: saleHref(s.saleNo) },
            { v: s.customerName, href: s.customerId ? customerHref(s.customerId) : undefined },
            { v: s.satisAdresi || s.neighborhood || "-" },
            { v: s.stageName || "-" },
            { v: formatDateTR(s.imalatBaslangic) },
            { v: formatDateTR(s.imalatBitis) },
            { v: pending, align: "right" },
            isLate ? { v: "Gecikmiş", badge: "rose" } : s.beklemede ? { v: "Beklemede", badge: "amber" } : { v: "Planlı", badge: "emerald" },
          ];
        }),
      };
    }

    /* ---------------- MÜŞTERİ ---------------- */
    case "musteri":
    default: {
      const salesBy = new Map<number, { count: number; total: number; paid: number }>();
      for (const s of data.sales) {
        if (s.iptal) continue;
        const cur = salesBy.get(s.customerId) || { count: 0, total: 0, paid: 0 };
        cur.count += 1;
        cur.total += s.totalAmount || 0;
        cur.paid += s.paidAmount || 0;
        salesBy.set(s.customerId, cur);
      }
      const list = data.customers
        .filter((c) => inRange(c.createdAt))
        .filter((c) => match(c.fullName, c.code, c.mobile, c.phone, c.neighborhood, c.source, c.aboneNo))
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      const withSales = list.filter((c) => (salesBy.get(c.id)?.count || 0) > 0).length;
      const ciro = list.reduce((s, c) => s + (salesBy.get(c.id)?.total || 0), 0);
      const kalan = list.reduce((s, c) => {
        const x = salesBy.get(c.id);
        return s + (x ? x.total - x.paid : 0);
      }, 0);
      return {
        usesDate: true,
        summary: [
          { label: "Müşteri Sayısı", value: String(list.length), tone: "sky" },
          { label: "Satış Yapılan", value: String(withSales), tone: "emerald" },
          { label: "Toplam Ciro", value: tl(ciro), tone: "violet" },
          { label: "Açık Bakiye", value: tl(kalan), tone: "rose" },
        ],
        headers: ["Kod", "Müşteri", "Tip", "Telefon", "Mahalle", "Kaynak", "Kayıt Tarihi", "Satış", "Ciro (₺)", "Kalan (₺)"],
        rows: list.map((c) => {
          const x = salesBy.get(c.id);
          const rem = x ? x.total - x.paid : 0;
          return [
            { v: c.code || `#${c.id}` },
            { v: c.fullName, href: customerHref(c.id), bold: true },
            { v: c.musteriTipi || "Bireysel" },
            { v: c.mobile || c.phone || "-" },
            { v: c.neighborhood || "-" },
            { v: c.source || "-" },
            { v: formatDateTR(c.createdAt) },
            x?.count ? { v: x.count, href: `/satislar?durum=tumu&ara=${encodeURIComponent(c.fullName)}`, align: "right" } : { v: 0, align: "right" },
            { v: tl(x?.total || 0), align: "right" },
            { v: tl(rem), align: "right", bold: rem > 0, badge: rem > 0 ? "rose" : undefined },
          ];
        }),
      };
    }
  }
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

function CellView({ cell }: { cell: Cell }) {
  const content = cell.badge ? (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${TONE_BADGE[cell.badge]}`}>{cell.v}</span>
  ) : (
    <span className={cell.bold ? "font-semibold text-slate-900" : ""}>{cell.v}</span>
  );
  if (cell.href) {
    return (
      <Link href={cell.href} className="text-sky-700 hover:text-sky-900 hover:underline print:text-slate-900 print:no-underline">
        {cell.badge ? content : <span className={cell.bold ? "font-semibold" : ""}>{cell.v}</span>}
      </Link>
    );
  }
  return content;
}

function ReportsIndex() {
  const { registerHandlers } = useGasPro();
  useEffect(() => {
    registerHandlers({});
  }, [registerHandlers]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-linear-to-r from-indigo-600 via-sky-600 to-cyan-500 p-6 text-white shadow-md">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
            <BarChart3 className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-xl font-bold">Raporlar</h1>
            <p className="text-xs text-white/85">Kasa, satış, stok ve cari raporları — filtrele, yazdır, Excel&apos;e aktar</p>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((r) => (
          <Link
            key={r.key}
            href={`/raporlar?tur=${r.key}`}
            className="group flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-linear-to-br ${r.accent} text-white`}>
              <r.icon className="h-5 w-5" />
            </span>
            <div>
              <div className="font-semibold text-slate-900 group-hover:text-sky-700">{r.title}</div>
              <div className="text-xs text-slate-500">{r.subtitle}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function ReportView({ meta }: { meta: ReportMeta }) {
  const { data, loading, registerHandlers, showToast } = useGasPro();
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const q = norm(search.trim());
  const report = useMemo<ReportResult | null>(
    () => (data ? buildReport(meta.key, data, q, startDate, endDate, today) : null),
    [data, meta.key, q, startDate, endDate, today]
  );

  const setPreset = (preset: "bugun" | "hafta" | "ay" | "yil" | "tum") => {
    if (preset === "tum") {
      setStartDate("");
      setEndDate("");
      return;
    }
    const d = new Date(`${today}T00:00:00`);
    let start = today;
    if (preset === "hafta") {
      const s = new Date(d);
      s.setDate(d.getDate() - 6);
      start = s.toISOString().slice(0, 10);
    } else if (preset === "ay") {
      start = `${today.slice(0, 7)}-01`;
    } else if (preset === "yil") {
      start = `${today.slice(0, 4)}-01-01`;
    }
    setStartDate(start);
    setEndDate(today);
  };

  const handleExport = useCallback(() => {
    if (!report) return;
    exportRowsToCsv(
      `${meta.key}-raporu-${today}`,
      report.headers,
      report.rows.map((r) => r.map((c) => c.v))
    );
    showToast(`${report.rows.length} satır Excel/CSV olarak indirildi.`);
  }, [report, meta.key, today, showToast]);

  useEffect(() => {
    registerHandlers({ onExportCsv: handleExport });
    return () => registerHandlers({});
  }, [registerHandlers, handleExport]);

  const Icon = meta.icon;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className={`rounded-2xl bg-linear-to-r ${meta.accent} p-5 text-white shadow-md print:bg-none print:p-0 print:text-slate-900 print:shadow-none`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 print:hidden">
              <Icon className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-xl font-bold">{meta.title}</h1>
              <p className="text-xs text-white/85 print:text-slate-600">
                {meta.subtitle}
                {(startDate || endDate) && ` • ${formatDateTR(startDate) || "…"} – ${formatDateTR(endDate) || "…"}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleExport}
              disabled={!report}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-emerald-700 shadow-xs hover:bg-emerald-50 disabled:opacity-60"
            >
              <FileSpreadsheet className="h-4 w-4" /> Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-sm font-semibold text-white hover:bg-white/25"
            >
              <Printer className="h-4 w-4" /> Yazdır
            </button>
          </div>
        </div>
      </div>

      {/* Report switcher */}
      <div className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1 shadow-xs print:hidden">
        {REPORTS.map((r) => (
          <Link
            key={r.key}
            href={`/raporlar?tur=${r.key}`}
            className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
              r.key === meta.key ? `bg-linear-to-r ${r.accent} text-white shadow-xs` : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {r.title}
          </Link>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs print:hidden">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Raporda ara..."
            aria-label="Raporda ara"
            className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none"
          />
        </div>
        {report?.usesDate !== false && (
          <>
            <CalendarRange className="h-4 w-4 text-slate-400" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Başlangıç tarihi"
              className="h-9 rounded-lg border border-slate-200 px-2 text-sm focus:border-sky-500 focus:outline-none"
            />
            <span className="text-xs text-slate-400">—</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Bitiş tarihi"
              className="h-9 rounded-lg border border-slate-200 px-2 text-sm focus:border-sky-500 focus:outline-none"
            />
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  ["bugun", "Bugün"],
                  ["hafta", "7 Gün"],
                  ["ay", "Bu Ay"],
                  ["yil", "Bu Yıl"],
                  ["tum", "Tümü"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPreset(k)}
                  className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-white hover:text-slate-900"
                >
                  {label}
                </button>
              ))}
            </div>
          </>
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
      </div>

      {loading && !data ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Rapor verileri yükleniyor...
        </div>
      ) : !report ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">Veri bulunamadı.</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {report.summary.map((s) => (
              <div key={s.label} className={`rounded-2xl border p-4 shadow-xs ${TONE_CARD[s.tone]}`}>
                <div className="text-xs font-medium opacity-80">{s.label}</div>
                <div className="mt-1 truncate text-lg font-bold">{s.value}</div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  {report.headers.map((h) => (
                    <th key={h} className={`px-4 py-3 whitespace-nowrap ${/\(₺\)/.test(h) ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.length === 0 ? (
                  <tr>
                    <td colSpan={report.headers.length} className="px-4 py-10 text-center text-slate-400">
                      Seçilen kriterlere uygun kayıt bulunamadı.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row, i) => (
                    <tr key={i} className="hover:bg-sky-50/40">
                      {row.map((c, j) => (
                        <td key={j} className={`px-4 py-2.5 ${c.align === "right" ? "text-right tabular-nums whitespace-nowrap" : "whitespace-nowrap"}`}>
                          <CellView cell={c} />
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
              {report.footer && report.rows.length > 0 && (
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 text-sm">
                  <tr>
                    {report.footer.map((c, j) => (
                      <td key={j} className={`px-4 py-3 ${c.align === "right" ? "text-right tabular-nums whitespace-nowrap" : "whitespace-nowrap"}`}>
                        <CellView cell={c} />
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>{report.rows.length} satır</span>
            <span className="inline-flex items-center gap-3 print:hidden">
              <Link href="/satislar" className="hover:text-sky-700 hover:underline">
                Satışlar
              </Link>
              <Link href="/musteriler" className="hover:text-sky-700 hover:underline">
                Müşteriler
              </Link>
              <Link href="/firmalar" className="hover:text-sky-700 hover:underline">
                Firmalar
              </Link>
              <Link href="/kasa" className="inline-flex items-center gap-1 hover:text-sky-700 hover:underline">
                <Landmark className="h-3 w-3" /> Kasa
              </Link>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function RaporlarInner() {
  const searchParams = useSearchParams();
  const tur = searchParams.get("tur") || "";
  const meta = REPORTS.find((r) => r.key === tur);
  if (!meta) return <ReportsIndex />;
  // tur değişince filtreler sıfırlanır (key ile yeniden başlatma; useEffect içinde setState yok)
  return <ReportView key={meta.key} meta={meta} />;
}

export default function RaporlarPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Raporlar yükleniyor...
        </div>
      }
    >
      <RaporlarInner />
    </Suspense>
  );
}
