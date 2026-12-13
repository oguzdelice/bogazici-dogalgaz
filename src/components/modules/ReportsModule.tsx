"use client";

import React, { useMemo, useState } from "react";
import { FileSpreadsheet, Printer, Search } from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";

interface ReportsModuleProps {
  slug: string;
  title: string;
}

function formatDateTR(val?: string | null): string {
  if (!val) return "-";
  const trimmed = val.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return trimmed;
}

function diffDays(startIso?: string | null, endIso?: string | null): number | null {
  if (!startIso || !endIso) return null;
  const s = Date.parse(startIso.slice(0, 10));
  const e = Date.parse(endIso.slice(0, 10));
  if (Number.isNaN(s) || Number.isNaN(e)) return null;
  return Math.round((e - s) / 86400000);
}

export function ReportsModule({ slug, title }: ReportsModuleProps) {
  const { data, showToast } = useGasPro();
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));

  const q = search.trim().toLowerCase();

  const report = useMemo(() => {
    if (!data) {
      return {
        headers: [] as string[],
        rows: [] as (string | number)[][],
        summary: [] as { label: string; value: string }[],
      };
    }

    const inDateRange = (dt?: string | null) => {
      if (!startDate && !endDate) return true;
      if (!dt) return false;
      const iso = dt.slice(0, 10);
      if (startDate && iso < startDate) return false;
      if (endDate && iso > endDate) return false;
      return true;
    };

    // 1A. SERİ NO GİRİLMEMİŞ GİRİŞ VE ÇIKIŞLAR
    if (slug === "seri-no-eksik") {
      const serialTrackedCodes = new Set(
        data.stocks.filter((s) => s.serialTracked).map((s) => s.code)
      );
      const voucherCodesWithSerial = new Set<string>();
      const missingRows: {
        source: string;
        docNo: string;
        date: string;
        stockCode: string;
        stockName: string;
        qty: number;
        party: string;
        status: string;
      }[] = [];

      for (const v of data.stockVouchers || []) {
        for (const line of v.lines || []) {
          const hasSerial = Boolean(line.seriNo && line.seriNo.trim() !== "");
          if (hasSerial && line.stokKodu) {
            voucherCodesWithSerial.add(line.stokKodu);
          }
          const isTracked =
            serialTrackedCodes.has(line.stokKodu) ||
            /kombi|sayaç|sayac|kazan|şofben|sofben/i.test(line.stokAdi || "");
          if (isTracked && !hasSerial && inDateRange(v.tarih)) {
            missingRows.push({
              source: v.fisTipi,
              docNo: `#${v.id}`,
              date: v.tarih || "",
              stockCode: line.stokKodu || "-",
              stockName: line.stokAdi || "-",
              qty: line.miktar || 1,
              party: v.firmaAdi || v.musteriAdi || "-",
              status: "Fiş Satırında Seri No Eksik",
            });
          }
        }
      }

      for (const s of data.sales) {
        for (const m of s.materials || []) {
          const isTracked =
            serialTrackedCodes.has(m.stokKodu) ||
            /kombi|sayaç|sayac|kazan/i.test(m.adi || "");
          if (isTracked && !(m.seriNo && m.seriNo.trim()) && inDateRange(m.sevkTarihi || s.saleDate)) {
            missingRows.push({
              source: "Satış Sevk Malzemesi",
              docNo: s.saleNo,
              date: m.sevkTarihi || s.saleDate,
              stockCode: m.stokKodu || "-",
              stockName: m.adi || "-",
              qty: m.miktar || 1,
              party: s.customerName,
              status: "Sevk Satırında Seri No Eksik",
            });
          }
        }
        if (!(s.deviceSerialNo && s.deviceSerialNo.trim()) && inDateRange(s.saleDate)) {
          missingRows.push({
            source: "Satış Kartı",
            docNo: s.saleNo,
            date: s.saleDate,
            stockCode: s.saleCode || "-",
            stockName: s.satisIsAdi || "Cihaz / Tesisat Satışı",
            qty: 1,
            party: s.customerName,
            status: "Cihaz Seri No Girilmemiş",
          });
        }
      }

      for (const st of data.stocks) {
        if (
          st.serialTracked &&
          st.quantity > 0 &&
          !voucherCodesWithSerial.has(st.code) &&
          inDateRange(st.sonAlisTarihi || todayIso)
        ) {
          missingRows.push({
            source: "Stok Kartı",
            docNo: st.code,
            date: st.sonAlisTarihi || "",
            stockCode: st.code,
            stockName: st.name,
            qty: st.quantity,
            party: st.manufacturer || "-",
            status: "Seri Hareketi Eksik",
          });
        }
      }

      const filtered = missingRows.filter(
        (r) =>
          !q ||
          r.docNo.toLowerCase().includes(q) ||
          r.stockCode.toLowerCase().includes(q) ||
          r.stockName.toLowerCase().includes(q) ||
          r.party.toLowerCase().includes(q) ||
          r.source.toLowerCase().includes(q)
      );

      const voucherMissingCount = filtered.filter((r) => r.source.includes("Fiş")).length;
      const saleMissingCount = filtered.filter((r) => r.source.startsWith("Satış")).length;
      const cardMissingCount = filtered.filter((r) => r.source === "Stok Kartı").length;

      return {
        summary: [
          { label: "Toplam Eksik Seri Kaydı", value: String(filtered.length) },
          { label: "Satış / Sevk Eksikleri", value: String(saleMissingCount) },
          { label: "Stok Fişi Eksikleri", value: String(voucherMissingCount) },
          { label: "Stok Kartı Eksikleri", value: String(cardMissingCount) },
        ],
        headers: ["Kaynak", "Belge / Kod", "Tarih", "Stok Kodu", "Stok / İş Adı", "Miktar", "Müşteri / Firma", "Durum"],
        rows: filtered.map((r) => [
          r.source,
          r.docNo,
          formatDateTR(r.date),
          r.stockCode,
          r.stockName,
          r.qty,
          r.party,
          r.status,
        ]),
      };
    }

    // 1B. STOCK & DISPATCH REPORTS
    if (slug.includes("stok") || slug.includes("sevk")) {
      if (slug === "sevk-edilecek-isler" || slug === "eksik-sevkler" || slug === "stok-sevk-plani") {
        const list = data.sales
          .filter((s) => {
            if (slug === "eksik-sevkler") {
              return !s.closed && (!s.fiiliSevkTarihi || !s.materials || s.materials.length === 0);
            }
            return !s.closed;
          })
          .filter((s) => inDateRange(s.saleDate))
          .filter(
            (s) =>
              !q ||
              s.customerName.toLowerCase().includes(q) ||
              s.saleNo.toLowerCase().includes(q) ||
              (s.ustasi || "").toLowerCase().includes(q)
          );
        return {
          summary: [
            { label: "Sevk Bekleyen İş", value: String(list.length) },
            {
              label: "Toplam Tutar",
              value: `${Math.round(list.reduce((a, b) => a + b.totalAmount, 0)).toLocaleString("tr-TR")} ₺`,
            },
            {
              label: "Sevk Tarihi Girilen",
              value: String(list.filter((x) => Boolean(x.fiiliSevkTarihi)).length),
            },
            {
              label: "Malzeme Eksik",
              value: String(list.filter((x) => !x.materials || x.materials.length === 0).length),
            },
          ],
          headers: ["Satış No", "Tarih", "Müşteri", "Mahalle", "Usta", "İş Adımı", "Fiili Sevk", "Tutar (₺)"],
          rows: list.map((s) => [
            s.saleNo,
            formatDateTR(s.saleDate),
            s.customerName,
            s.neighborhood || "-",
            s.ustasi || "-",
            s.stageName,
            formatDateTR(s.fiiliSevkTarihi),
            s.totalAmount.toLocaleString("tr-TR"),
          ]),
        };
      }

      if (slug === "stok-hareket-raporu") {
        const list = (data.stockVouchers || [])
          .filter((v) => inDateRange(v.tarih))
          .filter(
            (v) =>
              !q ||
              (v.firmaAdi || "").toLowerCase().includes(q) ||
              (v.musteriAdi || "").toLowerCase().includes(q) ||
              v.fisTipi.toLowerCase().includes(q) ||
              (v.depo || "").toLowerCase().includes(q)
          );
        const totalAmt = list.reduce((a, b) => a + (b.genelToplam || b.tutar || 0), 0);
        return {
          summary: [
            { label: "Toplam Fiş Hareketi", value: String(list.length) },
            { label: "Toplam Hareket Tutarı", value: `${Math.round(totalAmt).toLocaleString("tr-TR")} ₺` },
          ],
          headers: ["ID", "Fiş Tipi", "Tarih", "Depo", "Firma / Müşteri", "İrsaliye / Fatura", "Tutar (₺)", "Açıklama"],
          rows: list.map((v) => [
            `#${v.id}`,
            v.fisTipi,
            formatDateTR(v.tarih),
            v.depo,
            v.firmaAdi || v.musteriAdi || "-",
            v.faturaNo || v.irsaliyeNo || "-",
            Math.round(v.genelToplam || v.tutar || 0).toLocaleString("tr-TR"),
            v.aciklama || "-",
          ]),
        };
      }

      if (slug === "stok-analiz-raporlari") {
        const groups = new Map<
          string,
          { count: number; totalQty: number; serialCount: number; criticalCount: number; totalValue: number }
        >();
        for (const s of data.stocks) {
          const grp = s.group1 || "Diğer";
          if (q && !grp.toLowerCase().includes(q) && !s.name.toLowerCase().includes(q)) continue;
          const cur = groups.get(grp) || {
            count: 0,
            totalQty: 0,
            serialCount: 0,
            criticalCount: 0,
            totalValue: 0,
          };
          cur.count += 1;
          cur.totalQty += s.quantity || 0;
          if (s.serialTracked) cur.serialCount += 1;
          if ((s.quantity || 0) <= (s.criticalQty || 0)) cur.criticalCount += 1;
          cur.totalValue += s.unitPrice * Math.max(1, s.quantity || 0);
          groups.set(grp, cur);
        }
        const entries = Array.from(groups.entries()).sort((a, b) => b[1].totalValue - a[1].totalValue);
        const totalValue = entries.reduce((sum, [, g]) => sum + g.totalValue, 0);
        const totalCritical = entries.reduce((sum, [, g]) => sum + g.criticalCount, 0);
        return {
          summary: [
            { label: "Stok Grubu", value: String(entries.length) },
            { label: "Toplam Stok Kartı", value: String(entries.reduce((s, [, g]) => s + g.count, 0)) },
            { label: "Kritik Seviye Altı", value: String(totalCritical) },
            { label: "Toplam Stok Değeri", value: `${Math.round(totalValue).toLocaleString("tr-TR")} ₺` },
          ],
          headers: ["Stok Grubu", "Kart Sayısı", "Toplam Miktar", "Seri Takipli", "Kritik Altı", "Liste Değeri (₺)"],
          rows: entries.map(([grp, g]) => [
            grp,
            g.count,
            g.totalQty,
            g.serialCount,
            g.criticalCount,
            Math.round(g.totalValue).toLocaleString("tr-TR"),
          ]),
        };
      }

      // Default Stock Status / Daily Stock
      const list = data.stocks.filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          s.group1.toLowerCase().includes(q)
      );
      const totalVal = list.reduce((a, b) => a + b.unitPrice * Math.max(1, b.quantity), 0);
      return {
        summary: [
          { label: "Stok Çeşidi", value: String(list.length) },
          { label: "Seri No Zorunlu", value: String(list.filter((x) => x.serialTracked).length) },
          { label: "Kritik Stok", value: String(list.filter((x) => x.quantity <= x.criticalQty).length) },
          { label: "Liste Değeri", value: `${Math.round(totalVal).toLocaleString("tr-TR")} ₺` },
        ],
        headers: ["Stok Kodu", "Stok Adı", "Grup", "Üretici", "Miktar", "Seri No", "Alış (₺)", "Liste Fiyatı (₺)"],
        rows: list.map((s) => [
          s.code,
          s.name,
          s.group1,
          s.manufacturer || "-",
          s.quantity,
          s.serialTracked ? "Zorunlu" : "Hayır",
          (s.sonAlisFiyati || 0).toLocaleString("tr-TR"),
          s.unitPrice.toLocaleString("tr-TR"),
        ]),
      };
    }

    // 2A. GÜNLÜK KASA RAPORU
    if (slug === "gunluk-kasa-raporu") {
      const kasaAccounts = data.accounts.filter((a) => a.type === "Kasa");
      const totalKasa = kasaAccounts.reduce((a, b) => a + (b.debit - b.credit), 0);
      const vouchers = (data.accountVouchers || []).filter(
        (v) =>
          (!q ||
            (v.musteriAdi || "").toLowerCase().includes(q) ||
            (v.firmaAdi || "").toLowerCase().includes(q) ||
            (v.aciklama || "").toLowerCase().includes(q) ||
            v.fisTarihi.includes(q)) &&
          inDateRange(v.fisTarihi)
      );

      const byDate = new Map<string, { giris: number; cikis: number; count: number }>();
      for (const v of vouchers) {
        const dt = v.fisTarihi || "Tarihsiz";
        const cur = byDate.get(dt) || { giris: 0, cikis: 0, count: 0 };
        const isOut =
          v.fisTuru.includes("Ödeme") ||
          v.fisTuru.includes("Gider") ||
          v.fisTuru.includes("Hakediş");
        if (isOut) cur.cikis += v.toplamTutar;
        else cur.giris += v.toplamTutar;
        cur.count += 1;
        byDate.set(dt, cur);
      }
      const dateRows = Array.from(byDate.entries()).sort((a, b) => b[0].localeCompare(a[0]));
      const sumGiris = dateRows.reduce((s, [, x]) => s + x.giris, 0);
      const sumCikis = dateRows.reduce((s, [, x]) => s + x.cikis, 0);

      return {
        summary: [
          { label: "Güncel Kasa Bakiyesi", value: `${Math.round(totalKasa).toLocaleString("tr-TR")} ₺` },
          { label: "Dönem Giriş (Tahsilat)", value: `${Math.round(sumGiris).toLocaleString("tr-TR")} ₺` },
          { label: "Dönem Çıkış (Ödeme/Gider)", value: `${Math.round(sumCikis).toLocaleString("tr-TR")} ₺` },
          { label: "Dönem Net Akış", value: `${Math.round(sumGiris - sumCikis).toLocaleString("tr-TR")} ₺` },
        ],
        headers: ["Tarih", "İşlem Adedi", "Kasa Giriş / Tahsilat (₺)", "Kasa Çıkış / Ödeme (₺)", "Günlük Net (₺)"],
        rows: dateRows.map(([dt, x]) => [
          formatDateTR(dt),
          x.count,
          Math.round(x.giris).toLocaleString("tr-TR"),
          Math.round(x.cikis).toLocaleString("tr-TR"),
          Math.round(x.giris - x.cikis).toLocaleString("tr-TR"),
        ]),
      };
    }

    // 2B. NAKİT AKIŞI
    if (slug === "nakit-akisi") {
      const kasa = data.accounts.filter((a) => a.type === "Kasa").reduce((s, a) => s + (a.debit - a.credit), 0);
      const banka = data.accounts.filter((a) => a.type === "Banka").reduce((s, a) => s + (a.debit - a.credit), 0);
      const alacak = data.accounts.filter((a) => a.type === "Müşteri").reduce((s, a) => s + Math.max(0, a.debit - a.credit), 0);
      const borc = data.accounts.filter((a) => a.type === "Firma/Usta").reduce((s, a) => s + Math.max(0, a.credit - a.debit), 0);
      const netPozisyon = kasa + banka + alacak - borc;

      const cashFlowAccounts = data.accounts
        .filter((a) => ["Kasa", "Banka", "Müşteri", "Firma/Usta"].includes(a.type))
        .filter(
          (a) =>
            !q ||
            a.name.toLowerCase().includes(q) ||
            a.code.toLowerCase().includes(q) ||
            a.type.toLowerCase().includes(q)
        );

      return {
        summary: [
          { label: "Likit Nakit (Kasa + Banka)", value: `${Math.round(kasa + banka).toLocaleString("tr-TR")} ₺` },
          { label: "Beklenen Tahsilat (Alacak)", value: `${Math.round(alacak).toLocaleString("tr-TR")} ₺` },
          { label: "Ödenecek Borçlar", value: `${Math.round(borc).toLocaleString("tr-TR")} ₺` },
          { label: "Net Nakit Pozisyonu", value: `${Math.round(netPozisyon).toLocaleString("tr-TR")} ₺` },
        ],
        headers: ["Nakit Kalemi", "Hesap Kodu", "Hesap Adı", "Borç / Giriş (₺)", "Alacak / Çıkış (₺)", "Net Nakit Etkisi (₺)"],
        rows: cashFlowAccounts.map((a) => [
          a.type,
          a.code,
          a.name,
          Math.round(a.debit).toLocaleString("tr-TR"),
          Math.round(a.credit).toLocaleString("tr-TR"),
          Math.round(a.debit - a.credit).toLocaleString("tr-TR"),
        ]),
      };
    }

    // 2C. GÜNLÜK ALACAKLAR
    if (slug === "gunluk-alacaklar") {
      const openSales = data.sales
        .filter((s) => s.totalAmount - s.paidAmount > 0)
        .filter(
          (s) =>
            (!q ||
              s.customerName.toLowerCase().includes(q) ||
              s.saleNo.toLowerCase().includes(q) ||
              s.phone.includes(q)) &&
            inDateRange(s.saleDate)
        );
      const totalAlacak = openSales.reduce((sum, s) => sum + (s.totalAmount - s.paidAmount), 0);
      return {
        summary: [
          { label: "Alacaklı Satış Adedi", value: String(openSales.length) },
          { label: "Toplam Kalan Alacak", value: `${Math.round(totalAlacak).toLocaleString("tr-TR")} ₺` },
        ],
        headers: ["Satış No", "Tarih", "Müşteri", "Telefon", "Toplam Tutar (₺)", "Ödenen (₺)", "Kalan Alacak (₺)"],
        rows: openSales.map((s) => [
          s.saleNo,
          formatDateTR(s.saleDate),
          s.customerName,
          s.phone || "-",
          s.totalAmount.toLocaleString("tr-TR"),
          s.paidAmount.toLocaleString("tr-TR"),
          (s.totalAmount - s.paidAmount).toLocaleString("tr-TR"),
        ]),
      };
    }

    // 3. OPEN ACCOUNTS
    if (
      slug === "musteri-acik-hesaplar" ||
      slug === "firma-usta-acik-hesaplar" ||
      slug === "is-avanslari-ozet" ||
      slug === "hesap-rapor-kriter" ||
      slug === "bolum-kisi-hesaplar"
    ) {
      const list = data.accounts
        .filter((a) => {
          if (slug === "musteri-acik-hesaplar") return a.type === "Müşteri";
          if (slug === "firma-usta-acik-hesaplar") return a.type === "Firma/Usta";
          if (slug === "is-avanslari-ozet") {
            return a.type === "Firma/Usta" || a.type === "Kasa" || /avans/i.test(a.name);
          }
          return true;
        })
        .filter((a) => !q || a.name.toLowerCase().includes(q) || a.code.toLowerCase().includes(q) || a.type.toLowerCase().includes(q));
      const tBorc = list.reduce((a, b) => a + b.debit, 0);
      const tAlacak = list.reduce((a, b) => a + b.credit, 0);
      return {
        summary: [
          { label: "Hesap Sayısı", value: String(list.length) },
          { label: "Toplam Borç", value: `${Math.round(tBorc).toLocaleString("tr-TR")} ₺` },
          { label: "Toplam Alacak", value: `${Math.round(tAlacak).toLocaleString("tr-TR")} ₺` },
          { label: "Net Bakiye", value: `${Math.round(tBorc - tAlacak).toLocaleString("tr-TR")} ₺` },
        ],
        headers: ["Hesap Kodu", "Hesap Adı", "Tip", "Borç (₺)", "Alacak (₺)", "Bakiye (₺)"],
        rows: list.map((a) => [
          a.code,
          a.name,
          a.type,
          a.debit.toLocaleString("tr-TR"),
          a.credit.toLocaleString("tr-TR"),
          (a.debit - a.credit).toLocaleString("tr-TR"),
        ]),
      };
    }

    // 4A. ÖDENMEYEN ÇEK/SENET ORTALAMA VADELERİ
    if (slug === "odenmeyen-cek-senet") {
      type NoteItem = {
        belgeNo: string;
        party: string;
        cins: string;
        islemTarihi: string;
        vade: string;
        daysToDue: number | null;
        tutar: number;
      };
      const items: NoteItem[] = [];

      for (const v of data.accountVouchers || []) {
        const isChequeNote =
          /çek|cek|senet/i.test(v.odemeCinsi || "") ||
          /çek|cek|senet/i.test(v.fisTuru || "") ||
          Boolean(v.vade);
        if (!isChequeNote) continue;
        if (!inDateRange(v.vade || v.fisTarihi)) continue;
        items.push({
          belgeNo: v.belgeNo || v.makbuzNo || v.fisNo,
          party: v.musteriAdi || v.firmaAdi || "-",
          cins: v.odemeCinsi || v.fisTuru,
          islemTarihi: v.fisTarihi,
          vade: v.vade || v.fisTarihi,
          daysToDue: diffDays(todayIso, v.vade || v.fisTarihi),
          tutar: v.toplamTutar || v.tutar || 0,
        });
      }

      for (const s of data.sales) {
        if (s.totalAmount - s.paidAmount <= 0) continue;
        const notePayments = (s.payments || []).filter((p) => /çek|cek|senet/i.test(p.cins));
        if (notePayments.length > 0) {
          for (const p of notePayments) {
            if (!inDateRange(p.vade || s.saleDate)) continue;
            items.push({
              belgeNo: p.belgeNo || s.saleNo,
              party: s.customerName,
              cins: p.cins,
              islemTarihi: s.saleDate,
              vade: p.vade || s.saleDate,
              daysToDue: diffDays(todayIso, p.vade || s.saleDate),
              tutar: p.tutar,
            });
          }
        } else if (s.kabulOdemeSekli === "Vadeli" && inDateRange(s.saleDate)) {
          const kalan = s.totalAmount - s.paidAmount;
          const estDue = new Date(Date.parse(s.saleDate || todayIso) + 30 * 86400000)
            .toISOString()
            .slice(0, 10);
          items.push({
            belgeNo: s.saleNo,
            party: s.customerName,
            cins: "Vadeli Senet",
            islemTarihi: s.saleDate,
            vade: estDue,
            daysToDue: diffDays(todayIso, estDue),
            tutar: kalan,
          });
        }
      }

      const filtered = items
        .filter(
          (i) =>
            !q ||
            i.belgeNo.toLowerCase().includes(q) ||
            i.party.toLowerCase().includes(q) ||
            i.cins.toLowerCase().includes(q)
        )
        .sort((a, b) => (a.vade || "").localeCompare(b.vade || ""));

      const totalAmt = filtered.reduce((s, i) => s + i.tutar, 0);
      const weightedDaysSum = filtered.reduce(
        (s, i) => s + (i.daysToDue ?? 0) * Math.max(1, i.tutar),
        0
      );
      const avgDays = totalAmt > 0 ? Math.round(weightedDaysSum / totalAmt) : 0;
      const overdueCount = filtered.filter((i) => (i.daysToDue ?? 0) < 0).length;

      return {
        summary: [
          { label: "Ödenmeyen Belge", value: String(filtered.length) },
          { label: "Toplam Tutar", value: `${Math.round(totalAmt).toLocaleString("tr-TR")} ₺` },
          { label: "Ağırlıklı Ort. Vade", value: `${avgDays} Gün` },
          { label: "Vadesi Geçen", value: String(overdueCount) },
        ],
        headers: ["Belge No", "Müşteri / Firma", "Cins", "İşlem Tarihi", "Vade Tarihi", "Kalan / Gecikme (Gün)", "Tutar (₺)"],
        rows: filtered.map((i) => [
          i.belgeNo,
          i.party,
          i.cins,
          formatDateTR(i.islemTarihi),
          formatDateTR(i.vade),
          i.daysToDue === null ? "-" : i.daysToDue < 0 ? `${Math.abs(i.daysToDue)} gün gecikmiş` : `${i.daysToDue} gün`,
          Math.round(i.tutar).toLocaleString("tr-TR"),
        ]),
      };
    }

    // 4B. ÖDEME CİNSLERİNE GÖRE ORTALAMA VADELER
    if (slug === "odeme-cinslerine-gore-vadeler") {
      const grouped = new Map<string, { count: number; totalAmount: number; weightedDays: number }>();
      const addEntry = (cinsRaw: string, amount: number, startIso?: string, dueIso?: string) => {
        const cins = (cinsRaw || "Diğer").trim();
        const cur = grouped.get(cins) || { count: 0, totalAmount: 0, weightedDays: 0 };
        const d = Math.max(0, diffDays(startIso, dueIso) ?? 0);
        cur.count += 1;
        cur.totalAmount += amount;
        cur.weightedDays += d * Math.max(1, amount);
        grouped.set(cins, cur);
      };

      for (const v of data.accountVouchers || []) {
        if (!inDateRange(v.fisTarihi)) continue;
        addEntry(v.odemeCinsi || v.fisTuru || "Nakit", v.toplamTutar || v.tutar || 0, v.fisTarihi, v.vade || v.fisTarihi);
      }

      for (const s of data.sales) {
        if (!inDateRange(s.saleDate)) continue;
        if (s.payments && s.payments.length > 0) {
          for (const p of s.payments) {
            addEntry(p.cins || "Senet", p.tutar, s.saleDate, p.vade || s.saleDate);
          }
        } else {
          const cins = s.odemeSekli || s.kabulOdemeSekli || "Peşin";
          const estDays = cins === "Vadeli" ? (s.taksitSayisi || 6) * 15 : 0;
          const dueIso = new Date(Date.parse(s.saleDate || todayIso) + estDays * 86400000)
            .toISOString()
            .slice(0, 10);
          addEntry(cins, s.totalAmount, s.saleDate, dueIso);
        }
      }

      const entries = Array.from(grouped.entries())
        .filter(([cins]) => !q || cins.toLowerCase().includes(q))
        .sort((a, b) => b[1].totalAmount - a[1].totalAmount);

      const grandTotal = entries.reduce((s, [, g]) => s + g.totalAmount, 0);
      const grandCount = entries.reduce((s, [, g]) => s + g.count, 0);
      const overallAvg =
        grandTotal > 0
          ? Math.round(entries.reduce((s, [, g]) => s + g.weightedDays, 0) / grandTotal)
          : 0;

      return {
        summary: [
          { label: "Ödeme Cinsi", value: String(entries.length) },
          { label: "Toplam İşlem", value: String(grandCount) },
          { label: "Toplam Hacim", value: `${Math.round(grandTotal).toLocaleString("tr-TR")} ₺` },
          { label: "Genel Ort. Vade", value: `${overallAvg} Gün` },
        ],
        headers: ["Ödeme Cinsi", "İşlem Adedi", "Toplam Tutar (₺)", "Pay (%)", "Ortalama Vade (Gün)"],
        rows: entries.map(([cins, g]) => {
          const share = grandTotal > 0 ? ((g.totalAmount / grandTotal) * 100).toFixed(1) : "0.0";
          const avg = g.totalAmount > 0 ? Math.round(g.weightedDays / g.totalAmount) : 0;
          return [
            cins,
            g.count,
            Math.round(g.totalAmount).toLocaleString("tr-TR"),
            `%${share}`,
            `${avg} gün`,
          ];
        }),
      };
    }

    // 4C. TEKRARLAYAN İŞLER ANALİZ RAPORLARI
    if (slug === "tekrarlayan-isler") {
      const byCustomer = new Map<
        string,
        {
          customerName: string;
          neighborhood: string;
          totalJobs: number;
          activeJobs: number;
          closedJobs: number;
          firstDate: string;
          lastDate: string;
          totalAmount: number;
          remaining: number;
        }
      >();

      for (const s of data.sales) {
        if (!inDateRange(s.saleDate)) continue;
        const key = s.customerName.trim().toLowerCase();
        const cur = byCustomer.get(key) || {
          customerName: s.customerName,
          neighborhood: s.neighborhood || "-",
          totalJobs: 0,
          activeJobs: 0,
          closedJobs: 0,
          firstDate: s.saleDate,
          lastDate: s.saleDate,
          totalAmount: 0,
          remaining: 0,
        };
        cur.totalJobs += 1;
        if (s.closed) cur.closedJobs += 1;
        else cur.activeJobs += 1;
        if (s.saleDate && (!cur.firstDate || s.saleDate < cur.firstDate)) cur.firstDate = s.saleDate;
        if (s.saleDate && (!cur.lastDate || s.saleDate > cur.lastDate)) cur.lastDate = s.saleDate;
        cur.totalAmount += s.totalAmount;
        cur.remaining += Math.max(0, s.totalAmount - s.paidAmount);
        byCustomer.set(key, cur);
      }

      const repeated = Array.from(byCustomer.values())
        .filter((c) => c.totalJobs >= 2)
        .filter(
          (c) =>
            !q ||
            c.customerName.toLowerCase().includes(q) ||
            c.neighborhood.toLowerCase().includes(q)
        )
        .sort((a, b) => b.totalJobs - a.totalJobs || b.totalAmount - a.totalAmount);

      const totalRepeatJobs = repeated.reduce((s, c) => s + c.totalJobs, 0);
      const totalRepeatRev = repeated.reduce((s, c) => s + c.totalAmount, 0);
      const avgPerCustomer = repeated.length > 0 ? (totalRepeatJobs / repeated.length).toFixed(1) : "0";

      return {
        summary: [
          { label: "Tekrarlayan Müşteri", value: String(repeated.length) },
          { label: "Tekrarlayan Toplam İş", value: String(totalRepeatJobs) },
          { label: "Toplam Ciro", value: `${Math.round(totalRepeatRev).toLocaleString("tr-TR")} ₺` },
          { label: "Müşteri Başına Ort. İş", value: avgPerCustomer },
        ],
        headers: ["Müşteri Adı", "Mahalle", "İş Adedi", "Aktif / Kapalı", "İlk İş Tarihi", "Son İş Tarihi", "Toplam Tutar (₺)", "Kalan (₺)"],
        rows: repeated.map((c) => [
          c.customerName,
          c.neighborhood,
          c.totalJobs,
          `${c.activeJobs} / ${c.closedJobs}`,
          formatDateTR(c.firstDate),
          formatDateTR(c.lastDate),
          Math.round(c.totalAmount).toLocaleString("tr-TR"),
          Math.round(c.remaining).toLocaleString("tr-TR"),
        ]),
      };
    }

    // 4D. TAMAMLANAN İŞLERİN ORTALAMA KAPANMA SÜRELERİ
    if (slug === "ortalama-kapanma-sureleri") {
      const closedSales = data.sales
        .filter((s) => s.closed)
        .filter((s) => inDateRange(s.saleDate))
        .filter(
          (s) =>
            !q ||
            s.customerName.toLowerCase().includes(q) ||
            s.saleNo.toLowerCase().includes(q) ||
            (s.ustasi || "").toLowerCase().includes(q)
        );

      const enriched = closedSales.map((s) => {
        const lastStepDate = (s.steps || [])
          .filter((st) => st.tamamlandi && st.tarih)
          .map((st) => st.tarih)
          .sort()
          .pop();
        const closeDate = s.imalatBitis || s.faturaTarihi || lastStepDate || "";
        const duration = diffDays(s.saleDate, closeDate);
        return {
          sale: s,
          closeDate,
          duration: duration !== null && duration >= 0 ? duration : null,
        };
      });

      const validDurations = enriched
        .map((e) => e.duration)
        .filter((d): d is number => d !== null);
      const avgDays =
        validDurations.length > 0
          ? Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length)
          : 0;
      const minDays = validDurations.length > 0 ? Math.min(...validDurations) : 0;
      const maxDays = validDurations.length > 0 ? Math.max(...validDurations) : 0;

      return {
        summary: [
          { label: "Tamamlanan İş", value: String(enriched.length) },
          { label: "Ort. Kapanma Süresi", value: validDurations.length > 0 ? `${avgDays} Gün` : "-" },
          { label: "En Hızlı Kapanış", value: validDurations.length > 0 ? `${minDays} Gün` : "-" },
          { label: "En Uzun Kapanış", value: validDurations.length > 0 ? `${maxDays} Gün` : "-" },
        ],
        headers: ["Satış No", "Müşteri", "Usta", "Başlangıç Tarihi", "Kapanış Tarihi", "Kapanma Süresi", "Tutar (₺)"],
        rows: enriched.map(({ sale: s, closeDate, duration }) => [
          s.saleNo,
          s.customerName,
          s.ustasi || "-",
          formatDateTR(s.saleDate),
          formatDateTR(closeDate),
          duration !== null ? `${duration} gün` : "Tarih girilmemiş",
          Math.round(s.totalAmount).toLocaleString("tr-TR"),
        ]),
      };
    }

    // 4E. KULLANIM RAPORLARI
    if (slug === "kullanim-raporlari") {
      const latestOf = (dates: (string | undefined)[]) =>
        dates.filter(Boolean).sort().pop() || "";

      const moduleRows = [
        {
          modul: "Müşteri Kartları",
          total: data.customers.length,
          active: data.customers.filter((c) => c.aktif !== false).length,
          latest: latestOf(data.customers.map((c) => c.createdAt)),
          note: "Kayıtlı bireysel ve kurumsal müşteriler",
        },
        {
          modul: "Satış / Proje Dosyaları",
          total: data.sales.length,
          active: data.sales.filter((s) => !s.closed).length,
          latest: latestOf(data.sales.map((s) => s.saleDate)),
          note: `${data.sales.filter((s) => s.closed).length} tamamlanmış, ${data.sales.filter((s) => !s.closed).length} aktif`,
        },
        {
          modul: "Stok Kartları",
          total: data.stocks.length,
          active: data.stocks.filter((s) => s.aktif !== false).length,
          latest: latestOf(data.stocks.map((s) => s.sonAlisTarihi)),
          note: `${data.stocks.filter((s) => s.serialTracked).length} seri takipli ürün`,
        },
        {
          modul: "Stok Fişleri",
          total: (data.stockVouchers || []).length,
          active: (data.stockVouchers || []).length,
          latest: latestOf((data.stockVouchers || []).map((v) => v.tarih)),
          note: "Giriş, çıkış, transfer ve iade hareketleri",
        },
        {
          modul: "Hesap Planı (Cari)",
          total: data.accounts.length,
          active: data.accounts.filter((a) => a.aktif !== false).length,
          latest: "",
          note: `${data.accounts.filter((a) => a.type === "Kasa").length} kasa, ${data.accounts.filter((a) => a.type === "Banka").length} banka hesabı`,
        },
        {
          modul: "Muhasebe / Cari Fişleri",
          total: (data.accountVouchers || []).length,
          active: (data.accountVouchers || []).length,
          latest: latestOf((data.accountVouchers || []).map((v) => v.fisTarihi)),
          note: "Tahsilat, ödeme, mahsup, çek/senet fişleri",
        },
        {
          modul: "Firmalar / Tedarikçiler",
          total: (data.companies || []).length,
          active: (data.companies || []).filter((c) => c.aktif !== false).length,
          latest: latestOf((data.companies || []).map((c) => c.createdAt)),
          note: "Tedarikçi ve alt yüklenici firma kayıtları",
        },
        {
          modul: "Sipariş Fişleri",
          total: (data.orders || []).length,
          active: (data.orders || []).length,
          latest: latestOf((data.orders || []).map((o) => o.orderDate)),
          note: "Depo satın alma siparişleri",
        },
        {
          modul: "Kampanyalar",
          total: (data.campaigns || []).length,
          active: (data.campaigns || []).filter((c) => !c.validUntil || c.validUntil >= todayIso).length,
          latest: latestOf((data.campaigns || []).map((c) => c.date)),
          note: "Aktif sezonluk satış kampanyaları",
        },
        {
          modul: "Katalog Tanımları",
          total: (data.catalogs || []).length,
          active: (data.catalogs || []).filter((c) => c.active).length,
          latest: "",
          note: "Sistem parametre ve katalog kayıtları",
        },
      ].filter((r) => !q || r.modul.toLowerCase().includes(q) || r.note.toLowerCase().includes(q));

      const totalRecords = moduleRows.reduce((s, r) => s + r.total, 0);
      return {
        summary: [
          { label: "Toplam Sistem Kaydı", value: totalRecords.toLocaleString("tr-TR") },
          { label: "Aktif Satış", value: String(data.sales.filter((s) => !s.closed).length) },
          { label: "Stok Kartı", value: String(data.stocks.length) },
          { label: "Toplam Fiş (Stok+Cari)", value: String((data.stockVouchers || []).length + (data.accountVouchers || []).length) },
        ],
        headers: ["Modül / Kayıt Türü", "Toplam Kayıt", "Aktif / Açık", "Son İşlem Tarihi", "Açıklama"],
        rows: moduleRows.map((r) => [
          r.modul,
          r.total.toLocaleString("tr-TR"),
          r.active.toLocaleString("tr-TR"),
          formatDateTR(r.latest),
          r.note,
        ]),
      };
    }

    // 4F. USTA İŞ PLANI
    if (slug === "usta-is-plani") {
      const byMaster = new Map<
        string,
        { total: number; active: number; closed: number; amount: number; paid: number }
      >();
      for (const s of data.sales) {
        if (!inDateRange(s.saleDate)) continue;
        const usta = (s.ustasi || "").trim() || "Atanmamış Usta";
        if (q && !usta.toLowerCase().includes(q) && !s.customerName.toLowerCase().includes(q)) continue;
        const cur = byMaster.get(usta) || { total: 0, active: 0, closed: 0, amount: 0, paid: 0 };
        cur.total += 1;
        if (s.closed) cur.closed += 1;
        else cur.active += 1;
        cur.amount += s.totalAmount;
        cur.paid += s.paidAmount;
        byMaster.set(usta, cur);
      }
      const entries = Array.from(byMaster.entries()).sort((a, b) => b[1].active - a[1].active || b[1].total - a[1].total);
      const totalJobs = entries.reduce((s, [, x]) => s + x.total, 0);
      const activeJobs = entries.reduce((s, [, x]) => s + x.active, 0);
      const totalAmount = entries.reduce((s, [, x]) => s + x.amount, 0);

      return {
        summary: [
          { label: "Toplam Usta", value: String(entries.length) },
          { label: "Toplam İş", value: String(totalJobs) },
          { label: "Aktif İş", value: String(activeJobs) },
          { label: "Toplam Ciro", value: `${Math.round(totalAmount).toLocaleString("tr-TR")} ₺` },
        ],
        headers: ["Usta / Ekip", "Toplam İş", "Aktif İş", "Tamamlanan", "Toplam Tutar (₺)", "Tahsil Edilen (₺)", "Kalan (₺)"],
        rows: entries.map(([usta, x]) => [
          usta,
          x.total,
          x.active,
          x.closed,
          Math.round(x.amount).toLocaleString("tr-TR"),
          Math.round(x.paid).toLocaleString("tr-TR"),
          Math.round(x.amount - x.paid).toLocaleString("tr-TR"),
        ]),
      };
    }

    // 4G. GÜNLÜK İŞ TAMAMLAMA LİSTESİ
    if (slug === "gunluk-is-tamamlama") {
      const list = data.sales
        .filter((s) => inDateRange(s.saleDate))
        .filter(
          (s) =>
            !q ||
            s.customerName.toLowerCase().includes(q) ||
            s.saleNo.toLowerCase().includes(q) ||
            (s.ustasi || "").toLowerCase().includes(q)
        );
      const completedCount = list.filter((s) => s.closed).length;
      const rate = list.length > 0 ? Math.round((completedCount / list.length) * 100) : 0;

      return {
        summary: [
          { label: "Toplam İş", value: String(list.length) },
          { label: "Tamamlanan", value: String(completedCount) },
          { label: "Devam Eden", value: String(list.length - completedCount) },
          { label: "Tamamlanma Oranı", value: `%${rate}` },
        ],
        headers: ["Tarih", "Satış No", "Müşteri", "Usta", "Güncel Aşama", "Adım İlerlemesi", "Durum", "Tutar (₺)"],
        rows: list.map((s) => {
          const totalSteps = s.steps?.length || 6;
          const doneSteps = s.steps ? s.steps.filter((st) => st.tamamlandi).length : s.closed ? 6 : 1;
          return [
            formatDateTR(s.saleDate),
            s.saleNo,
            s.customerName,
            s.ustasi || "-",
            s.stageName,
            `${doneSteps} / ${totalSteps}`,
            s.closed ? "Tamamlandı" : "Devam Ediyor",
            Math.round(s.totalAmount).toLocaleString("tr-TR"),
          ];
        }),
      };
    }

    // 4H. SATIŞ ANALİZLERİ & SATIŞ ANALİZ RAPORLARI
    if (slug === "satis-analizleri" || slug === "satis-analiz-raporlari") {
      const groupByStage = slug === "satis-analiz-raporlari";
      const grouped = new Map<
        string,
        { count: number; closed: number; total: number; paid: number }
      >();

      for (const s of data.sales) {
        if (!inDateRange(s.saleDate)) continue;
        const key = groupByStage
          ? s.stageName || "Belirtilmemiş"
          : (s.neighborhood || "").trim() || "Belirtilmemiş Mahalle";
        if (q && !key.toLowerCase().includes(q) && !s.customerName.toLowerCase().includes(q)) continue;
        const cur = grouped.get(key) || { count: 0, closed: 0, total: 0, paid: 0 };
        cur.count += 1;
        if (s.closed) cur.closed += 1;
        cur.total += s.totalAmount;
        cur.paid += s.paidAmount;
        grouped.set(key, cur);
      }

      const entries = Array.from(grouped.entries()).sort((a, b) => b[1].total - a[1].total);
      const totalCount = entries.reduce((s, [, g]) => s + g.count, 0);
      const totalRev = entries.reduce((s, [, g]) => s + g.total, 0);
      const avgSale = totalCount > 0 ? Math.round(totalRev / totalCount) : 0;

      return {
        summary: [
          { label: groupByStage ? "İş Aşaması" : "Mahalle Sayısı", value: String(entries.length) },
          { label: "Toplam Satış", value: String(totalCount) },
          { label: "Toplam Ciro", value: `${Math.round(totalRev).toLocaleString("tr-TR")} ₺` },
          { label: "Ortalama Satış", value: `${avgSale.toLocaleString("tr-TR")} ₺` },
        ],
        headers: [
          groupByStage ? "İş Aşaması" : "Mahalle",
          "Satış Adedi",
          "Kapalı",
          "Toplam Satış (₺)",
          "Tahsil Edilen (₺)",
          "Kalan Alacak (₺)",
          "Tahsilat Oranı",
        ],
        rows: entries.map(([key, g]) => {
          const pct = g.total > 0 ? Math.round((g.paid / g.total) * 100) : 0;
          return [
            key,
            g.count,
            g.closed,
            Math.round(g.total).toLocaleString("tr-TR"),
            Math.round(g.paid).toLocaleString("tr-TR"),
            Math.round(g.total - g.paid).toLocaleString("tr-TR"),
            `%${pct}`,
          ];
        }),
      };
    }

    // 5. DEFAULT: SATIŞ RAPORU
    const list = data.sales.filter(
      (s) =>
        (!q ||
          s.customerName.toLowerCase().includes(q) ||
          s.saleNo.toLowerCase().includes(q) ||
          (s.ustasi || "").toLowerCase().includes(q)) &&
        inDateRange(s.saleDate)
    );
    const tSatis = list.reduce((a, b) => a + b.totalAmount, 0);
    const tOdenen = list.reduce((a, b) => a + b.paidAmount, 0);
    return {
      summary: [
        { label: "Kayıt Sayısı", value: String(list.length) },
        { label: "Toplam Satış", value: `${Math.round(tSatis).toLocaleString("tr-TR")} ₺` },
        { label: "Tahsil Edilen", value: `${Math.round(tOdenen).toLocaleString("tr-TR")} ₺` },
        { label: "Kalan Alacak", value: `${Math.round(tSatis - tOdenen).toLocaleString("tr-TR")} ₺` },
      ],
      headers: ["Satış No", "Tarih", "Müşteri", "Mahalle", "Usta", "İş Adımı", "Tutar (₺)", "Kalan (₺)"],
      rows: list.map((s) => [
        s.saleNo,
        formatDateTR(s.saleDate),
        s.customerName,
        s.neighborhood || "-",
        s.ustasi || "-",
        s.stageName,
        s.totalAmount.toLocaleString("tr-TR"),
        (s.totalAmount - s.paidAmount).toLocaleString("tr-TR"),
      ]),
    };
  }, [data, slug, q, startDate, endDate, todayIso]);

  return (
    <div className="space-y-4">
      {/* Header + Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">{title}</h1>
            <p className="text-xs text-slate-500">
              Boğaziçi Doğalgaz canlı verilerinden oluşturulan dinamik rapor ({report.rows.length} satır)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                exportRowsToCsv(`bogazici-dogalgaz-${slug}`, report.headers, report.rows);
                showToast("Rapor Excel (CSV) olarak indirildi.");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Excel İndir
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-700"
            >
              <Printer className="h-4 w-4" /> Yazdır / PDF
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {report.summary.map((s) => (
            <div key={s.label} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="text-xs font-medium text-slate-500">{s.label}</div>
              <div className="mt-0.5 text-lg font-bold text-slate-900">{s.value}</div>
            </div>
          ))}
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <label htmlFor="report-search" className="mb-1 block text-xs font-semibold text-slate-600">
              Arama
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="report-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rapor içinde ara..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label htmlFor="report-start-date" className="mb-1 block text-xs font-semibold text-slate-600">
              Başlangıç Tarihi
            </label>
            <input
              id="report-start-date"
              type="date"
              aria-label="Başlangıç Tarihi"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="report-end-date" className="mb-1 block text-xs font-semibold text-slate-600">
              Bitiş Tarihi
            </label>
            <input
              id="report-end-date"
              type="date"
              aria-label="Bitiş Tarihi"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Report Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              {report.headers.map((h) => (
                <th key={h} className="border-b border-slate-200 px-4 py-3 whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {report.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(1, report.headers.length)}
                  className="px-4 py-8 text-center text-slate-400"
                >
                  Seçili kriterlere uygun kayıt bulunamadı.
                </td>
              </tr>
            ) : (
              report.rows.slice(0, 150).map((row, idx) => (
                <tr key={idx} className="hover:bg-sky-50/50">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-4 py-2.5 whitespace-nowrap text-slate-700">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
