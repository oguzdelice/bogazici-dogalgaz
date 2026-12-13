"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Landmark, Receipt, Save } from "lucide-react";
import { useGasPro } from "@/components/GasProContext";

function formatDateTR(val?: string | null): string {
  if (!val) return "-";
  const trimmed = val.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return trimmed;
}

export function ChequeCashModule({ slug, title }: { slug: string; title: string }) {
  const { data, refresh, showToast } = useGasPro();
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  // Çek/Senet / Makbuz form state
  const [bordroNo, setBordroNo] = useState("");
  const [tarih, setTarih] = useState(() => new Date().toISOString().slice(0, 10));
  const [vade, setVade] = useState("");
  const [musteriFirma, setMusteriFirma] = useState("");
  const [banka, setBanka] = useState("");
  const [sube, setSube] = useState("");
  const [belgeNo, setBelgeNo] = useState("");
  const [tutar, setTutar] = useState("0");
  const [aciklama, setAciklama] = useState("");

  const vouchers = data?.accountVouchers || [];
  const catalogs = useMemo(() => data?.catalogs || [], [data?.catalogs]);
  const kasaAccounts = (data?.accounts || []).filter((a) => a.type === "Kasa");
  const kasaNet = kasaAccounts.reduce((a, b) => a + (b.debit - b.credit), 0);

  // Hydrate kasa closings from persisted catalogs
  const kasaClosings = useMemo(() => {
    return catalogs
      .filter((c) => c.catalogKey === "kasa_kapanislari")
      .map((c) => {
        let parsed: { netBalance?: number; accountCount?: number; closedAt?: string } = {};
        try {
          parsed = JSON.parse(c.description);
        } catch {
          // Ignore malformed description
        }
        return {
          id: c.id,
          date: c.name,
          netBalance: parsed.netBalance ?? 0,
          accountCount: parsed.accountCount ?? 0,
          closedAt: parsed.closedAt || c.name,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [catalogs]);

  const isSelectedDateClosed = kasaClosings.some((k) => k.date === tarih);

  const closeKasaDay = async () => {
    setBusy(true);
    try {
      const existing = catalogs.find(
        (c) => c.catalogKey === "kasa_kapanislari" && c.name === tarih
      );
      const description = JSON.stringify({
        netBalance: Math.round(kasaNet),
        accountCount: kasaAccounts.length,
        closedAt: todayIso,
      });

      const res = await fetch("/api/gaspro/catalogs", {
        method: existing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          existing
            ? { id: existing.id, name: tarih, description, active: true }
            : { catalogKey: "kasa_kapanislari", name: tarih, description, active: true }
        ),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Kasa kapanışı kaydedilemedi.");
      }

      await refresh();
      showToast(`${formatDateTR(tarih)} tarihli kasa kapanışı onaylandı ve kaydedildi.`);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Kasa kapanışı kaydedilirken hata oluştu."
      );
    } finally {
      setBusy(false);
    }
  };

  const saveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/gaspro/accountVouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fisTuru: title.split(" / ").pop() || title,
          fisNo: bordroNo || `CS-${Date.now().toString().slice(-5)}`,
          fisTarihi: tarih,
          makbuzNo: belgeNo,
          musteriAdi: musteriFirma,
          banka,
          senetSubesi: sube,
          vade,
          odemeCinsi: slug.includes("cek") ? "Çek / Senet" : "Nakit / Makbuz",
          tutar: Number(tutar) || 0,
          kdvTutari: 0,
          toplamTutar: Number(tutar) || 0,
          aciklama,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Belge kaydedilemedi.");
      }
      setBordroNo("");
      setMusteriFirma("");
      setBelgeNo("");
      setTutar("0");
      setAciklama("");
      await refresh();
      showToast(`${title} kaydedildi.`);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Belge kaydedilirken hata oluştu."
      );
    } finally {
      setBusy(false);
    }
  };

  // 1. GÜNLÜK KASA KAPATMA
  if (slug === "gunluk-kasa-kapatma") {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Landmark className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-lg font-bold text-slate-900">Günlük Kasa Kapatma</h1>
                <p className="text-xs text-slate-500">Kasa hesaplarının gün sonu mutabakatı ve kilitleme işlemi</p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={closeKasaDay}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />{" "}
              {busy ? "Kaydediliyor..." : isSelectedDateClosed ? "Kapanışı Güncelle" : "Günü Kapat"}
            </button>
          </div>

          {isSelectedDateClosed && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              {formatDateTR(tarih)} tarihli kasa kapanışı kalıcı olarak kaydedildi.
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Kasa Hesabı Adedi</div>
              <div className="text-xl font-bold text-slate-900">{kasaAccounts.length}</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Net Kasa Bakiyesi</div>
              <div className="text-xl font-bold text-emerald-700">{Math.round(kasaNet).toLocaleString("tr-TR")} ₺</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <label htmlFor="kasa-close-date" className="block text-xs text-slate-500">
                Kapanış Tarihi
              </label>
              <input
                id="kasa-close-date"
                type="date"
                value={tarih}
                onChange={(e) => setTarih(e.target.value)}
                className="mt-1 h-8 rounded-lg border border-slate-200 bg-white px-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kapanış Tarihi</th>
                <th className="px-4 py-3">Kasa Sayısı</th>
                <th className="px-4 py-3 text-right">Kapanış Bakiyesi (₺)</th>
                <th className="px-4 py-3">İşlem Tarihi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {kasaClosings.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                    Henüz kaydedilmiş kasa kapanışı yok.
                  </td>
                </tr>
              ) : (
                kasaClosings.map((k) => (
                  <tr key={k.id} className="hover:bg-sky-50/50">
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{formatDateTR(k.date)}</td>
                    <td className="px-4 py-2.5">{k.accountCount}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                      {Math.round(k.netBalance).toLocaleString("tr-TR")}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{formatDateTR(k.closedAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 3. ÇEK/SENET (Bordro, Liste, Ciro, İade, Takip) & ÖDENDİ MAKBUZU
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <Receipt className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-slate-900">{title}</h1>
            <p className="text-xs text-slate-500">Boğaziçi Doğalgaz çek, senet ve makbuz işlem formu</p>
          </div>
        </div>

        <form onSubmit={saveDocument} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Bordro / Makbuz No</label>
            <input value={bordroNo} onChange={(e) => setBordroNo(e.target.value)} placeholder="Otomatik" className="h-9 w-full rounded-lg border border-slate-200 px-3" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">İşlem Tarihi</label>
            <input type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Vade Tarihi</label>
            <input type="date" value={vade} onChange={(e) => setVade(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Tutar (₺) *</label>
            <input required type="number" value={tutar} onChange={(e) => setTutar(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3 font-bold" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Müşteri / Firma *</label>
            <input required value={musteriFirma} onChange={(e) => setMusteriFirma(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Banka</label>
            <input value={banka} onChange={(e) => setBanka(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Şube / Belge No</label>
            <div className="grid grid-cols-2 gap-1.5">
              <input value={sube} onChange={(e) => setSube(e.target.value)} placeholder="Şube" className="h-9 rounded-lg border border-slate-200 px-2" />
              <input value={belgeNo} onChange={(e) => setBelgeNo(e.target.value)} placeholder="Belge No" className="h-9 rounded-lg border border-slate-200 px-2" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Açıklama</label>
            <input value={aciklama} onChange={(e) => setAciklama(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
          </div>
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end pt-1">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" /> {busy ? "Kaydediliyor..." : "Kaydet"}
            </button>
          </div>
        </form>
      </div>

      {/* Recent Vouchers / Bordro List */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 whitespace-nowrap">Fiş / Bordro No</th>
              <th className="px-4 py-3 whitespace-nowrap">Tarih</th>
              <th className="px-4 py-3 whitespace-nowrap">İşlem Türü</th>
              <th className="px-4 py-3 whitespace-nowrap">Müşteri / Firma</th>
              <th className="px-4 py-3 whitespace-nowrap">Açıklama</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">Tutar (₺)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {vouchers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                  Kayıtlı fiş veya bordro bulunamadı.
                </td>
              </tr>
            ) : (
              vouchers.slice(0, 40).map((v) => (
                <tr key={v.id} className="hover:bg-sky-50/50">
                  <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{v.fisNo}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTR(v.fisTarihi)}</td>
                  <td className="px-4 py-2.5 font-semibold text-sky-800 whitespace-nowrap">{v.fisTuru}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{v.musteriAdi || v.firmaAdi || "-"}</td>
                  <td className="px-4 py-2.5 text-slate-600">{v.aciklama || "-"}</td>
                  <td className="px-4 py-2.5 text-right font-bold whitespace-nowrap">
                    {v.toplamTutar.toLocaleString("tr-TR")}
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
