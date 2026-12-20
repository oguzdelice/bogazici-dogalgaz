"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2, Search } from "lucide-react";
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

function dateSortKey(val?: string | null): string {
  if (!val) return "";
  const trimmed = String(val).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const tr = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(trimmed);
  if (tr) return `${tr[3]}-${tr[2].padStart(2, "0")}-${tr[1].padStart(2, "0")}`;
  return trimmed;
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

function isNonCashVoucherType(fisTuru: string): boolean {
  const t = norm(fisTuru).trim();
  return (
    t.includes("borçlandırma") ||
    t.includes("borclandirma") ||
    t.includes("alacaklandırma") ||
    t.includes("alacaklandirma") ||
    t.includes("çek giriş") ||
    t.includes("cek giris") ||
    t.includes("senet giriş") ||
    t.includes("senet giris") ||
    t.includes("ciro fiş") ||
    t.includes("ciro fis") ||
    t.includes("mal alım") ||
    t.includes("mal alim") ||
    ((t.includes("hakediş") || t.includes("hakedis")) && !t.includes("ödeme") && !t.includes("odeme"))
  );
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
  | "musteri"
  | "kdv"
  | "kar-zarar";

interface ReportMeta {
  key: ReportKey;
  title: string;
  subtitle: string;
}

const REPORTS: ReportMeta[] = [
  { key: "kasa", title: "Günlük Kasa Raporu", subtitle: "Tahsilat, ödeme ve gider fişlerinin günlük kasa hareketleri" },
  { key: "nakit", title: "Nakit Akışı", subtitle: "Kasa, banka, alacak ve borç pozisyonu" },
  { key: "satis", title: "Satış Raporu", subtitle: "Satış adetleri, ciro, tahsilat ve kalan bakiyeler" },
  { key: "stok", title: "Günlük Stok Raporu", subtitle: "Stok miktarları, kritik seviyeler ve stok değeri" },
  { key: "stok-sevk", title: "Stok Sevk Planı", subtitle: "Sevk bekleyen işler ve malzeme durumu" },
  { key: "ceksenet", title: "Ödenmeyen Çek / Senet Vadeleri", subtitle: "Vadesi yaklaşan ve geçen çek/senetler" },
  { key: "musteri-acik", title: "Müşteri Açık Hesaplar", subtitle: "Bakiyesi kapanmamış müşteri hesapları" },
  { key: "firma-acik", title: "Firma / Usta Açık Hesaplar", subtitle: "Firma ve usta cari bakiyeleri" },
  { key: "usta-plan", title: "Usta İş Planı", subtitle: "Ustalara atanmış açık işler ve terminler" },
  { key: "musteri", title: "Müşteri Raporu", subtitle: "Müşteri kartları, satış adetleri ve ciro" },
  { key: "kdv", title: "KDV Raporu", subtitle: "Hesaplanan KDV (Satışlar), İndirilecek KDV (Mal Alımları) ve Net KDV" },
  { key: "kar-zarar", title: "Gelir-Gider / Kâr-Zarar", subtitle: "Satış gelirleri, malzeme maliyeti, usta hakedişleri ve net kâr/zarar" },
];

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
      const kasaBakiye = data.accounts
        .filter((a) => a.type === "Kasa" || a.type === "Banka")
        .reduce((s, a) => s + (a.debit - a.credit), 0);
      const cashVouchers = (data.accountVouchers || []).filter((v) => !isNonCashVoucherType(v.fisTuru));
      const bakiyeDevri = startDate
        ? cashVouchers
            .filter((v) => v.fisTarihi && v.fisTarihi.slice(0, 10) < startDate)
            .reduce((s, v) => {
              const amt = v.toplamTutar || v.tutar || 0;
              return s + (isOutflow(v.fisTuru) ? -amt : amt);
            }, 0)
        : 0;
      const list = cashVouchers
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
          { v: v.aciklama?.replace(/\s*\[(?:CİRO:[^\]]*|TAHSİL EDİLDİ)\]/gi, "").trim() || "-" },
          { v: out ? "" : tl(amt), align: "right" },
          { v: out ? tl(amt) : "", align: "right" },
        ];
      });
      if (startDate) {
        rows.unshift([
          { v: formatDateTR(startDate) },
          { v: "Bakiye Devri", badge: "amber" },
          { v: "-" },
          { v: "Önceki Dönem Devri", bold: true },
          { v: "-" },
          { v: "-" },
          { v: `${formatDateTR(startDate)} öncesi kasa/banka devri` },
          { v: bakiyeDevri >= 0 ? tl(bakiyeDevri) : "", align: "right", bold: true },
          { v: bakiyeDevri < 0 ? tl(Math.abs(bakiyeDevri)) : "", align: "right", bold: true },
        ]);
      }
      const donemNet = giris - cikis;
      const summary: SummaryItem[] = [
        { label: "Güncel Kasa / Banka", value: tl(kasaBakiye), tone: "emerald" },
        ...(startDate
          ? [{ label: "Bakiye Devri", value: tl(bakiyeDevri), tone: (bakiyeDevri >= 0 ? "amber" : "rose") as Tone }]
          : []),
        { label: "Dönem Giriş", value: tl(giris), tone: "sky" },
        { label: "Dönem Çıkış", value: tl(cikis), tone: "rose" },
        {
          label: startDate ? "Devir Dahil Bakiye" : "Dönem Net",
          value: tl(startDate ? bakiyeDevri + donemNet : donemNet),
          tone: (startDate ? bakiyeDevri + donemNet : donemNet) >= 0 ? "emerald" : "rose",
        },
      ];
      return {
        usesDate: true,
        summary,
        headers: ["Tarih", "Fiş Türü", "Fiş No", "Müşteri / Firma", "Satış No", "Ödeme Cinsi", "Açıklama", "Giriş (₺)", "Çıkış (₺)"],
        rows,
        footer: [
          { v: "TOPLAM", bold: true },
          { v: `${list.length} fiş` },
          { v: "" },
          { v: "" },
          { v: "" },
          { v: "" },
          { v: startDate ? `Net: ${tl(donemNet)} | Devir Dahil: ${tl(bakiyeDevri + donemNet)}` : `Net: ${tl(donemNet)}` },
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
          { label: "Hazır Değerler (Kasa + Banka)", value: tl(kasa + banka), tone: "emerald" },
          { label: "Alacaklar Toplamı", value: tl(Math.max(alacak, satisAlacak)), tone: "sky" },
          { label: "Borçlar Toplamı", value: tl(borc), tone: "rose" },
          { label: "Net İşletme Bakiyesi", value: tl(kasa + banka + Math.max(alacak, satisAlacak) - borc), tone: "violet" },
        ],
        headers: ["Hesap Türü", "Hesap Kodu", "Hesap Adı", "Borç (₺)", "Alacak (₺)", "Bakiye (₺)"],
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
        .filter((s) => match(s.saleNo, s.faturaNo, s.customerName, s.phone, s.saleCode, s.stageName, s.salesperson, s.ustasi, s.neighborhood))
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
        headers: ["Satış No", "Fatura No", "Tarih", "Müşteri", "Satış Kodu", "İş Adımı", "Satıcı", "Usta", "Durum", "Tutar (₺)", "Ödenen (₺)", "Kalan (₺)"],
        rows: list.map((s) => {
          const kalan = (s.totalAmount || 0) - (s.paidAmount || 0);
          const ustaId = s.ustasi ? companyIdByName.get(norm(s.ustasi)) : undefined;
          return [
            { v: s.saleNo, href: saleHref(s.saleNo), bold: true },
            { v: s.faturaNo || "-" },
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
          { v: "" },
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
        .sort((a, b) => {
          const cmp = dateSortKey(b.saleDate).localeCompare(dateSortKey(a.saleDate));
          return cmp !== 0 ? cmp : b.id - a.id;
        });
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
      const seenNoteKeys = new Set<string>();
      for (const v of data.accountVouchers || []) {
        const isNote = /çek|cek|senet/i.test(v.odemeCinsi || "") || /çek|cek|senet/i.test(v.fisTuru || "");
        if (!isNote) continue;
        const ft = norm(v.fisTuru);
        const acik = norm(v.aciklama);
        if (
          ft.includes("tahsilat") ||
          ft.includes("ciro") ||
          acik.includes("[tahsil edildi]") ||
          acik.includes("tahsil edildi") ||
          acik.includes("[ciro:")
        ) {
          continue;
        }
        const amt = v.toplamTutar || v.tutar || 0;
        const vadeDate = v.vade || v.fisTarihi;
        if (v.satisNo) {
          if (v.belgeNo) seenNoteKeys.add(`${norm(v.satisNo)}|${norm(v.belgeNo)}`);
          seenNoteKeys.add(`${norm(v.satisNo)}|${dateSortKey(vadeDate)}|${Math.round(amt)}`);
        }
        items.push({
          belgeNo: v.belgeNo || v.makbuzNo || v.fisNo || `#${v.id}`,
          musteri: v.musteriAdi,
          firma: v.firmaAdi,
          saleNo: v.satisNo,
          cins: v.odemeCinsi || v.fisTuru,
          islem: v.fisTarihi,
          vade: vadeDate,
          tutar: amt,
        });
      }
      for (const s of data.sales) {
        if (s.iptal || (s.totalAmount || 0) - (s.paidAmount || 0) <= 0) continue;
        for (const p of s.payments || []) {
          if (p.odendi) continue;
          if (!/çek|cek|senet/i.test(p.cins || "")) continue;
          const vadeDate = p.vade || s.saleDate;
          if (p.belgeNo && seenNoteKeys.has(`${norm(s.saleNo)}|${norm(p.belgeNo)}`)) continue;
          if (seenNoteKeys.has(`${norm(s.saleNo)}|${dateSortKey(vadeDate)}|${Math.round(p.tutar || 0)}`)) continue;
          items.push({
            belgeNo: p.belgeNo || s.saleNo,
            musteri: s.customerName,
            saleNo: s.saleNo,
            cins: p.cins,
            islem: s.saleDate,
            vade: vadeDate,
            tutar: p.tutar || 0,
          });
        }
      }
      const list = items
        .filter((i) => inRange(i.vade))
        .filter((i) => match(i.belgeNo, i.musteri, i.firma, i.cins, i.saleNo))
        .sort((a, b) => {
          const cmp = dateSortKey(b.vade || b.islem).localeCompare(dateSortKey(a.vade || a.islem));
          return cmp !== 0 ? cmp : dateSortKey(b.islem).localeCompare(dateSortKey(a.islem));
        });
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
        .sort((a, b) => {
          const cmp = dateSortKey(b.last).localeCompare(dateSortKey(a.last));
          return cmp !== 0 ? cmp : b.kalan - a.kalan;
        });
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
      const findCompanyByAcc = (a: { name: string; code: string }) => {
        const na = norm(a.name);
        const nc = norm(a.code);
        return (
          data.companies.find((c) => norm(c.unvan) === na || (c.kod && norm(c.kod) === nc)) ??
          data.companies.find((c) => {
            const nu = norm(c.unvan);
            return nu.length >= 2 && (na.includes(nu) || nu.includes(na));
          }) ??
          data.companies.find((c) => c.yetkili && norm(c.yetkili) === na)
        );
      };
      const findCompanyByLabel = (label?: string) => {
        if (!label) return undefined;
        const nl = norm(label);
        return (
          data.companies.find((c) => norm(c.unvan) === nl) ??
          data.companies.find((c) => {
            const nu = norm(c.unvan);
            return nu.length >= 2 && (nl.includes(nu) || nu.includes(nl));
          }) ??
          data.companies.find((c) => c.yetkili && norm(c.yetkili) === nl)
        );
      };

      interface FirmaLedgerEntry {
        code: string;
        unvan: string;
        accountName: string;
        comp?: (typeof data.companies)[number];
        accDebit: number;
        accCredit: number;
        vDebit: number;
        vCredit: number;
      }
      const entryMap = new Map<string, FirmaLedgerEntry>();
      const getOrCreateEntry = (key: string, init: Partial<FirmaLedgerEntry>): FirmaLedgerEntry => {
        const existing = entryMap.get(key);
        if (existing) return existing;
        const created: FirmaLedgerEntry = {
          code: init.code || "-",
          unvan: init.unvan || init.accountName || "-",
          accountName: init.accountName || init.unvan || "-",
          comp: init.comp,
          accDebit: 0,
          accCredit: 0,
          vDebit: 0,
          vCredit: 0,
        };
        entryMap.set(key, created);
        return created;
      };

      for (const a of data.accounts) {
        if (a.type !== "Firma/Usta" || a.aktif === false) continue;
        const comp = findCompanyByAcc(a);
        const key = comp ? `comp:${comp.id}` : `name:${norm(a.name)}`;
        const entry = getOrCreateEntry(key, {
          code: a.code,
          unvan: comp?.unvan || a.name,
          accountName: a.name,
          comp,
        });
        entry.code = a.code || entry.code;
        entry.accountName = a.name;
        if (comp) {
          entry.comp = comp;
          entry.unvan = comp.unvan;
        }
        entry.accDebit += a.debit || 0;
        entry.accCredit += a.credit || 0;
      }

      for (const c of data.companies) {
        if (c.aktif === false) continue;
        const key = `comp:${c.id}`;
        if (!entryMap.has(key)) {
          getOrCreateEntry(key, {
            code: c.kod || `320.${c.id}`,
            unvan: c.unvan,
            accountName: c.unvan,
            comp: c,
          });
        }
      }

      for (const v of data.accountVouchers || []) {
        const ft = norm(v.fisTuru);
        const amt = v.toplamTutar || v.tutar || 0;
        if (amt <= 0) continue;

        const isMalAlim = ft.includes("mal alım") || ft.includes("mal alim");
        const isHakedisAccrual =
          (ft.includes("hakediş") || ft.includes("hakedis")) && !ft.includes("ödeme") && !ft.includes("odeme");
        const isPaymentToFirma =
          ft.includes("ödeme") || ft.includes("odeme") || ft.includes("ciro") || ft.includes("borçlandırma") || ft.includes("borclandirma");
        const isCreditToFirma = ft.includes("alacaklandırma") || ft.includes("alacaklandirma");

        if (!isMalAlim && !isHakedisAccrual && !isPaymentToFirma && !isCreditToFirma) continue;

        const partyLabel = v.firmaAdi || (isPaymentToFirma ? v.borcluHesapAdi : v.alacakliHesapAdi);
        if (!partyLabel || v.musteriAdi) continue;
        const comp = findCompanyByLabel(partyLabel);
        const key = comp ? `comp:${comp.id}` : `name:${norm(partyLabel)}`;
        const entry = getOrCreateEntry(key, {
          code: comp?.kod || "-",
          unvan: comp?.unvan || partyLabel,
          accountName: partyLabel,
          comp,
        });

        if (isMalAlim || isHakedisAccrual || isCreditToFirma) {
          entry.vCredit += amt;
        } else if (isPaymentToFirma) {
          entry.vDebit += amt;
        }
      }

      const list = Array.from(entryMap.values())
        .map((e) => {
          const debit = Math.max(e.accDebit, e.vDebit);
          const credit = Math.max(e.accCredit, e.vCredit);
          return { ...e, debit, credit, bal: credit - debit };
        })
        .filter((e) => match(e.unvan, e.accountName, e.code, e.comp?.kod, e.comp?.yetkili))
        .filter((e) => Math.abs(e.bal) > 0.5)
        .sort((x, y) => y.bal - x.bal);
      const listedNames = new Set(list.map((x) => norm(x.unvan)));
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
        headers: ["Hesap Kodu", "Firma Ünvanı", "Hesap Adı", "Telefon", "Borç (₺)", "Alacak (₺)", "Bakiye (₺)", "Durum"],
        rows: list.map((x) => [
          { v: x.code },
          { v: x.unvan, href: x.comp ? companyHref(x.comp.id) : `/firmalar?ara=${encodeURIComponent(x.unvan)}`, bold: true },
          { v: x.accountName },
          { v: x.comp?.cepTel || x.comp?.telefon || "-" },
          { v: tl(x.debit), align: "right" },
          { v: tl(x.credit), align: "right" },
          { v: tl(Math.abs(x.bal)), align: "right", bold: true },
          { v: x.bal > 0 ? "Borçluyuz" : "Alacaklıyız", badge: x.bal > 0 ? "rose" : "emerald" },
        ]),
      };
    }

    /* ---------------- USTA İŞ PLANI ---------------- */
    case "usta-plan": {
      const list = data.sales
        .filter((s) => !s.closed && !s.iptal)
        .filter((s) => inRange(s.imalatBaslangic || s.saleDate))
        .filter((s) => match(s.ustasi, s.customerName, s.saleNo, s.stageName, s.neighborhood))
        .sort((a, b) => {
          const da = a.imalatBaslangic || a.saleDate || "";
          const db = b.imalatBaslangic || b.saleDate || "";
          const cmp = db.localeCompare(da);
          return cmp !== 0 ? cmp : b.id - a.id;
        });
      return {
        usesDate: true,
        summary: [],
        headers: ["Usta", "Satış No", "Tarih", "Müşteri", "Adres", "İş Adımı", "İmalat Başlangıç", "İmalat Bitiş", "Bekleyen Adım", "Durum"],
        rows: list.map((s) => {
          const ustaId = s.ustasi ? companyIdByName.get(norm(s.ustasi)) : undefined;
          const pending = (s.steps || []).filter((st) => !st.tamamlandi).length;
          const isLate = Boolean(s.imalatBitis && s.imalatBitis < today);
          return [
            s.ustasi ? { v: s.ustasi, href: ustaId ? companyHref(ustaId) : undefined, bold: true } : { v: "Atanmamış", badge: "rose" },
            { v: s.saleNo, href: saleHref(s.saleNo) },
            { v: formatDateTR(s.saleDate) },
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

    /* ---------------- KDV RAPORU ---------------- */
    case "kdv": {
      interface KdvRow {
        tarih: string;
        tip: "Hesaplanan KDV" | "İndirilecek KDV";
        belgeNo: string;
        muhatap: Cell;
        matrah: number;
        kdv: number;
        toplam: number;
      }
      const kdvRows: KdvRow[] = [];

      // Satışlar -> Hesaplanan KDV
      const saleVoucherKdv = new Map<string, number>();
      for (const v of data.accountVouchers || []) {
        if (v.satisNo && (v.kdvTutari || 0) > 0 && !isOutflow(v.fisTuru)) {
          saleVoucherKdv.set(norm(v.satisNo), (saleVoucherKdv.get(norm(v.satisNo)) || 0) + v.kdvTutari);
        }
      }
      for (const s of data.sales) {
        if (s.iptal) continue;
        const dt = s.faturaTarihi || s.saleDate;
        if (!inRange(dt)) continue;
        const toplam = s.totalAmount || 0;
        if (toplam <= 0) continue;
        const explicitKdv = saleVoucherKdv.get(norm(s.saleNo));
        const kdv = explicitKdv !== undefined ? explicitKdv : toplam - toplam / 1.2;
        const matrah = toplam - kdv;
        kdvRows.push({
          tarih: dt,
          tip: "Hesaplanan KDV",
          belgeNo: s.faturaNo || s.saleNo,
          muhatap: { v: s.customerName, href: s.customerId ? customerHref(s.customerId) : undefined },
          matrah,
          kdv,
          toplam,
        });
      }

      // Mal Alımları -> İndirilecek KDV
      const seenPurchaseInvoices = new Set<string>();
      for (const sv of data.stockVouchers || []) {
        if (sv.fisTipi !== "Stok GİRİŞ Fişi" && sv.fisTipi !== "İade Giriş Fişi") continue;
        const dt = sv.faturaTarihi || sv.tarih;
        if (!inRange(dt)) continue;
        const lineKdv = (sv.lines || []).reduce((s, l) => s + (l.kdvTutari || 0), 0);
        const kdv = (sv.kdv || 0) > 0 ? sv.kdv : lineKdv;
        const toplam = sv.genelToplam || sv.tutar || 0;
        if (toplam <= 0 && kdv <= 0) continue;
        const matrah = Math.max(0, toplam - kdv);
        const belgeNo = sv.faturaNo || sv.irsaliyeNo || `SV-${sv.id}`;
        if (sv.faturaNo) seenPurchaseInvoices.add(norm(sv.faturaNo));
        kdvRows.push({
          tarih: dt,
          tip: "İndirilecek KDV",
          belgeNo,
          muhatap: partyCell(sv.musteriAdi, sv.firmaAdi),
          matrah,
          kdv,
          toplam,
        });
      }
      for (const v of data.accountVouchers || []) {
        const ft = norm(v.fisTuru);
        if (!ft.includes("mal alım") && !ft.includes("mal alim") && !ft.includes("gider")) continue;
        if (!inRange(v.fisTarihi)) continue;
        if ((v.kdvTutari || 0) <= 0) continue;
        const belgeNo = v.belgeNo || v.fisNo || `#${v.id}`;
        if (v.belgeNo && seenPurchaseInvoices.has(norm(v.belgeNo))) continue;
        const toplam = v.toplamTutar || v.tutar || 0;
        const kdv = v.kdvTutari || 0;
        kdvRows.push({
          tarih: v.fisTarihi,
          tip: "İndirilecek KDV",
          belgeNo,
          muhatap: partyCell(v.musteriAdi, v.firmaAdi),
          matrah: Math.max(0, toplam - kdv),
          kdv,
          toplam,
        });
      }

      const filtered = kdvRows
        .filter((r) => match(r.tip, r.belgeNo, r.muhatap.v))
        .sort((a, b) => dateSortKey(b.tarih).localeCompare(dateSortKey(a.tarih)));

      const hesaplananKdv = filtered.filter((r) => r.tip === "Hesaplanan KDV").reduce((s, r) => s + r.kdv, 0);
      const indirilecekKdv = filtered.filter((r) => r.tip === "İndirilecek KDV").reduce((s, r) => s + r.kdv, 0);
      const netKdv = hesaplananKdv - indirilecekKdv;
      const totalMatrah = filtered.reduce((s, r) => s + r.matrah, 0);
      const totalToplam = filtered.reduce((s, r) => s + r.toplam, 0);

      return {
        usesDate: true,
        summary: [
          { label: "Hesaplanan KDV (Satışlar)", value: tl(hesaplananKdv), tone: "sky" },
          { label: "İndirilecek KDV (Alışlar)", value: tl(indirilecekKdv), tone: "emerald" },
          { label: netKdv >= 0 ? "Ödenecek Net KDV" : "Devreden KDV", value: tl(Math.abs(netKdv)), tone: netKdv >= 0 ? "rose" : "amber" },
          { label: "Belge Sayısı", value: String(filtered.length), tone: "slate" },
        ],
        headers: ["Tarih", "KDV Türü", "Belge / Fatura No", "Müşteri / Firma", "Matrah (₺)", "KDV Tutarı (₺)", "Toplam (₺)"],
        rows: filtered.map((r) => [
          { v: formatDateTR(r.tarih) },
          { v: r.tip, badge: r.tip === "Hesaplanan KDV" ? "sky" : "emerald" },
          { v: r.belgeNo, bold: true },
          r.muhatap,
          { v: tl(r.matrah), align: "right" },
          { v: tl(r.kdv), align: "right", bold: true },
          { v: tl(r.toplam), align: "right" },
        ]),
        footer: [
          { v: "TOPLAM", bold: true },
          { v: `Net KDV: ${tl(netKdv)}` },
          { v: `${filtered.length} belge` },
          { v: "" },
          { v: tl(totalMatrah), align: "right", bold: true },
          { v: tl(hesaplananKdv + indirilecekKdv), align: "right", bold: true },
          { v: tl(totalToplam), align: "right", bold: true },
        ],
      };
    }

    /* ---------------- GELİR-GİDER / KÂR-ZARAR ---------------- */
    case "kar-zarar": {
      interface PnlRow {
        tarih: string;
        kategori: string;
        belgeNo: string;
        muhatap: Cell;
        aciklama: string;
        gelir: number;
        gider: number;
        tone: Tone;
      }
      const pnlRows: PnlRow[] = [];

      // 1. Satış Gelirleri
      for (const s of data.sales) {
        if (s.iptal) continue;
        if (!inRange(s.saleDate)) continue;
        if ((s.totalAmount || 0) <= 0) continue;
        pnlRows.push({
          tarih: s.saleDate,
          kategori: "Satış Geliri",
          belgeNo: s.saleNo,
          muhatap: { v: s.customerName, href: s.customerId ? customerHref(s.customerId) : undefined },
          aciklama: s.satisIsAdi || s.saleCode || "Satış",
          gelir: s.totalAmount || 0,
          gider: 0,
          tone: "emerald",
        });
      }

      // 2. Mal Alım / Malzeme Maliyeti (StockVouchers Stok GİRİŞ Fişi, veya satış malMaliyeti)
      const purchaseVouchers = (data.stockVouchers || []).filter(
        (sv) => (sv.fisTipi === "Stok GİRİŞ Fişi" || sv.fisTipi === "İade Giriş Fişi") && inRange(sv.faturaTarihi || sv.tarih)
      );
      for (const sv of purchaseVouchers) {
        const amt = sv.genelToplam || sv.tutar || 0;
        if (amt <= 0) continue;
        pnlRows.push({
          tarih: sv.faturaTarihi || sv.tarih,
          kategori: "Mal Alım Maliyeti",
          belgeNo: sv.faturaNo || sv.irsaliyeNo || `SV-${sv.id}`,
          muhatap: partyCell(sv.musteriAdi, sv.firmaAdi),
          aciklama: sv.aciklama || "Stok Giriş / Mal Alımı",
          gelir: 0,
          gider: amt,
          tone: "amber",
        });
      }
      if (purchaseVouchers.length === 0) {
        for (const s of data.sales) {
          if (s.iptal || !inRange(s.saleDate) || (s.malMaliyeti || 0) <= 0) continue;
          pnlRows.push({
            tarih: s.saleDate,
            kategori: "Malzeme Maliyeti",
            belgeNo: s.saleNo,
            muhatap: { v: s.customerName, href: s.customerId ? customerHref(s.customerId) : undefined },
            aciklama: "Satış malzeme maliyeti",
            gelir: 0,
            gider: s.malMaliyeti || 0,
            tone: "amber",
          });
        }
      }

      // 3. Usta Hakedişleri & Diğer Gelir/Giderler (accountVouchers + sale.dahiliGider/hariciGider)
      const hakedisSales = new Set<string>();
      for (const v of data.accountVouchers || []) {
        if (!inRange(v.fisTarihi)) continue;
        const amt = v.toplamTutar || v.tutar || 0;
        if (amt <= 0) continue;
        const ft = norm(v.fisTuru);
        if (ft.includes("gelir")) {
          pnlRows.push({
            tarih: v.fisTarihi,
            kategori: "Diğer Gelir",
            belgeNo: v.fisNo || `#${v.id}`,
            muhatap: partyCell(v.musteriAdi, v.firmaAdi),
            aciklama: v.aciklama || v.fisTuru,
            gelir: amt,
            gider: 0,
            tone: "sky",
          });
        } else if (ft.includes("hakediş") || ft.includes("hakedis")) {
          if (v.satisNo) hakedisSales.add(norm(v.satisNo));
          pnlRows.push({
            tarih: v.fisTarihi,
            kategori: "Usta Hakedişi",
            belgeNo: v.fisNo || `#${v.id}`,
            muhatap: partyCell(v.musteriAdi, v.firmaAdi),
            aciklama: v.aciklama || v.fisTuru,
            gelir: 0,
            gider: amt,
            tone: "indigo",
          });
        } else if (ft.includes("gider")) {
          pnlRows.push({
            tarih: v.fisTarihi,
            kategori: "Diğer Gider",
            belgeNo: v.fisNo || `#${v.id}`,
            muhatap: partyCell(v.musteriAdi, v.firmaAdi),
            aciklama: v.aciklama || v.fisTuru,
            gelir: 0,
            gider: amt,
            tone: "rose",
          });
        }
      }
      for (const s of data.sales) {
        if (s.iptal || !inRange(s.saleDate)) continue;
        if ((s.dahiliGider || 0) > 0 && !hakedisSales.has(norm(s.saleNo))) {
          pnlRows.push({
            tarih: s.saleDate,
            kategori: "Usta Hakedişi",
            belgeNo: s.saleNo,
            muhatap: partyCell(undefined, s.ustasi),
            aciklama: "Satış usta hakedişi",
            gelir: 0,
            gider: s.dahiliGider || 0,
            tone: "indigo",
          });
        }
        if ((s.hariciGider || 0) > 0) {
          pnlRows.push({
            tarih: s.saleDate,
            kategori: "Diğer Gider",
            belgeNo: s.saleNo,
            muhatap: { v: s.customerName, href: s.customerId ? customerHref(s.customerId) : undefined },
            aciklama: "Satış harici gideri",
            gelir: 0,
            gider: s.hariciGider || 0,
            tone: "rose",
          });
        }
      }

      const filtered = pnlRows
        .filter((r) => match(r.kategori, r.belgeNo, r.muhatap.v, r.aciklama))
        .sort((a, b) => dateSortKey(b.tarih).localeCompare(dateSortKey(a.tarih)));

      const toplamGelir = filtered.reduce((s, r) => s + r.gelir, 0);
      const malMaliyeti = filtered.filter((r) => r.kategori.includes("Mal")).reduce((s, r) => s + r.gider, 0);
      const ustaHakedis = filtered.filter((r) => r.kategori === "Usta Hakedişi").reduce((s, r) => s + r.gider, 0);
      const digerGider = filtered.filter((r) => r.kategori === "Diğer Gider").reduce((s, r) => s + r.gider, 0);
      const toplamGider = malMaliyeti + ustaHakedis + digerGider;
      const netKar = toplamGelir - toplamGider;

      return {
        usesDate: true,
        summary: [
          { label: "Satış & Diğer Gelirler", value: tl(toplamGelir), tone: "emerald" },
          { label: "Malzeme / Alım Maliyeti", value: tl(malMaliyeti), tone: "amber" },
          { label: "Usta Hakediş + Giderler", value: tl(ustaHakedis + digerGider), tone: "rose" },
          { label: netKar >= 0 ? "Net Kâr" : "Net Zarar", value: tl(netKar), tone: netKar >= 0 ? "emerald" : "rose" },
        ],
        headers: ["Tarih", "Kategori", "Belge / Satış No", "Muhatap", "Açıklama", "Gelir (₺)", "Gider / Maliyet (₺)"],
        rows: filtered.map((r) => [
          { v: formatDateTR(r.tarih) },
          { v: r.kategori, badge: r.tone },
          { v: r.belgeNo, bold: true },
          r.muhatap,
          { v: r.aciklama.replace(/\s*\[(?:CİRO:[^\]]*|TAHSİL EDİLDİ)\]/gi, "").trim() || "-" },
          { v: r.gelir > 0 ? tl(r.gelir) : "", align: "right", bold: r.gelir > 0 },
          { v: r.gider > 0 ? tl(r.gider) : "", align: "right", bold: r.gider > 0 },
        ]),
        footer: [
          { v: "TOPLAM", bold: true },
          { v: `Net: ${tl(netKar)}`, bold: true },
          { v: `${filtered.length} kalem` },
          { v: "" },
          { v: `Usta: ${tl(ustaHakedis)} | Diğer: ${tl(digerGider)}` },
          { v: tl(toplamGelir), align: "right", bold: true },
          { v: tl(toplamGider), align: "right", bold: true },
        ],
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
      return {
        usesDate: true,
        summary: [],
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

function CellView({ cell, noWrap }: { cell: Cell; noWrap?: boolean }) {
  const nw = noWrap ? "whitespace-nowrap" : "";
  const content = cell.badge ? (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${TONE_BADGE[cell.badge]}`}>{cell.v}</span>
  ) : (
    <span className={`${cell.bold ? "font-semibold text-slate-900" : ""} ${nw}`}>{cell.v}</span>
  );
  if (cell.href) {
    return (
      <Link href={cell.href} className={`text-sky-700 hover:text-sky-900 hover:underline print:text-slate-900 print:no-underline ${nw}`}>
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
      <div className="rounded-lg border border-slate-200 border-l-4 border-l-[#0f294a] bg-white p-5">
        <h1 className="text-xl font-bold text-slate-900">Raporlar</h1>
        <p className="mt-0.5 text-xs text-slate-600">Kasa, satış, stok ve cari raporları — filtrele, yazdır, Excel&apos;e aktar</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((r) => (
          <Link
            key={r.key}
            href={`/raporlar?tur=${r.key}`}
            className="group block rounded-lg border border-slate-200 bg-white p-4 transition-colors hover:border-[#0f294a] hover:bg-slate-50/50"
          >
            <div className="font-semibold text-slate-900 group-hover:text-[#0f294a]">{r.title}</div>
            <div className="mt-1 text-xs text-slate-500">{r.subtitle}</div>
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

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-lg border border-slate-200 border-l-4 border-l-[#0f294a] bg-white p-5 print:border-0 print:p-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{meta.title}</h1>
            <p className="mt-0.5 text-xs text-slate-600">
              {meta.subtitle}
              {(startDate || endDate) && ` • ${formatDateTR(startDate) || "…"} – ${formatDateTR(endDate) || "…"}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleExport}
              disabled={!report}
              className="inline-flex items-center rounded-md bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Yazdır
            </button>
          </div>
        </div>
      </div>

      {/* Report switcher */}
      <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1.5 print:hidden">
        {REPORTS.map((r) => (
          <Link
            key={r.key}
            href={`/raporlar?tur=${r.key}`}
            className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              r.key === meta.key ? "bg-[#0f294a] text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {r.title}
          </Link>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 print:hidden">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Raporda ara..."
            aria-label="Raporda ara"
            className="h-9 w-full rounded-md border border-slate-300 pl-9 pr-3 text-sm focus:border-[#0f294a] focus:outline-none"
          />
        </div>
        {report?.usesDate !== false && (
          <>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Başlangıç tarihi"
              className="h-9 rounded-md border border-slate-300 px-2 text-sm focus:border-[#0f294a] focus:outline-none"
            />
            <span className="text-xs text-slate-400">—</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Bitiş tarihi"
              className="h-9 rounded-md border border-slate-300 px-2 text-sm focus:border-[#0f294a] focus:outline-none"
            />
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-1">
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
                  className="rounded px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-white hover:text-slate-900"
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
            className="inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            Temizle
          </button>
        )}
      </div>

      {loading && !data ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white p-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Rapor verileri yükleniyor...
        </div>
      ) : !report ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">Veri bulunamadı.</div>
      ) : (
        <>
          {report.summary.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {report.summary.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-slate-200 bg-white p-3.5"
                >
                  <div className="text-xs font-medium text-slate-500">{item.label}</div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-lg font-bold text-slate-900 tabular-nums">{item.value}</span>
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${TONE_BADGE[item.tone]}`}>
                      Özet
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full table-auto text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  {report.headers.map((h) => (
                    <th key={h} className={`px-2.5 py-2.5 whitespace-normal break-words ${/\(₺\)/.test(h) ? "text-right" : ""}`}>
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
                      {row.map((c, j) => {
                        const hdr = (report.headers[j] || "").toLocaleLowerCase("tr-TR");
                        const noWrap =
                          hdr.includes("satış no") ||
                          hdr.includes("fiş no") ||
                          hdr.includes("belge no") ||
                          hdr.includes("fiş türü") ||
                          hdr.includes("ödeme cinsi") ||
                          hdr === "tarih" ||
                          hdr === "cins" ||
                          hdr === "vade";
                        return (
                          <td
                            key={j}
                            className={`px-2.5 py-2 align-top ${noWrap ? "whitespace-nowrap!" : "whitespace-normal break-words"} ${c.align === "right" ? "text-right tabular-nums" : ""}`}
                          >
                            <CellView cell={c} noWrap={noWrap} />
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
              {report.footer && report.rows.length > 0 && (
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 text-xs sm:text-sm">
                  <tr>
                    {report.footer.map((c, j) => (
                      <td key={j} className={`px-2.5 py-2.5 whitespace-normal break-words ${c.align === "right" ? "text-right tabular-nums" : ""}`}>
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
              <Link href="/kasa" className="hover:text-[#0f294a] hover:underline">
                Kasa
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
