export interface MenuItemNode {
  id: string;
  label: string;
  href?: string;
  legacyPath?: string;
  separator?: boolean;
  children?: MenuItemNode[];
}

export interface TopMenuGroup {
  id: string;
  label: string;
  items: MenuItemNode[];
}

export interface SearchOption {
  code: string;
  label: string;
}

export interface TreeStageItem {
  id: string;
  label: string;
  href: string;
  stageKey?: number;
  tags?: string[];
}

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
  { id: "s-2", label: "Muhasebe Evrak Kontrol Tarihi", href: "/satislar?agac=2", stageKey: 2 },
  { id: "s-1", label: "Malzeme Sevk Tarihi", href: "/satislar?agac=1", stageKey: 1 },
  { id: "s-8", label: "Röleve Geliş Tarihi", href: "/satislar?agac=8", stageKey: 8 },
  { id: "s-3", label: "SİDAŞ Cihaz Değişim Başvurusu", href: "/satislar?agac=3", stageKey: 3 },
  { id: "s-18", label: "SİDAŞ Gaz Açma Tarihi", href: "/satislar?agac=18", stageKey: 18, tags: ["P", "A", "G"] },
  { id: "s-29", label: "Fatura Kesme Tarihi", href: "/satislar?agac=29", stageKey: 29 },
];

export const TOP_MENUS: TopMenuGroup[] = [
  {
    id: "musteriler",
    label: "Müşteriler",
    items: [
      { id: "yeni-musteri", label: "Yeni Müşteri", href: "/musteriler?yeni=1", legacyPath: "fp_crm/fp_crm_musteri_main.aspx" },
      { id: "musteri-listesi", label: "Müşteri Kartları", href: "/musteriler" },
      { id: "sep-m1", label: "", separator: true },
      {
        id: "musteri-raporlar",
        label: "Raporlar",
        children: [
          { id: "musteri-raporu", label: "Müşteri Raporu", href: "/musteriler", legacyPath: "fp_crm/raporlar/fp_crm_musteri_listesi_kriter.aspx" },
        ],
      },
    ],
  },
  {
    id: "satislar",
    label: "Satışlar",
    items: [
      { id: "yeni-satis", label: "Yeni Satış", href: "/satislar?yeni=1", legacyPath: "fp_crm/fp_crm_musteri_main.aspx" },
      { id: "sep-s1", label: "", separator: true },
      { id: "aktif-satis", label: "Aktif Satış Listesi", href: "/satislar?kapali=0", legacyPath: "fp_proje/fp_proje_listesi.aspx?kapali=0" },
      { id: "kapanmis-satis", label: "Kapanmış Satış Listesi", href: "/satislar?kapali=1", legacyPath: "fp_proje/fp_proje_listesi.aspx?kapali=1" },
      { id: "sep-s2", label: "", separator: true },
      { id: "kampanya-kaydi", label: "Kampanya Kaydı", href: "/modul/kampanya-kaydi", legacyPath: "fp_kampanya/fp_kampanya_karti.aspx" },
      { id: "sep-s3", label: "", separator: true },
      {
        id: "satis-raporlar",
        label: "Raporlar",
        children: [
          { id: "satis-raporu", label: "Satış Raporu", href: "/modul/satis-raporu" },
          { id: "is-listesi", label: "İş Listesi", href: "/satislar" },
          { id: "gunluk-is-tamamlama", label: "Günlük İş Tamamlama Listesi", href: "/modul/gunluk-is-tamamlama" },
          { id: "sep-sr1", label: "", separator: true },
          { id: "usta-is-plani", label: "Usta İş Planı", href: "/modul/usta-is-plani" },
        ],
      },
      { id: "sep-s4", label: "", separator: true },
      { id: "kapanacak-satislar", label: "Kapanacak Satışlar", href: "/satislar?kapali=0" },
    ],
  },
  {
    id: "stoklar",
    label: "Stoklar",
    items: [
      { id: "stok-kartlari", label: "Stok Kartları", href: "/stoklar", legacyPath: "fp_stok/fp_stok_main.aspx" },
      { id: "sep-st1", label: "", separator: true },
      { id: "stok-fis-listesi", label: "Fiş Listesi", href: "/stoklar?tab=fisler" },
      {
        id: "stok-fisler",
        label: "Fişler",
        children: [
          { id: "stok-giris", label: "Stok Giriş Fişi", href: "/stoklar?tab=fisler&fis=Stok%20G%C4%B0R%C4%B0%C5%9E%20Fi%C5%9Fi" },
          { id: "stok-cikis", label: "Stok Çıkış Fişi", href: "/stoklar?tab=fisler&fis=Stok%20%C3%87IKI%C5%9E%20Fi%C5%9Fi" },
          { id: "sep-stf1", label: "", separator: true },
          { id: "stok-transfer-gidis", label: "Karşı Depoya Transfer Fişi", href: "/stoklar?tab=fisler&fis=Kar%C5%9F%C4%B1%20Depoya%20TRANSFER%20Fi%C5%9Fi" },
          { id: "stok-transfer-gelis", label: "Karşı Depodan Transfer Fişi", href: "/stoklar?tab=fisler&fis=Kar%C5%9F%C4%B1%20Depodan%20TRANSFER%20Fi%C5%9Fi" },
          { id: "sep-stf2", label: "", separator: true },
          { id: "stok-iade", label: "İade Giriş Fişi", href: "/stoklar?tab=fisler&fis=%C4%B0ade%20Giri%C5%9F%20Fi%C5%9Fi" },
        ],
      },
      { id: "sep-st2", label: "", separator: true },
      { id: "siparis-formu", label: "Sipariş Formu", href: "/modul/siparis-formu" },
      { id: "siparis-fis-listesi", label: "Sipariş Fiş Listesi", href: "/modul/siparis-fis-listesi" },
      { id: "sep-st3", label: "", separator: true },
      { id: "seri-no-sorgulama", label: "Seri No Sorgulama", href: "/modul/seri-no-sorgulama" },
      { id: "sep-st4", label: "", separator: true },
      { id: "baglanti-hesaplari", label: "Bağlantı Hesapları", href: "/modul/baglanti-hesaplari" },
      { id: "sep-st5", label: "", separator: true },
      {
        id: "stok-raporlar",
        label: "Raporlar",
        children: [
          { id: "sevk-edilecekler", label: "Sevk Edilecek İşler Listesi", href: "/modul/sevk-edilecek-isler" },
          { id: "eksik-sevkler", label: "Eksik Sevkler Listesi", href: "/modul/eksik-sevkler" },
          { id: "sep-str1", label: "", separator: true },
          { id: "stok-fiyat-listesi", label: "Stok Fiyat Listesi", href: "/stoklar" },
          { id: "sep-str2", label: "", separator: true },
          { id: "stok-durum-raporu", label: "Stok Durum Raporu", href: "/modul/stok-durum-raporu" },
          { id: "stok-hareket-raporu", label: "Stok Hareket Raporu", href: "/modul/stok-hareket-raporu" },
          { id: "seri-no-eksik", label: "Seri No Girilmemiş Giriş ve Çıkışlar", href: "/modul/seri-no-eksik" },
        ],
      },
      { id: "sep-st6", label: "", separator: true },
      { id: "toplu-fiyat", label: "Toplu Fiyat Girişi", href: "/modul/toplu-fiyat-girisi" },
      { id: "sep-st7", label: "", separator: true },
      { id: "stok-sayim", label: "Stok Sayım Listesi", href: "/modul/stok-sayim-listesi" },
    ],
  },
  {
    id: "hesaplar",
    label: "Hesaplar",
    items: [
      { id: "hesap-plani", label: "Hesap Planı", href: "/hesaplar" },
      { id: "sep-h1", label: "", separator: true },
      {
        id: "hesap-fisler",
        label: "Fişler",
        children: [
          { id: "usta-hakedis", label: "Usta Hakedişi Tahakkuk Fişi", href: "/hesaplar?tab=mahsup&fis=Usta%20Hakedi%C5%9Fi%20Tahakkuk%20Fi%C5%9Fi" },
          { id: "firma-alacak", label: "Firma Alacaklandırma Fişi", href: "/hesaplar?tab=mahsup&fis=Firma%20Alacakland%C4%B1rma%20Fi%C5%9Fi" },
          { id: "sep-hf1", label: "", separator: true },
          { id: "gider-fisi", label: "Gider Fişi", href: "/hesaplar?tab=mahsup&fis=Gider%20Fi%C5%9Fi" },
          { id: "sep-hf2", label: "", separator: true },
          { id: "transfer-fisi", label: "Transfer Fişi", href: "/hesaplar?tab=mahsup&fis=Transfer%20Fi%C5%9Fi" },
          { id: "sep-hf3", label: "", separator: true },
          { id: "kasa-is-avansi", label: "Kasa-İş Avansı İşlemleri", href: "/hesaplar?tab=mahsup&fis=Kasa-%C4%B0%C5%9F%20Avans%C4%B1%20%C4%B0%C5%9Flemleri" },
          { id: "sep-hf4", label: "", separator: true },
          { id: "mahsup-fisi", label: "Hesap (Mahsup) Fişi", href: "/hesaplar?tab=mahsup&fis=Hesap%20(Mahsup)%20Fi%C5%9Fi" },
          { id: "sep-hf5", label: "", separator: true },
          { id: "tahsilat-fisi", label: "Tahsilat Fişi", href: "/hesaplar?tab=tahsilat&fis=Tahsilat%20Fi%C5%9Fi" },
          { id: "odeme-fisi", label: "Ödeme Fişi", href: "/hesaplar?tab=tahsilat&fis=%C3%96deme%20Fi%C5%9Fi" },
          { id: "sep-hf6", label: "", separator: true },
          { id: "kk-tahsilat", label: "Kredi Kartıyla Tahsilat Fişi", href: "/hesaplar?tab=tahsilat&fis=Kredi%20Kart%C4%B1yla%20Tahsilat%20Fi%C5%9Fi" },
        ],
      },
      { id: "hesap-fisi-listesi", label: "Hesap Fişi Listesi", href: "/hesaplar?tab=mahsup" },
      { id: "sep-h2", label: "", separator: true },
      { id: "gunluk-alacaklar", label: "Günlük Alacaklar", href: "/modul/gunluk-alacaklar" },
      { id: "sep-h3", label: "", separator: true },
      { id: "cs-bordro", label: "Çek/Senet Bordrosu", href: "/modul/cek-senet-bordrosu" },
      { id: "cs-bordro-listesi", label: "Çek/Senet Bordro Listesi", href: "/modul/cek-senet-bordro-listesi" },
      { id: "sep-h4", label: "", separator: true },
      { id: "cs-ciro", label: "Çek/Senet Ciro Fişi", href: "/modul/cek-senet-ciro" },
      { id: "sep-h5", label: "", separator: true },
      { id: "odendi-makbuzu", label: "Ödendi Makbuzu", href: "/modul/odendi-makbuzu" },
      { id: "odendi-makbuz-listesi", label: "Ödendi Makbuz Listesi", href: "/modul/odendi-makbuz-listesi" },
      { id: "sep-h7", label: "", separator: true },
      { id: "cs-iade", label: "Çek/Senet İade Fişi", href: "/modul/cek-senet-iade" },
      { id: "cs-takip", label: "Çek/Senet Takibe Alma Fişi", href: "/modul/cek-senet-takip" },
      { id: "sep-h8", label: "", separator: true },
      { id: "gunluk-kasa-kapatma", label: "Günlük Kasa Kapatma", href: "/modul/gunluk-kasa-kapatma" },
      { id: "sep-h9", label: "", separator: true },
      {
        id: "hesap-raporlar",
        label: "Raporlar",
        children: [
          { id: "hesap-plani-mizani", label: "Hesap Planı Mizanı", href: "/hesaplar" },
          { id: "sep-hr1", label: "", separator: true },
          { id: "rapor-kriter-secim", label: "Rapor Kriter/Seçim Formu", href: "/modul/hesap-rapor-kriter" },
          { id: "sep-hr2", label: "", separator: true },
          { id: "is-avanslari-ozet", label: "İş Avansları Özet Raporu", href: "/modul/is-avanslari-ozet" },
          { id: "sep-hr3", label: "", separator: true },
          { id: "musteri-acik-hesaplar", label: "Müşteri Açık Hesaplar", href: "/modul/musteri-acik-hesaplar" },
          { id: "firma-usta-acik-hesaplar", label: "Firma-Usta Açık Hesaplar", href: "/modul/firma-usta-acik-hesaplar" },
        ],
      },
    ],
  },
  {
    id: "firmalar",
    label: "Firmalar",
    items: [
      { id: "firma-tanim", label: "Firma Tanım Formu", href: "/firmalar" },
      { id: "firma-listesi", label: "Firma Listesi", href: "/firmalar" },
      { id: "sep-f1", label: "", separator: true },
      { id: "firma-seri-no", label: "Firma Seri No Sorgusu", href: "/modul/firma-seri-no" },
    ],
  },
  {
    id: "kataloglar",
    label: "Kataloglar",
    items: [
      {
        id: "kat-genel",
        label: "Genel Kataloglar",
        children: [
          { id: "k-firma-tipleri", label: "Firma Tipleri", href: "/kataloglar?tip=firma_tipleri" },
          { id: "k-odeme-cinsleri", label: "Ödeme Cinsleri", href: "/kataloglar?tip=odeme_cinsleri" },
          { id: "k-bankalar", label: "Banka Tanımları", href: "/kataloglar?tip=bankalar" },
          { id: "k-program-param", label: "Program Parametreleri", href: "/kataloglar?tip=program_parametreleri" },
        ],
      },
      {
        id: "kat-musteri",
        label: "Müşteri Katalogları",
        children: [
          { id: "k-musteri-kaynak", label: "Müşteri Kaynakları", href: "/kataloglar?tip=musteri_kaynaklari" },
          { id: "k-egitim", label: "Eğitim Durumları", href: "/kataloglar?tip=egitim_durumlari" },
          { id: "k-risk", label: "Risk Tipleri", href: "/kataloglar?tip=risk_tipleri" },
          { id: "k-adres-tip", label: "Adres Tipleri", href: "/kataloglar?tip=adres_tipleri" },
          { id: "k-ek-alan", label: "Ek Alan Etiketleri", href: "/kataloglar?tip=ek_alan_etiketleri" },
        ],
      },
      {
        id: "kat-prosedur",
        label: "Prosedür/Satış Katalogları",
        children: [
          { id: "k-satis-kod", label: "Satış Kodları", href: "/kataloglar?tip=satis_kodlari" },
          { id: "k-is-adimlari", label: "İş Adımları", href: "/kataloglar?tip=is_adimlari" },
          { id: "k-tekrar-neden", label: "İş Adımları Tekrar Nedenleri", href: "/kataloglar?tip=tekrar_nedenleri" },
          { id: "k-cihaz-calisma", label: "Cihaz Çalışma Şekilleri", href: "/kataloglar?tip=cihaz_calisma" },
          { id: "k-kontrol-baslik", label: "Kontrol Listesi Başlık", href: "/kataloglar?tip=kontrol_baslik" },
          { id: "k-kontrol-detay", label: "Kontrol Listesi Detay", href: "/kataloglar?tip=kontrol_detay" },
        ],
      },
      {
        id: "kat-igdas",
        label: "SİDAŞ Bilgi Katalogları",
        children: [
          { id: "k-igdas-proje", label: "SİDAŞ Proje Kodları", href: "/kataloglar?tip=igdas_proje_kodlari" },
          { id: "k-igdas-kutu", label: "SİDAŞ Servis Kutu Tipleri", href: "/kataloglar?tip=igdas_kutu_tipleri" },
          { id: "k-igdas-basinc", label: "SİDAŞ Servis Kutu Basınçları", href: "/kataloglar?tip=igdas_basinclari" },
          { id: "k-igdas-sayac", label: "SİDAŞ Sayaç Tipleri", href: "/kataloglar?tip=igdas_sayac_tipleri" },
          { id: "k-igdas-kullanim", label: "SİDAŞ Kullanım Tipleri", href: "/kataloglar?tip=igdas_kullanim" },
          { id: "k-igdas-tuketim", label: "SİDAŞ Tüketim", href: "/kataloglar?tip=igdas_tuketim" },
        ],
      },
      {
        id: "kat-stok",
        label: "Stok/Sipariş Katalogları",
        children: [
          { id: "k-depolar", label: "Depo Tanımları", href: "/kataloglar?tip=depolar" },
          { id: "k-ureticiler", label: "Üretici Tanımları", href: "/kataloglar?tip=ureticiler" },
          { id: "k-stok-tipleri", label: "Stok Tipleri", href: "/kataloglar?tip=stok_tipleri" },
          { id: "k-stok-grup1", label: "Stok Grupları-1", href: "/kataloglar?tip=stok_gruplari_1" },
          { id: "k-stok-grup2", label: "Stok Grupları-2", href: "/kataloglar?tip=stok_gruplari_2" },
          { id: "k-stok-grup3", label: "Stok Grupları-3", href: "/kataloglar?tip=stok_gruplari_3" },
          { id: "k-stok-birim", label: "Stok Birimleri", href: "/kataloglar?tip=stok_birimleri" },
          { id: "k-siparis-tip", label: "Sipariş Tipleri", href: "/kataloglar?tip=siparis_tipleri" },
        ],
      },
      {
        id: "kat-kullanici",
        label: "Kullanıcı/Bölüm Katalogları",
        children: [
          { id: "k-bolumler", label: "Bölümler", href: "/kataloglar?tip=bolumler" },
          { id: "k-kullanicilar", label: "Kullanıcılar", href: "/kataloglar?tip=kullanicilar" },
          { id: "k-kullanici-tip", label: "Kullanıcı Tipleri", href: "/kataloglar?tip=kullanici_tipleri" },
        ],
      },
      {
        id: "kat-vade",
        label: "Vade Farkı Katalogları",
        children: [
          { id: "k-vade-cins", label: "Vade Farkı Cinsleri", href: "/kataloglar?tip=vade_cinsleri" },
          { id: "k-vade-oran", label: "Vade Farkı Oranları", href: "/kataloglar?tip=vade_oranlari" },
        ],
      },
      {
        id: "kat-maliyet",
        label: "Maliyet Katalogları",
        children: [
          { id: "k-maliyet-grup", label: "Maliyet Grupları", href: "/kataloglar?tip=maliyet_gruplari" },
          { id: "k-maliyet-kalem", label: "Maliyet Kalemleri", href: "/kataloglar?tip=maliyet_kalemleri" },
        ],
      },
      { id: "sep-k1", label: "", separator: true },
      {
        id: "kat-sistem",
        label: "Sistem/Hesaplamalar",
        children: [
          { id: "k-stok-ort", label: "Stok Ortalamalarını Yeniden Hesapla", href: "/modul/stok-ortalamalari" },
          { id: "k-kayit-kilit", label: "Muhasebe/Stok Kayıt Kilitleme Tarihleri", href: "/modul/kayit-kilitleme" },
        ],
      },
    ],
  },
  {
    id: "raporlar",
    label: "Raporlar",
    items: [
      { id: "r-gunluk-stok", label: "Günlük Stok Raporu", href: "/modul/gunluk-stok-raporu" },
      { id: "r-stok-sevk", label: "Stok Sevk Planı", href: "/modul/stok-sevk-plani" },
      { id: "sep-r1", label: "", separator: true },
      { id: "r-gunluk-kasa", label: "Günlük Kasa Raporu", href: "/modul/gunluk-kasa-raporu" },
      { id: "r-nakit-akisi", label: "Nakit Akışı", href: "/modul/nakit-akisi" },
      { id: "sep-r2", label: "", separator: true },
      { id: "r-satis-analiz", label: "Satış Analizleri", href: "/modul/satis-analizleri" },
      { id: "sep-r3", label: "", separator: true },
      { id: "r-odenmeyen-cs", label: "Ödenmeyen Çek/Senet Ortalama Vadeleri", href: "/modul/odenmeyen-cek-senet" },
      { id: "r-odeme-cinsi-vade", label: "Ödeme Cinslerine Göre Ortalama Vadeler", href: "/modul/odeme-cinslerine-gore-vadeler" },
      { id: "sep-r4", label: "", separator: true },
      { id: "r-satis-rapor", label: "Satış Analiz Raporları", href: "/modul/satis-analiz-raporlari" },
      { id: "r-tekrarlayan", label: "Tekrarlayan İşler Analiz Raporları", href: "/modul/tekrarlayan-isler" },
      { id: "r-kapanma-sure", label: "Tamamlanan İşlerin Ortalama Kapanma Süreleri", href: "/modul/ortalama-kapanma-sureleri" },
      { id: "sep-r6", label: "", separator: true },
      { id: "r-bolum-hesap", label: "Bölüm/Kişi Bazında Hesaplar", href: "/modul/bolum-kisi-hesaplar" },
      { id: "r-kullanim", label: "Kullanım Raporları", href: "/modul/kullanim-raporlari" },
      { id: "sep-r7", label: "", separator: true },
      { id: "r-stok-analiz", label: "Stok Analiz Raporları", href: "/modul/stok-analiz-raporlari" },
    ],
  },
  {
    id: "yardim",
    label: "Yardım",
    items: [
      { id: "yardim-indeks", label: "Yardım İndeksi", href: "/modul/yardim-indeksi" },
      { id: "sep-y1", label: "", separator: true },
      { id: "sifre-degistir", label: "Şifre Değiştirme", href: "/modul/sifre-degistirme" },
    ],
  },
];

export function findMenuLabelBySlug(slug: string): string {
  const target = `/modul/${slug}`;
  const search = (items: MenuItemNode[]): string | null => {
    for (const item of items) {
      if (item.href === target) return item.label;
      if (item.children) {
        const found = search(item.children);
        if (found) return found;
      }
    }
    return null;
  };
  for (const menu of TOP_MENUS) {
    const found = search(menu.items);
    if (found) return `${menu.label} / ${found}`;
  }
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
