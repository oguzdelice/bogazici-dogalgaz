export interface MainNavItem {
  id: string;
  label: string;
  href: string;
  badgeKey?: "activeSales";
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

export const MAIN_NAV_ITEMS: MainNavItem[] = [
  { id: "ana-sayfa", label: "Ana Sayfa", href: "/" },
  { id: "satislar", label: "İşler & Satışlar", href: "/satislar", badgeKey: "activeSales" },
  { id: "musteriler", label: "Müşteriler", href: "/musteriler" },
  { id: "stoklar", label: "Stok & Depo", href: "/stoklar" },
  { id: "hesaplar", label: "Kasa & Finans", href: "/hesaplar" },
  { id: "firmalar", label: "Ustalar & Firmalar", href: "/firmalar" },
  { id: "ayarlar", label: "Ayarlar", href: "/ayarlar" },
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
