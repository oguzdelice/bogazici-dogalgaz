"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plus, Save, Trash2 } from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import type { Customer, Sale } from "@/types/gaspro";

type MainTab = "bilgiler" | "adresler" | "satislar" | "cari";

type SaleSubTab =
  | "satis_bilgileri"
  | "odeme"
  | "yapilacak_isler"
  | "ozel_hukumler"
  | "malzemeler"
  | "masraflar"
  | "prosedur"
  | "tekrarlayan";

const PAGE_SIZE = 50;

const EMPTY_CUSTOMER: Omit<Customer, "id" | "createdAt"> = {
  code: "",
  fullName: "",
  aktif: true,
  tuketiciKlupNo: "",
  satici: "Yönetici",
  firmaUnvan: "",
  altBayi: "",
  pozisyonu: "",
  source: "Referans",
  musteriTipi: "Bireysel",
  grupMusteri: "",
  phone: "",
  phone2: "",
  isTel: "",
  mobile: "",
  fax: "",
  email: "",
  web: "",
  tcKimlikNo: "",
  babaAdi: "",
  anneAdi: "",
  dogumYeri: "",
  dogumTarihi: "",
  cinsiyeti: "",
  medeniHali: "",
  evlilikTarihi: "",
  cocukSayisi: "",
  meslegi: "",
  egitimDurumu: "",
  referans: "",
  hatirli: false,
  riskType: "Normal",
  vergiDairesi: "",
  vergiNo: "",
  aboneNo: "",
  aboneDaireNo: "",
  semt: "",
  neighborhood: "",
  street: "",
  avenue: "",
  siteName: "",
  apartment: "",
  kapiNo: "",
  daireNo: "",
  postaKodu: "",
  ilce: "Merkez",
  il: "Sivas",
  ulke: "Türkiye",
  address: "",
  notes: "",
};

function formatDateTR(val?: string): string {
  if (!val) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return val;
}

function nextCustomerCode(codes: string[]): string {
  let maxNum = 0;
  for (const code of codes) {
    const match = /(\d+)$/.exec(code || "");
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `M-2026-${String(maxNum + 1).padStart(3, "0")}`;
}

function MusterilerContent() {
  const searchParams = useSearchParams();
  const yeniParam = searchParams.get("yeni");
  const idParam = searchParams.get("id");

  const { data, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();
  const customers = useMemo(() => data?.customers || [], [data?.customers]);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<Omit<Customer, "id" | "createdAt">>(EMPTY_CUSTOMER);
  const [activeTab, setActiveTab] = useState<MainTab>("bilgiler");
  const [saleSubTab, setSaleSubTab] = useState<SaleSubTab>("satis_bilgileri");
  const [selectedSaleId, setSelectedSaleId] = useState<number | null>(null);
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [isNewMode, setIsNewMode] = useState(yeniParam === "1");
  const [autoSelected, setAutoSelected] = useState(false);

  const loadCustomerToForm = (c: Customer) => {
    setSelectedId(c.id);
    setIsNewMode(false);
    setAutoSelected(true);
    setForm({
      ...EMPTY_CUSTOMER,
      ...c,
    });
  };

  // Sync URL query params & initial selection without setState-in-effect
  const urlKey = `${yeniParam ?? ""}|${idParam ?? ""}`;
  const [prevUrlKey, setPrevUrlKey] = useState(urlKey);
  if (prevUrlKey !== urlKey) {
    setPrevUrlKey(urlKey);
    if (yeniParam === "1") {
      setSelectedId(null);
      setIsNewMode(true);
      setAutoSelected(true);
      setForm(EMPTY_CUSTOMER);
      setActiveTab("bilgiler");
    } else if (idParam && customers.length > 0) {
      const found = customers.find((c) => c.id === Number(idParam));
      if (found) {
        setSelectedId(found.id);
        setIsNewMode(false);
        setAutoSelected(true);
        setForm({ ...EMPTY_CUSTOMER, ...found });
      }
    } else if (!idParam) {
      setIsNewMode(false);
    }
  }

  if (!autoSelected && !isNewMode && customers.length > 0) {
    const target = idParam ? customers.find((c) => c.id === Number(idParam)) || customers[0] : customers[0];
    setAutoSelected(true);
    setSelectedId(target.id);
    setForm({ ...EMPTY_CUSTOMER, ...target });
  }

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.aboneNo.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q)
    );
  }, [customers, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedCustomers = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  );

  const customerSales: Sale[] = useMemo(
    () => (data?.sales || []).filter((s) => selectedId !== null && s.customerId === selectedId),
    [data?.sales, selectedId]
  );

  const activeSale =
    customerSales.find((s) => s.id === selectedSaleId) || customerSales[0] || null;

  const customerAccounts = useMemo(() => {
    const q = form.fullName.trim().toLowerCase();
    if (selectedId === null || !q) return [];
    return (data?.accounts || []).filter((a) => a.name.toLowerCase().includes(q));
  }, [data?.accounts, selectedId, form.fullName]);

  const saveCustomer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!form.fullName.trim()) {
      showToast("Adı Soyadı alanı zorunludur.");
      return;
    }
    const composedAddress =
      form.address ||
      [
        form.neighborhood,
        form.avenue,
        form.street,
        form.siteName,
        form.apartment,
        form.kapiNo ? `No:${form.kapiNo}` : "",
        form.daireNo ? `D:${form.daireNo}` : "",
      ]
        .filter(Boolean)
        .join(" ");

    const payload = {
      ...form,
      code: form.code.trim() || nextCustomerCode(customers.map((c) => c.code)),
      address: composedAddress,
    };

    try {
      const res = await fetch("/api/gaspro/customers", {
        method: selectedId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(selectedId ? { id: selectedId, ...payload } : payload),
      });
      if (!res.ok) throw new Error("Müşteri kaydedilemedi");
      const json = await res.json();
      await refresh();
      if (json.item) {
        setSelectedId(json.item.id);
        setIsNewMode(false);
        setAutoSelected(true);
      }
      showToast(selectedId ? "Müşteri kartı güncellendi." : "Yeni müşteri kartı kaydedildi.");
    } catch {
      showToast("Müşteri kartı kaydedilirken bir hata oluştu.");
    }
  };

  const deleteCustomer = () => {
    if (!selectedId) return;
    const targetId = selectedId;
    const targetName = form.fullName || `#${targetId}`;
    confirmDelete(
      `"${targetName}" müşteri kartını silmek istediğinize emin misiniz?`,
      async () => {
        try {
          const res = await fetch(`/api/gaspro/customers?id=${targetId}`, { method: "DELETE" });
          if (!res.ok) throw new Error("Müşteri silinemedi");
          await refresh();
          setSelectedId(null);
          setForm(EMPTY_CUSTOMER);
          showToast("Müşteri kartı silindi.");
        } catch {
          showToast("Müşteri kartı silinirken bir hata oluştu.");
        }
      }
    );
  };

  const navigateRecord = (dir: "first" | "prev" | "next" | "last") => {
    if (customers.length === 0) return;
    const idx = customers.findIndex((c) => c.id === selectedId);
    let nextIdx = 0;
    if (dir === "first") nextIdx = 0;
    else if (dir === "last") nextIdx = customers.length - 1;
    else if (dir === "prev") nextIdx = idx > 0 ? idx - 1 : 0;
    else if (dir === "next") nextIdx = idx < customers.length - 1 ? idx + 1 : customers.length - 1;
    loadCustomerToForm(customers[nextIdx]);
  };

  useEffect(() => {
    registerHandlers({
      onNew: () => {
        setSelectedId(null);
        setIsNewMode(true);
        setAutoSelected(true);
        setForm(EMPTY_CUSTOMER);
        setActiveTab("bilgiler");
      },
      onSave: () => saveCustomer(),
      onCancel: () => {
        if (customers.length > 0) loadCustomerToForm(customers[0]);
      },
      onDelete: () => deleteCustomer(),
      onFirst: () => navigateRecord("first"),
      onPrev: () => navigateRecord("prev"),
      onNext: () => navigateRecord("next"),
      onLast: () => navigateRecord("last"),
      onExportCsv: () => {
        exportRowsToCsv(
          "bogazici-dogalgaz-musteriler",
          ["Kod", "Adı Soyadı", "Kulüp No", "Cep Tel", "Abone No", "Mahalle", "T.C. Kimlik No", "Vergi No"],
          filtered.map((c) => [
            c.code,
            c.fullName,
            c.tuketiciKlupNo || "",
            c.mobile,
            c.aboneNo,
            c.neighborhood,
            c.tcKimlikNo || "",
            c.vergiNo || "",
          ])
        );
        showToast("Müşteri listesi Excel (CSV) olarak indirildi.");
      },
    });
    return () => registerHandlers({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, form, customers.length, filtered.length]);

  return (
    <div className="space-y-3">
      <div className="rounded border border-slate-300 bg-white px-3 py-2">
        <h1 className="text-sm font-bold text-[#1b3a5c]">Müşteri Kartları</h1>
        <p className="text-[11px] text-slate-500">
          Toplam {customers.length} müşteri kaydı • Müşteri bilgileri, adres, satış ve cari hesap takibi
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        {/* Left Mini Customer Selector */}
        <div className="xl:col-span-3 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden flex flex-col max-h-[82vh]">
          <div className="border-b border-slate-200 bg-sky-50/70 px-4 py-3 text-sm font-bold text-sky-900 flex items-center justify-between">
            <span>Müşteri Listesi ({filtered.length})</span>
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setIsNewMode(true);
                setAutoSelected(true);
                setForm(EMPTY_CUSTOMER);
                setActiveTab("bilgiler");
              }}
              aria-label="Yeni müşteri oluştur"
              className="flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Plus className="h-3.5 w-3.5" /> Yeni
            </button>
          </div>
          <div className="border-b border-slate-200 p-2">
            <input
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Ad, kod, tel, abone ara..."
              className="h-9 w-full rounded border border-slate-300 px-2.5 text-xs"
            />
          </div>
          <div className="divide-y divide-slate-100 overflow-y-auto text-xs flex-1">
            {paginatedCustomers.length === 0 ? (
              <div className="p-4 text-center text-slate-400">
                Arama kriterine uygun müşteri bulunamadı.
              </div>
            ) : (
              paginatedCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => loadCustomerToForm(c)}
                  className={`w-full px-2.5 py-2 text-left transition-colors ${
                    selectedId === c.id
                      ? "bg-sky-50 border-l-4 border-l-sky-600"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="font-semibold text-slate-900">{c.fullName}</div>
                  <div className="flex justify-between text-[10.5px] text-slate-500">
                    <span className="font-mono">{c.code}</span>
                    <span>{c.mobile || c.phone}</span>
                  </div>
                </button>
              ))
            )}
          </div>
          {filtered.length > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
              <span>
                {currentPage} / {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 font-medium hover:bg-slate-100 disabled:opacity-50"
                >
                  Önceki
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 font-medium hover:bg-slate-100 disabled:opacity-50"
                >
                  Sonraki
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Customer Form */}
        <div className="xl:col-span-9 space-y-2.5">
          {/* Top Customer Header Strip */}
          <div className="rounded border border-slate-300 bg-white p-2.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-600">Adı Soyadı:</span>
                  <input
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Müşteri Adı Soyadı"
                    className="h-9 w-48 rounded border border-slate-300 px-2.5 font-semibold text-slate-900"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-600">Tüketici Kulüp No:</span>
                  <input
                    value={form.tuketiciKlupNo || ""}
                    onChange={(e) => setForm({ ...form, tuketiciKlupNo: e.target.value })}
                    className="h-9 w-28 rounded border border-slate-300 px-2.5"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-600">Müşteri Kodu:</span>
                  <input
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="Otomatik"
                    className="h-9 w-28 rounded border border-slate-300 px-2.5 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => saveCustomer()}
                  aria-label="Müşteri kartını kaydet"
                  className="flex h-9 items-center gap-1 rounded bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <Save className="h-3.5 w-3.5" /> Kaydet
                </button>
                {selectedId && (
                  <button
                    type="button"
                    onClick={deleteCustomer}
                    aria-label="Müşteri kartını sil"
                    className="flex h-9 items-center gap-1 rounded border border-rose-300 px-2.5 text-xs text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Sil
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Main Customer Tabs */}
          <div className="rounded border border-slate-300 bg-white overflow-hidden">
            <div className="flex flex-wrap border-b border-slate-300 bg-slate-100 text-xs font-semibold">
              {(
                [
                  ["bilgiler", "Müşteri Bilgileri"],
                  ["adresler", "Adresler"],
                  ["satislar", `Satışlar (${customerSales.length})`],
                  ["cari", "Cari Hesap"],
                ] as [MainTab, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`px-3 py-2 border-r border-slate-200 transition-colors ${
                    activeTab === key
                      ? "bg-white text-[#1b3a5c] border-t-2 border-t-sky-600"
                      : "text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-3 text-xs">
              {/* TAB 1: MÜŞTERİ BİLGİLERİ */}
              {activeTab === "bilgiler" && (
                <form onSubmit={saveCustomer} className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
                  {/* Left Column */}
                  <div className="space-y-2">
                    <Row label="ID / Durum">
                      <div className="flex items-center gap-3">
                        <input
                          disabled
                          value={selectedId ?? "Yeni"}
                          className="h-9 w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-slate-500"
                        />
                        <label className="flex items-center gap-1.5 font-medium">
                          <input
                            type="checkbox"
                            checked={form.aktif !== false}
                            onChange={(e) => setForm({ ...form, aktif: e.target.checked })}
                          />
                          Aktif
                        </label>
                        <label className="flex items-center gap-1.5 font-medium">
                          <input
                            type="checkbox"
                            checked={Boolean(form.hatirli)}
                            onChange={(e) => setForm({ ...form, hatirli: e.target.checked })}
                          />
                          Hatırlı
                        </label>
                      </div>
                    </Row>
                    <Row label="Firma Ünvanı">
                      <Input val={form.firmaUnvan} set={(v) => setForm({ ...form, firmaUnvan: v })} />
                    </Row>
                    <Row label="Pozisyonu">
                      <Input val={form.pozisyonu} set={(v) => setForm({ ...form, pozisyonu: v })} />
                    </Row>
                    <Row label="İş Tel">
                      <Input val={form.isTel} set={(v) => setForm({ ...form, isTel: v })} />
                    </Row>
                    <Row label="Cep Tel">
                      <Input val={form.mobile} set={(v) => setForm({ ...form, mobile: v })} />
                    </Row>
                    <Row label="T.C. Kimlik No">
                      <Input val={form.tcKimlikNo} set={(v) => setForm({ ...form, tcKimlikNo: v })} />
                    </Row>
                    <Row label="Referans">
                      <Input val={form.referans} set={(v) => setForm({ ...form, referans: v })} />
                    </Row>
                    <Row label="Risk">
                      <select
                        value={form.riskType}
                        onChange={(e) => setForm({ ...form, riskType: e.target.value })}
                        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 text-sm text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                      >
                        <option>Normal</option>
                        <option>Takipli</option>
                        <option>Riskli</option>
                        <option>Kara Liste</option>
                      </select>
                    </Row>
                    <Row label="Vergi Dairesi">
                      <Input val={form.vergiDairesi} set={(v) => setForm({ ...form, vergiDairesi: v })} />
                    </Row>
                    <Row label="Vergi No">
                      <Input val={form.vergiNo} set={(v) => setForm({ ...form, vergiNo: v })} />
                    </Row>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-2">
                    <Row label="Satıcı">
                      <Input val={form.satici} set={(v) => setForm({ ...form, satici: v })} />
                    </Row>
                    <Row label="Alt Bayi">
                      <Input val={form.altBayi} set={(v) => setForm({ ...form, altBayi: v })} />
                    </Row>
                    <Row label="Geldiği Kaynak">
                      <select
                        value={form.source}
                        onChange={(e) => setForm({ ...form, source: e.target.value })}
                        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 text-sm text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                      >
                        <option>Referans</option>
                        <option>Web / Telefon</option>
                        <option>Saha Ekibi</option>
                        <option>Tabela / Mağaza</option>
                      </select>
                    </Row>
                    <Row label="Müşteri Tipi">
                      <div className="flex items-center gap-3 pt-1">
                        {(["Bireysel", "Apartman", "Site"] as const).map((t) => (
                          <label key={t} className="flex items-center gap-1">
                            <input
                              type="radio"
                              name="musteriTipi"
                              checked={(form.musteriTipi || "Bireysel") === t}
                              onChange={() => setForm({ ...form, musteriTipi: t })}
                            />
                            {t}
                          </label>
                        ))}
                      </div>
                    </Row>
                    <Row label="Grup Müşteri">
                      <Input val={form.grupMusteri} set={(v) => setForm({ ...form, grupMusteri: v })} />
                    </Row>
                  </div>

                  {/* Full-width Notes */}
                  <div className="md:col-span-2 pt-1">
                    <label className="mb-1 block font-semibold text-slate-600">Açıklamalar</label>
                    <textarea
                      rows={2}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </form>
              )}

              {/* TAB 2: ADRESLER */}
              {activeTab === "adresler" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    <Row label="Abone No">
                      <Input val={form.aboneNo} set={(v) => setForm({ ...form, aboneNo: v })} />
                    </Row>
                    <Row label="Abone Daire No">
                      <Input val={form.aboneDaireNo} set={(v) => setForm({ ...form, aboneDaireNo: v })} />
                    </Row>
                    <Row label="Semt">
                      <Input val={form.semt} set={(v) => setForm({ ...form, semt: v })} />
                    </Row>
                    <Row label="Mahalle">
                      <Input val={form.neighborhood} set={(v) => setForm({ ...form, neighborhood: v })} />
                    </Row>
                    <Row label="Cadde">
                      <Input val={form.avenue} set={(v) => setForm({ ...form, avenue: v })} />
                    </Row>
                    <Row label="Sokak">
                      <Input val={form.street} set={(v) => setForm({ ...form, street: v })} />
                    </Row>
                    <Row label="Site">
                      <Input val={form.siteName} set={(v) => setForm({ ...form, siteName: v })} />
                    </Row>
                    <Row label="Apartman">
                      <Input val={form.apartment} set={(v) => setForm({ ...form, apartment: v })} />
                    </Row>
                    <Row label="Kapı No">
                      <Input val={form.kapiNo} set={(v) => setForm({ ...form, kapiNo: v })} />
                    </Row>
                    <Row label="Daire No">
                      <Input val={form.daireNo} set={(v) => setForm({ ...form, daireNo: v })} />
                    </Row>
                    <Row label="Posta Kodu">
                      <Input val={form.postaKodu} set={(v) => setForm({ ...form, postaKodu: v })} />
                    </Row>
                    <Row label="İlçe">
                      <Input val={form.ilce} set={(v) => setForm({ ...form, ilce: v })} />
                    </Row>
                    <Row label="İl">
                      <Input val={form.il} set={(v) => setForm({ ...form, il: v })} />
                    </Row>
                    <Row label="Ülke">
                      <Input val={form.ulke} set={(v) => setForm({ ...form, ulke: v })} />
                    </Row>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">Açık Adres</label>
                    <input
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 text-sm text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* TAB 3: SATIŞLAR */}
              {activeTab === "satislar" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 border border-slate-200 p-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-700">Yapılan Satışlar:</span>
                      <select
                        value={activeSale?.id || ""}
                        onChange={(e) => setSelectedSaleId(Number(e.target.value))}
                        className="h-9 rounded border border-slate-300 bg-white px-2.5 text-xs"
                      >
                        {customerSales.length === 0 ? (
                          <option value="">Satış kaydı yok</option>
                        ) : (
                          customerSales.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.saleNo} — {s.saleCode} ({s.stageName})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <Link
                      href="/satislar?yeni=1"
                      className="flex h-9 items-center rounded bg-sky-600 px-3 text-white font-medium hover:bg-sky-700"
                    >
                      + Yeni Satış
                    </Link>
                  </div>

                  {/* 8 Sale Sub-Tabs */}
                  <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-1.5 text-[11.5px] font-medium">
                    {(
                      [
                        ["satis_bilgileri", "Satış Bilgileri"],
                        ["odeme", "Ödeme Bilgileri"],
                        ["yapilacak_isler", "Yapılacak İşler"],
                        ["ozel_hukumler", "Özel Hükümler"],
                        ["malzemeler", "Malzemeler"],
                        ["masraflar", "Masraflar"],
                        ["prosedur", "Prosedür"],
                        ["tekrarlayan", "Tekrarlayan İşler"],
                      ] as [SaleSubTab, string][]
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setSaleSubTab(k)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          saleSubTab === k
                            ? "bg-sky-600 text-white shadow-xs"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {!activeSale ? (
                    <div className="p-4 text-center text-slate-400">
                      Bu müşteriye ait satış kaydı bulunmamaktadır.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                      <div className="lg:col-span-8 space-y-2 rounded border border-slate-200 p-2.5">
                        {saleSubTab === "satis_bilgileri" && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <InfoPair label="Satış No" val={activeSale.saleNo} />
                            <InfoPair label="Satış Kodu" val={activeSale.saleCode} />
                            <InfoPair label="Satışı Yapan" val={activeSale.salesperson} />
                            <InfoPair label="Anlaşma Tarihi" val={formatDateTR(activeSale.anlasmaTarihi || activeSale.saleDate)} />
                            <InfoPair label="SİDAŞ Proje Kodu" val={activeSale.igdasProjectCode || "-"} />
                            <InfoPair label="Cihaz Seri No" val={activeSale.deviceSerialNo || "-"} />
                            <InfoPair label="Aktif İş Adımı" val={activeSale.stageName} />
                            <InfoPair label="Sayaç Tipi" val={activeSale.meterType || "G4"} />
                          </div>
                        )}

                        {saleSubTab === "odeme" && (
                          <div className="space-y-2">
                            <div className="font-semibold text-[#1b3a5c]">
                              Ödeme Bilgileri — {activeSale.saleNo}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <InfoPair label="Ödeme Şekli" val={activeSale.odemeSekli || "-"} />
                              <InfoPair label="Kabul Ödeme Türü" val={activeSale.kabulOdemeSekli || "Peşin"} />
                              <InfoPair label="Toplam Tutar" val={`${activeSale.totalAmount.toLocaleString("tr-TR")} ₺`} />
                              <InfoPair label="Ödenen Tutar" val={`${activeSale.paidAmount.toLocaleString("tr-TR")} ₺`} />
                              <InfoPair
                                label="Kalan Bakiye"
                                val={`${(activeSale.totalAmount - activeSale.paidAmount).toLocaleString("tr-TR")} ₺`}
                              />
                              <InfoPair label="Taksit Sayısı" val={String(activeSale.taksitSayisi || 1)} />
                            </div>
                            {activeSale.payments && activeSale.payments.length > 0 ? (
                              <div className="overflow-x-auto">
                                <table className="w-full border-collapse border border-slate-200 text-xs">
                                  <thead className="bg-slate-50">
                                    <tr>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Vade</th>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Ödeme Cinsi</th>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Belge No</th>
                                      <th className="border border-slate-200 px-2 py-1 text-right">Tutar</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {activeSale.payments.map((p) => (
                                      <tr key={p.id}>
                                        <td className="border border-slate-200 px-2 py-1">{formatDateTR(p.vade)}</td>
                                        <td className="border border-slate-200 px-2 py-1">{p.cins || "-"}</td>
                                        <td className="border border-slate-200 px-2 py-1 font-mono">{p.belgeNo || "-"}</td>
                                        <td className="border border-slate-200 px-2 py-1 text-right font-semibold">
                                          {p.tutar.toLocaleString("tr-TR")} ₺
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="text-slate-500">Bu satış için henüz ödeme planı satırı girilmemiştir.</p>
                            )}
                          </div>
                        )}

                        {saleSubTab === "yapilacak_isler" && (
                          <div className="space-y-2">
                            <div className="font-semibold text-[#1b3a5c]">
                              Yapılacak İşler — {activeSale.saleNo}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <InfoPair label="İş Tanımı" val={activeSale.satisIsAdi || "-"} />
                              <InfoPair label="Sorumlu Usta / Ekip" val={activeSale.ustasi || "-"} />
                              <InfoPair label="İmalat Başlangıç" val={formatDateTR(activeSale.imalatBaslangic)} />
                              <InfoPair label="İmalat Bitiş" val={formatDateTR(activeSale.imalatBitis)} />
                            </div>
                            {activeSale.steps && activeSale.steps.length > 0 ? (
                              <div className="overflow-x-auto">
                                <table className="w-full border-collapse border border-slate-200 text-xs">
                                  <thead className="bg-slate-50">
                                    <tr>
                                      <th className="border border-slate-200 px-2 py-1 text-left">İş Adımı</th>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Sorumlu</th>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Termin</th>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Durum</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {activeSale.steps.map((st) => (
                                      <tr key={st.id}>
                                        <td className="border border-slate-200 px-2 py-1 font-medium">{st.isTanimi}</td>
                                        <td className="border border-slate-200 px-2 py-1">{st.isiYapan || st.sorumluBolum || "-"}</td>
                                        <td className="border border-slate-200 px-2 py-1">{formatDateTR(st.terminTarihi)}</td>
                                        <td className="border border-slate-200 px-2 py-1">
                                          {st.tamamlandi ? "Tamamlandı" : "Devam Ediyor"}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="text-slate-500">Bu satış için ek iş adımı kaydı bulunmamaktadır.</p>
                            )}
                          </div>
                        )}

                        {saleSubTab === "ozel_hukumler" && (
                          <div className="space-y-2">
                            <div className="font-semibold text-[#1b3a5c]">
                              Özel Hükümler — {activeSale.saleNo}
                            </div>
                            {activeSale.notes ? (
                              <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-slate-700 whitespace-pre-wrap">
                                {activeSale.notes}
                              </div>
                            ) : (
                              <p className="text-slate-500">Bu satış için özel hüküm veya sözleşme notu girilmemiştir.</p>
                            )}
                          </div>
                        )}

                        {saleSubTab === "malzemeler" && (
                          <div className="space-y-2">
                            <div className="font-semibold text-[#1b3a5c]">
                              Malzemeler — {activeSale.saleNo}
                            </div>
                            {activeSale.materials && activeSale.materials.length > 0 ? (
                              <div className="overflow-x-auto">
                                <table className="w-full border-collapse border border-slate-200 text-xs">
                                  <thead className="bg-slate-50">
                                    <tr>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Stok Kodu</th>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Malzeme Adı</th>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Miktar</th>
                                      <th className="border border-slate-200 px-2 py-1 text-left">Seri No</th>
                                      <th className="border border-slate-200 px-2 py-1 text-right">Tutar</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {activeSale.materials.map((m) => (
                                      <tr key={m.id}>
                                        <td className="border border-slate-200 px-2 py-1 font-mono">{m.stokKodu}</td>
                                        <td className="border border-slate-200 px-2 py-1 font-medium">{m.adi}</td>
                                        <td className="border border-slate-200 px-2 py-1">{m.miktar}</td>
                                        <td className="border border-slate-200 px-2 py-1 font-mono">{m.seriNo || "-"}</td>
                                        <td className="border border-slate-200 px-2 py-1 text-right font-semibold">
                                          {m.tutari.toLocaleString("tr-TR")} ₺
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="text-slate-500">Bu satışa henüz malzeme kalemi eklenmemiştir.</p>
                            )}
                          </div>
                        )}

                        {saleSubTab === "masraflar" && (
                          <div className="space-y-2">
                            <div className="font-semibold text-[#1b3a5c]">
                              Masraflar — {activeSale.saleNo}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <InfoPair label="Mal Maliyeti" val={`${(activeSale.malMaliyeti || 0).toLocaleString("tr-TR")} ₺`} />
                              <InfoPair label="Dahili Satış Giderleri" val={`${(activeSale.dahiliGider || 0).toLocaleString("tr-TR")} ₺`} />
                              <InfoPair label="Harici Satış Giderleri" val={`${(activeSale.hariciGider || 0).toLocaleString("tr-TR")} ₺`} />
                              <InfoPair label="Vade Farkı" val={`${(activeSale.vadeFarki || 0).toLocaleString("tr-TR")} ₺`} />
                            </div>
                          </div>
                        )}

                        {saleSubTab === "prosedur" && (
                          <div className="space-y-2">
                            <div className="font-semibold text-[#1b3a5c]">
                              SİDAŞ Prosedür Bilgileri — {activeSale.saleNo}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <InfoPair label="Aktif İş Adımı" val={activeSale.stageName} />
                              <InfoPair label="SİDAŞ Proje Kodu" val={activeSale.igdasProjectCode || "-"} />
                              <InfoPair label="Abone No / Daire" val={[activeSale.aboneNo, activeSale.aboneDaireNo].filter(Boolean).join(" / ") || "-"} />
                              <InfoPair label="Sayaç Tipi" val={activeSale.meterType || "G4"} />
                              <InfoPair label="Cihaz Seri No" val={activeSale.deviceSerialNo || "-"} />
                              <InfoPair label="Sözleşme Koçan No" val={activeSale.sozlesmeKocanNo || "-"} />
                            </div>
                          </div>
                        )}

                        {saleSubTab === "tekrarlayan" && (
                          <div className="space-y-2">
                            <div className="font-semibold text-[#1b3a5c]">
                              Tekrarlayan İşler — {activeSale.saleNo}
                            </div>
                            <p className="text-slate-500">
                              Bu satışa ait tekrarlayan iş kaydı bulunmamaktadır.
                            </p>
                          </div>
                        )}

                        {saleSubTab !== "satis_bilgileri" && (
                          <div className="pt-1 text-[11px] text-slate-500">
                            Detay düzenleme için{" "}
                            <Link href={`/satislar?ara=${encodeURIComponent(activeSale.saleNo)}`} className="text-sky-700 underline">
                              Satışlar / Proje Kartı
                            </Link>{" "}
                            ekranına geçebilirsiniz.
                          </div>
                        )}
                      </div>

                      {/* Satış Analizi Box */}
                      <div className="lg:col-span-4 rounded border border-slate-300 bg-slate-50 p-2.5 space-y-1 text-[11.5px]">
                        <div className="font-bold text-[#1b3a5c] border-b border-slate-200 pb-1">
                          Satış Analizi
                        </div>
                        <AnalysisRow label="İşin Tutarı" val={activeSale.totalAmount / 1.2} />
                        <AnalysisRow label="İşin KDV Dahil Tutarı" val={activeSale.totalAmount} bold />
                        <AnalysisRow label="Ödenen Tutar" val={activeSale.paidAmount} />
                        <AnalysisRow
                          label="Kalan Ödeme"
                          val={activeSale.totalAmount - activeSale.paidAmount}
                          danger={activeSale.totalAmount - activeSale.paidAmount > 0}
                        />
                        <AnalysisRow label="Mal Maliyeti" val={activeSale.malMaliyeti || 0} />
                        <AnalysisRow label="Dahili Satış Giderleri" val={activeSale.dahiliGider || 0} />
                        <AnalysisRow label="Harici Satış Giderleri" val={activeSale.hariciGider || 0} />
                        <AnalysisRow label="Vade Farkı" val={activeSale.vadeFarki || 0} />
                        <div className="border-t border-slate-300 pt-1">
                          <AnalysisRow
                            label="NET KÂR"
                            val={
                              activeSale.totalAmount -
                              (activeSale.malMaliyeti || 0) -
                              (activeSale.dahiliGider || 0) -
                              (activeSale.hariciGider || 0)
                            }
                            bold
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: CARİ HESAP */}
              {activeTab === "cari" && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-200">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border border-slate-200 px-2 py-1 text-left">Hesap Kodu</th>
                        <th className="border border-slate-200 px-2 py-1 text-left">Hesap Adı</th>
                        <th className="border border-slate-200 px-2 py-1 text-right">Borç</th>
                        <th className="border border-slate-200 px-2 py-1 text-right">Alacak</th>
                        <th className="border border-slate-200 px-2 py-1 text-right">Bakiye</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customerAccounts.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-3 text-center text-slate-400">
                            Bu müşteri için cari hesap hareketi bulunamadı.
                          </td>
                        </tr>
                      ) : (
                        customerAccounts.map((a) => {
                          const balance = a.debit - a.credit;
                          return (
                            <tr key={a.id}>
                              <td className="border border-slate-200 px-2 py-1 font-mono whitespace-nowrap">{a.code}</td>
                              <td className="border border-slate-200 px-2 py-1 font-semibold">{a.name}</td>
                              <td className="border border-slate-200 px-2 py-1 text-right whitespace-nowrap">
                                {a.debit.toLocaleString("tr-TR")} ₺
                              </td>
                              <td className="border border-slate-200 px-2 py-1 text-right whitespace-nowrap">
                                {a.credit.toLocaleString("tr-TR")} ₺
                              </td>
                              <td
                                className={`border border-slate-200 px-2 py-1 text-right font-bold whitespace-nowrap ${
                                  balance > 0 ? "text-rose-700" : "text-emerald-700"
                                }`}
                              >
                                {balance.toLocaleString("tr-TR")} ₺
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-1 sm:gap-2">
      <label className="sm:col-span-4 sm:text-right font-medium text-slate-600">{label}</label>
      <div className="sm:col-span-8">{children}</div>
    </div>
  );
}

function Input({ val, set }: { val?: string; set: (v: string) => void }) {
  return (
    <input
      value={val || ""}
      onChange={(e) => set(e.target.value)}
      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 text-sm text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
    />
  );
}

function InfoPair({ label, val }: { label: string; val: string }) {
  return (
    <div className="rounded bg-slate-50 px-2 py-1 border border-slate-100">
      <div className="text-[10px] text-slate-500">{label}</div>
      <div className="font-semibold text-slate-800">{val}</div>
    </div>
  );
}

function AnalysisRow({
  label,
  val,
  bold,
  danger,
}: {
  label: string;
  val: number;
  bold?: boolean;
  danger?: boolean;
}) {
  return (
    <div className={`flex justify-between ${bold ? "font-bold" : ""} ${danger ? "text-rose-700" : "text-slate-700"}`}>
      <span>{label}</span>
      <span>{Math.round(val).toLocaleString("tr-TR")} ₺</span>
    </div>
  );
}

export default function MusterilerPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-slate-500">Yükleniyor...</div>}>
      <MusterilerContent />
    </Suspense>
  );
}
