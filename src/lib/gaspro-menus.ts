export interface NavSubItem {
  id: string;
  label: string;
  href: string;
  /** Marks the place where live (non-empty) sale job steps are injected in the sidebar. */
  slot?: "sale-steps";
}

export interface MainNavItem {
  id: string;
  label: string;
  href: string;
  badgeKey?: "activeSales";
  children?: NavSubItem[];
}

export interface SearchOption {
  code: string;
  label: string;
}

export interface TreeStageItem {
  id: string;
  label: string;
  href: string;
  stageKey: number;
  tags?: string[];
}

/**
 * Gerçek iş akışı sırası (legacy menu.aspx sol menü ağacı) — Satışlar altındaki
 * canlı SİDAŞ iş adımları bu sırayla listelenir.
 */
export const SALE_STEP_MENU_ORDER: number[] = [
  2, 1, 4, 5, 7, 35, 8, 9, 30, 24, 3, 31, 12, 13, 14, 15, 19, 18, 22, 21, 29,
];

/** Legacy `menu.aspx` sol menüsünün birebir sırası (16 ana başlık, her biri açılır alt menülü). */
export const MAIN_NAV_ITEMS: MainNavItem[] = [
  { id: "ana-sayfa", label: "İş Paneli (Ana Sayfa)", href: "/" },
  {
    id: "gorusmeler",
    label: "Görüşmeler",
    href: "/modul/gorusmeler",
    children: [
      { id: "gorusme-yeni", label: "Yeni Görüşme", href: "/modul/gorusmeler?yeni=1" },
      { id: "gorusme-liste", label: "Görüşme Listesi", href: "/modul/gorusmeler" },
      { id: "gorusme-adres", label: "Adres Kartları", href: "/modul/gorusmeler?sekme=adres" },
    ],
  },
  {
    id: "musteriler",
    label: "Müşteriler",
    href: "/musteriler",
    children: [
      { id: "musteri-kartlari", label: "Müşteri Kartları", href: "/musteriler" },
      { id: "musteri-yeni", label: "Yeni Müşteri", href: "/musteriler?yeni=1" },
      { id: "musteri-rapor", label: "Müşteri Raporu", href: "/raporlar?tur=musteri" },
    ],
  },
  {
    id: "teklifler",
    label: "Teklifler",
    href: "/modul/teklifler",
    children: [
      { id: "teklif-yeni", label: "Yeni Teklif", href: "/modul/teklifler?yeni=1" },
      { id: "teklif-aktif", label: "Aktif Teklifler", href: "/modul/teklifler?durum=aktif" },
      { id: "teklif-kapali", label: "Kapanmış Teklifler", href: "/modul/teklifler?durum=kapali" },
    ],
  },
  {
    id: "satislar",
    label: "Satışlar",
    href: "/satislar",
    badgeKey: "activeSales",
    children: [
      { id: "satis-yeni", label: "Yeni Satış", href: "/satislar?yeni=1" },
      { id: "satis-aktif", label: "Aktif Satış Listesi", href: "/satislar?durum=aktif" },
      { id: "satis-kapali", label: "Kapanmış Satış Listesi", href: "/satislar?durum=tamam" },
      { id: "satis-adimlari", label: "İş Adımları", href: "/satislar", slot: "sale-steps" },
      { id: "satis-kampanya", label: "Kampanya Kaydı", href: "/modul/kampanyalar" },
      { id: "satis-rapor", label: "Satış Raporu", href: "/raporlar?tur=satis" },
      { id: "satis-usta-plan", label: "Usta İş Planı", href: "/raporlar?tur=usta-plan" },
    ],
  },
  {
    id: "sikayetler",
    label: "Şikayetler",
    href: "/modul/sikayetler",
    children: [
      { id: "sikayet-yeni", label: "Yeni Şikayet", href: "/modul/sikayetler?yeni=1" },
      { id: "sikayet-aktif", label: "Aktif Şikayet Listesi", href: "/modul/sikayetler" },
    ],
  },
  {
    id: "stoklar",
    label: "Stoklar",
    href: "/stoklar",
    children: [
      { id: "stok-kartlari", label: "Stok Kartları", href: "/stoklar" },
      { id: "stok-fis", label: "Stok Giriş/Çıkış Fişi", href: "/stoklar?sekme=fis" },
      { id: "stok-fisler", label: "Stok Fişi Listesi", href: "/stoklar?sekme=fisler" },
      { id: "stok-hareket", label: "Stok Hareket Raporu", href: "/stoklar?sekme=hareket" },
      { id: "stok-siparis", label: "Siparişler", href: "/modul/siparisler" },
      { id: "stok-sevk", label: "Sevk Planı", href: "/raporlar?tur=stok-sevk" },
    ],
  },
  {
    id: "hesaplar",
    label: "Hesaplar",
    href: "/hesaplar",
    children: [
      { id: "hesap-kasa", label: "Kasa & Banka", href: "/kasa" },
      { id: "hesap-cari", label: "Ön Muhasebe & Cari", href: "/hesaplar" },
      { id: "hesap-tahsilat", label: "Tahsilat & Ödeme", href: "/hesaplar?sekme=tahsilat" },
      { id: "hesap-borc", label: "Borçlandırma", href: "/hesaplar?sekme=borclandirma" },
      { id: "hesap-cek", label: "Çek/Senet & Ciro", href: "/hesaplar?sekme=ceksenet" },
      { id: "hesap-musteri-acik", label: "Müşteri Açık Hesaplar", href: "/raporlar?tur=musteri-acik" },
      { id: "hesap-firma-acik", label: "Firma/Usta Açık Hesaplar", href: "/raporlar?tur=firma-acik" },
    ],
  },
  {
    id: "servis",
    label: "Servis",
    href: "/modul/servis",
    children: [
      { id: "servis-yeni", label: "Yeni Servis", href: "/modul/servis?yeni=1" },
      { id: "servis-aktif", label: "Aktif Servisler", href: "/modul/servis?durum=aktif" },
      { id: "servis-kapali", label: "Kapanmış Servisler", href: "/modul/servis?durum=kapali" },
    ],
  },
  {
    id: "firmalar",
    label: "Firmalar",
    href: "/firmalar",
    children: [
      { id: "firma-liste", label: "Firma / Usta Listesi & Cari Döküm", href: "/firmalar" },
      { id: "firma-yeni", label: "Yeni Firma / Usta", href: "/firmalar?yeni=1" },
    ],
  },
  {
    id: "gorevler",
    label: "Görevler",
    href: "/modul/gorevler",
    children: [
      { id: "gorev-yeni", label: "Yeni Görev", href: "/modul/gorevler?yeni=1" },
      { id: "gorev-aktif", label: "Aktif Görevler", href: "/modul/gorevler?durum=aktif" },
      { id: "gorev-kapali", label: "Kapanmış Görevler", href: "/modul/gorevler?durum=kapali" },
    ],
  },
  {
    id: "kataloglar",
    label: "Kataloglar",
    href: "/kataloglar",
    children: [
      { id: "katalog-is-kodlari", label: "Satış Kodları & İş Adımları", href: "/ayarlar?sekme=is-kodlari" },
      { id: "katalog-tanim", label: "Katalog Tanımları", href: "/kataloglar" },
      { id: "katalog-kullanici", label: "Kullanıcı Yönetimi", href: "/ayarlar" },
    ],
  },
  {
    id: "anketler",
    label: "Anketler",
    href: "/modul/anketler",
    children: [{ id: "anket-yonetim", label: "Anket Yönetimi", href: "/modul/anketler" }],
  },
  {
    id: "raporlar",
    label: "Raporlar",
    href: "/raporlar",
    children: [
      { id: "rapor-kasa", label: "Günlük Kasa Raporu", href: "/raporlar?tur=kasa" },
      { id: "rapor-nakit", label: "Nakit Akışı", href: "/raporlar?tur=nakit" },
      { id: "rapor-satis", label: "Satış Analizleri", href: "/raporlar?tur=satis" },
      { id: "rapor-stok", label: "Günlük Stok Raporu", href: "/raporlar?tur=stok" },
      { id: "rapor-stok-sevk", label: "Stok Sevk Planı", href: "/raporlar?tur=stok-sevk" },
      { id: "rapor-ceksenet", label: "Ödenmeyen Çek/Senet Vadeleri", href: "/raporlar?tur=ceksenet" },
      { id: "rapor-acik", label: "Açık Hesaplar", href: "/raporlar?tur=musteri-acik" },
      { id: "rapor-usta-plan", label: "Usta İş Planı", href: "/raporlar?tur=usta-plan" },
    ],
  },
  {
    id: "sms",
    label: "SMS",
    href: "/modul/sms",
    children: [
      { id: "sms-dogum", label: "Doğum Günü Mesajı", href: "/modul/sms?sekme=dogumgunu" },
      { id: "sms-odeme", label: "Ödeme Hatırlatma", href: "/modul/sms?sekme=odeme" },
      { id: "sms-kalip", label: "SMS Kalıpları", href: "/modul/sms?sekme=kaliplar" },
    ],
  },
  {
    id: "yardim",
    label: "Yardım",
    href: "/ayarlar",
    children: [
      { id: "yardim-ayarlar", label: "Sistem Ayarları", href: "/ayarlar" },
      { id: "yardim-sifre", label: "Şifre Değiştirme", href: "/ayarlar?sekme=sifre" },
    ],
  },
];

export const SEARCH_OPTIONS: SearchOption[] = [
  { code: "M", label: "Müşteri" },
  { code: "F", label: "Firma/Usta" },
  { code: "L", label: "Telefon" },
  { code: "N", label: "Abone No" },
  { code: "U", label: "Ürün Seri No" },
  { code: "A", label: "Apartman" },
  { code: "T", label: "Site" },
  { code: "C", label: "Cadde" },
  { code: "O", label: "Sokak" },
];

export const SALE_STAGES: TreeStageItem[] = [
  { id: "s-2", label: "Muhasebe Evrak Kontrol", href: "/satislar?agac=2", stageKey: 2 },
  { id: "s-1", label: "Malzeme Sevk", href: "/satislar?agac=1", stageKey: 1 },
  { id: "s-8", label: "Röleve Geliş", href: "/satislar?agac=8", stageKey: 8 },
  { id: "s-18", label: "SİDAŞ Gaz Açma", href: "/satislar?agac=18", stageKey: 18, tags: ["P", "A", "G"] },
  { id: "s-29", label: "Fatura Kesme", href: "/satislar?agac=29", stageKey: 29 },
  { id: "s-35", label: "Usta Hakediş", href: "/satislar?agac=35", stageKey: 35 },
];

const LEGACY_SLUG_LABELS: Record<string, string> = {
  "kampanya-kaydi": "Satışlar / Kampanya Kaydı",
  "satis-raporu": "Satışlar / Satış Raporu",
  "gunluk-is-tamamlama": "Satışlar / Günlük İş Tamamlama Listesi",
  "usta-is-plani": "Satışlar / Usta İş Planı",
  "siparis-formu": "Stoklar / Sipariş Formu",
  "siparis-fis-listesi": "Stoklar / Sipariş Fiş Listesi",
  "seri-no-sorgulama": "Stoklar / Seri No Sorgulama",
  "baglanti-hesaplari": "Stoklar / Bağlantı Hesapları",
  "sevk-edilecek-isler": "Stoklar / Sevk Edilecek İşler Listesi",
  "eksik-sevkler": "Stoklar / Eksik Sevkler Listesi",
  "stok-durum-raporu": "Stoklar / Stok Durum Raporu",
  "stok-hareket-raporu": "Stoklar / Stok Hareket Raporu",
  "seri-no-eksik": "Stoklar / Seri No Girilmemiş Giriş ve Çıkışlar",
  "toplu-fiyat-girisi": "Stoklar / Toplu Fiyat Girişi",
  "stok-sayim-listesi": "Stoklar / Stok Sayım Listesi",
  "gunluk-alacaklar": "Hesaplar / Günlük Alacaklar",
  "cek-senet-bordrosu": "Hesaplar / Çek/Senet Bordrosu",
  "cek-senet-bordro-listesi": "Hesaplar / Çek/Senet Bordro Listesi",
  "cek-senet-ciro": "Hesaplar / Çek/Senet Ciro Fişi",
  "odendi-makbuzu": "Hesaplar / Ödendi Makbuzu",
  "odendi-makbuz-listesi": "Hesaplar / Ödendi Makbuz Listesi",
  "cek-senet-iade": "Hesaplar / Çek/Senet İade Fişi",
  "cek-senet-takip": "Hesaplar / Çek/Senet Takibe Alma Fişi",
  "gunluk-kasa-kapatma": "Hesaplar / Günlük Kasa Kapatma",
  "hesap-rapor-kriter": "Hesaplar / Rapor Kriter/Seçim Formu",
  "is-avanslari-ozet": "Hesaplar / İş Avansları Özet Raporu",
  "musteri-acik-hesaplar": "Hesaplar / Müşteri Açık Hesaplar",
  "firma-usta-acik-hesaplar": "Hesaplar / Firma-Usta Açık Hesaplar",
  "firma-seri-no": "Firmalar / Firma Seri No Sorgusu",
  "stok-ortalamalari": "Kataloglar / Stok Ortalamalarını Yeniden Hesapla",
  "kayit-kilitleme": "Kataloglar / Muhasebe/Stok Kayıt Kilitleme Tarihleri",
  "gunluk-stok-raporu": "Raporlar / Günlük Stok Raporu",
  "stok-sevk-plani": "Raporlar / Stok Sevk Planı",
  "gunluk-kasa-raporu": "Raporlar / Günlük Kasa Raporu",
  "nakit-akisi": "Raporlar / Nakit Akışı",
  "satis-analizleri": "Raporlar / Satış Analizleri",
  "odenmeyen-cek-senet": "Raporlar / Ödenmeyen Çek/Senet Ortalama Vadeleri",
  "odeme-cinslerine-gore-vadeler": "Raporlar / Ödeme Cinslerine Göre Ortalama Vadeler",
  "satis-analiz-raporlari": "Raporlar / Satış Analiz Raporları",
  "tekrarlayan-isler": "Raporlar / Tekrarlayan İşler Analiz Raporları",
  "ortalama-kapanma-sureleri": "Raporlar / Tamamlanan İşlerin Ortalama Kapanma Süreleri",
  "bolum-kisi-hesaplar": "Raporlar / Bölüm/Kişi Bazında Hesaplar",
  "kullanim-raporlari": "Raporlar / Kullanım Raporları",
  "stok-analiz-raporlari": "Raporlar / Stok Analiz Raporları",
  "yardim-indeksi": "Yardım / Yardım İndeksi",
  "sifre-degistirme": "Ayarlar / Şifre Değiştirme",
};

export function findMenuLabelBySlug(slug: string): string {
  if (LEGACY_SLUG_LABELS[slug]) {
    return LEGACY_SLUG_LABELS[slug];
  }
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export interface SaleCodeStepDef {
  stageKey: number;
  label: string;
  dept: string;
}

const STEP_2: SaleCodeStepDef = { stageKey: 2, label: "Muhasebe Evrak Kontrol Tarihi", dept: "Pazarlama" };
const STEP_1: SaleCodeStepDef = { stageKey: 1, label: "Malzeme Sevk Tarihi", dept: "Depo" };
const STEP_35: SaleCodeStepDef = { stageKey: 35, label: "Usta Hakediş Girme Tarihi", dept: "Yönetim" };
const STEP_8: SaleCodeStepDef = { stageKey: 8, label: "Röleve Geliş Tarihi", dept: "Proje" };
const STEP_18: SaleCodeStepDef = { stageKey: 18, label: "SİDAŞ Gaz Açma Tarihi", dept: "Proje" };
const STEP_15: SaleCodeStepDef = { stageKey: 15, label: "Servis Yazdırma Tarihi", dept: "Proje" };
const STEP_29: SaleCodeStepDef = { stageKey: 29, label: "Fatura Kesme Tarihi", dept: "Muhasebe" };
const STEP_31: SaleCodeStepDef = { stageKey: 31, label: "SİDAŞ Proje Onay Tarihi", dept: "Proje" };
const STEP_13: SaleCodeStepDef = { stageKey: 13, label: "Müşteri SİDAŞ'tan Sayaç Alma Tarihi", dept: "Proje" };

/**
 * Her iş/satış kodunun eski SQL Server (`fp_light_satis_adimlari`) veritabanından alınan
 * gerçek iş adımı şablonları (`sira_no` sırasıyla).
 */
export const SALE_CODE_STEP_TEMPLATES: Record<string, SaleCodeStepDef[]> = {
  "10": [STEP_2, STEP_1, STEP_35, STEP_8, STEP_18, STEP_29],
  "20": [STEP_2, STEP_1, STEP_35, STEP_8, STEP_18, STEP_29],
  "30": [STEP_2, STEP_1, STEP_35, STEP_8, STEP_18, STEP_15, STEP_29],
  "40": [
    STEP_2,
    STEP_1,
    { stageKey: 4, label: "İmalat Başlangıç Tarihi", dept: "Depo" },
    { stageKey: 5, label: "İmalat Bitiş ve Teslim Alma Tarihi", dept: "Proje" },
    { stageKey: 7, label: "Sandık Geri Dönüş Tarihi", dept: "Proje" },
    STEP_35,
    STEP_8,
    { stageKey: 9, label: "Proje Gönderilme Tarihi", dept: "Proje" },
    { stageKey: 30, label: "Proje ZETACAD Onay Tarihi", dept: "Proje" },
    { stageKey: 24, label: "Poliçe Kesim Tarihi", dept: "Muhasebe" },
    { stageKey: 3, label: "Cam Menfezi Kontrolü", dept: "Proje" },
    STEP_31,
    { stageKey: 12, label: "Müşteriye Proje Onay Bildirimi", dept: "Proje" },
    STEP_13,
    { stageKey: 14, label: "Gaz Açma Talep Tarihi", dept: "Proje" },
    STEP_15,
    { stageKey: 19, label: "Müşteriye Gaz Açma Haber Verme", dept: "Proje" },
    STEP_18,
    { stageKey: 22, label: "Kombi Devreye Alma Talep Tarihi", dept: "Muhasebe" },
    { stageKey: 21, label: "Kombi Devreye Alma Tarihi", dept: "Muhasebe" },
  ],
  "50": [STEP_2, STEP_1, STEP_29],
  "60": [STEP_2, STEP_1, STEP_35, STEP_29],
  "70": [STEP_2, STEP_1, STEP_35, STEP_8, STEP_18, STEP_29],
  "80": [STEP_2, STEP_1, STEP_15, STEP_29],
  "90": [STEP_2, STEP_1, STEP_35, STEP_15, STEP_29],
  "100": [STEP_2, STEP_1, STEP_35, STEP_8, STEP_18, STEP_15, STEP_29],
  "120": [STEP_2, STEP_1, STEP_35, STEP_15, STEP_29],
  "130": [STEP_2, STEP_1, STEP_35],
  "140": [STEP_2, STEP_1, STEP_35, STEP_8, STEP_31, STEP_13, STEP_18, STEP_29],
  "150": [STEP_2, STEP_1, STEP_35],
  "190": [STEP_2, STEP_1, STEP_35, STEP_29],
  "200": [STEP_2, STEP_8, STEP_18, STEP_29],
  "210": [STEP_2, STEP_1, STEP_35, STEP_29],
  "220": [STEP_2, STEP_35],
  "230": [STEP_2, STEP_1],
  "240": [STEP_2, STEP_1, STEP_35],
};

export const STANDARD_STEP_LIBRARY: SaleCodeStepDef[] = [
  STEP_2,
  STEP_1,
  STEP_35,
  STEP_8,
  STEP_31,
  STEP_13,
  STEP_18,
  STEP_15,
  STEP_29,
  { stageKey: 4, label: "İmalat Başlangıç Tarihi", dept: "Depo" },
  { stageKey: 5, label: "İmalat Bitiş ve Teslim Alma Tarihi", dept: "Proje" },
  { stageKey: 14, label: "Gaz Açma Talep Tarihi", dept: "Proje" },
  { stageKey: 21, label: "Kombi Devreye Alma Tarihi", dept: "Muhasebe" },
];

export function getStepsForSaleCode(
  saleCode?: string | null,
  catalogs?: Array<{ catalogKey: string; name: string; description?: string; active?: boolean }>
): SaleCodeStepDef[] {
  const raw = (saleCode || "").trim();
  const numMatch = raw.match(/(\d+)/);
  const key = numMatch ? numMatch[1] : raw;

  if (key && catalogs && catalogs.length > 0) {
    const custom = catalogs.find(
      (c) =>
        c.catalogKey === "is_kodu_adimlari" &&
        c.active !== false &&
        c.name.trim() === key
    );
    if (custom?.description) {
      try {
        const parsed = JSON.parse(custom.description) as SaleCodeStepDef[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch {
        // fallback to default template
      }
    }
  }

  if (key && SALE_CODE_STEP_TEMPLATES[key]) {
    return SALE_CODE_STEP_TEMPLATES[key];
  }
  return [STEP_2, STEP_1, STEP_8, STEP_18, STEP_29, STEP_35];
}
