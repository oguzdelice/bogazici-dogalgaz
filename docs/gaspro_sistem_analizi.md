# gasPro Bütünleşik Sistem 1.0 — Sistem Analizi ve Bulut Dönüşüm Planı

Bu belge, `http://bogazici:8095/gaspro/main.aspx` adresinde çalışan mevcut **gasPro BÜTÜNLEŞİK SİSTEM 1.0 (Rev.1.8d)** uygulamasının tarayıcı incelemesiyle çıkarılan eksiksiz arayüz envanterini ve **Vercel** üzerinde çalışacak modern bulut mimarisi yol haritasını içerir.

> [!NOTE]
> Mevcut uygulama, doğalgaz / mekanik tesisat sektörüne özel (İGDAŞ / SİDAŞ iş adımları, cihaz seri no takibi, usta hakedişi, teklif–satış–stok–muhasebe–servis) kapsamlı bir **Bütünleşik ERP** sistemidir. Toplamda **15 ana menü**, **130+ alt ekran/rapor**, **15 araç çubuğu butonu**, **9 modlu hızlı arama** ve **9 bölümlü İş Paneli** içerir.

---

## 1. Mevcut Uygulama Yerleşimi (Layout)

Mevcut sistem 4 parçalı klasik `<frameset>` mimarisine sahiptir; yeni bulut uygulamada aynı görsel alışkanlığı koruyan modern bir **App Shell** (Üst Menü + Araç Çubuğu + Açılır/Kapanır Sol İş Paneli + Ana Çalışma Alanı) kullanılacaktır:

```mermaid
flowchart TD
    Top["Üst Çubuk (52px) — 15 Ana Menü + 15 Araç Çubuğu Butonu + Hızlı Arama"]
    Body["Ana Çalışma Alanı"]
    Sol["Sol Panel — İş Paneli Ağacı (Teklifler, Satışlar/SİDAŞ, Şikayetler, Görüşmeler)"]
    Main["İçerik Alanı — İşlemler Panosu / Aktif Modül Ekranı"]
    Top --> Body
    Body --> Sol
    Body --> Main
```

---

## 2. Üst Menü Yapısı (15 Ana Menü — Birebir Korunacak)

### 1. Görüşmeler
- Yeni Görüşme (`fp_crm_musteri_gorusme_formu.aspx`)
- Adres Kartları (`fp_crm_kontak_kayit.aspx`)
- **Raporlar** → Görüşme Raporu

### 2. Müşteriler
- Yeni Müşteri (`fp_crm_musteri_main.aspx`)
- Referans Ağacı0 / Referans Ağacı
- SMS Kalıpları
- **Raporlar** → Müşteri Raporu

### 3. Teklifler
- Yeni Teklif (`fp_teklif_karti.aspx`)
- **Raporlar** → Teklif Raporu

### 4. Satışlar
- Yeni Satış (`fp_crm_musteri_main.aspx`)
- Aktif Satış Listesi / Kapanmış Satış Listesi
- Kampanya Kaydı
- **Raporlar**
  - Satış Raporu
  - İş Listesi
  - Günlük İş Tamamlama Listesi
  - Usta İş Planı
- Kapanacak Satışlar

### 5. Şikayetler
- Yeni Şikayet
- Aktif Şikayet Listesi

### 6. Stoklar
- Stok Kartları
- Fiş Listesi
- **Fişler:** Stok GİRİŞ Fişi, Stok ÇIKIŞ Fişi, Karşı Depoya TRANSFER Fişi, Karşı Depodan TRANSFER Fişi, İade Giriş Fişi
- Sipariş Formu / Sipariş Fiş Listesi
- Seri No Sorgulama
- Bağlantı Hesapları
- **Raporlar:** Sevk Edilecek İşler Listesi, Eksik Sevkler Listesi, Stok Fiyat Listesi, Stok Durum Raporu, Stok Hareket Raporu, Seri No Girilmemiş Giriş ve Çıkışlar
- Toplu Fiyat Girişi
- Stok Sayım Listesi

### 7. Hesaplar (Muhasebe & Finans)
- Hesap Planı
- **Fişler:**
  - Usta Hakedişi Tahakkuk Fişi
  - Firma Alacaklandırma Fişi
  - Gider Fişi
  - Transfer Fişi
  - Kasa-İş Avansı İşlemleri
  - Hesap (Mahsup) Fişi
  - Tahsilat Fişi / Ödeme Fişi
  - Kredi Kartıyla Tahsilat Fişi
- Hesap Fişi Listesi
- Günlük Alacaklar
- Çek/Senet Bordrosu & Bordro Listesi
- Çek/Senet Ciro Fişi
- Günlük Kurlar
- Ödendi Makbuzu & Makbuz Listesi
- Çek/Senet İade Fişi & Takibe Alma Fişi
- Günlük Kasa Kapatma
- **Raporlar:** Hesap Planı Mizanı, Rapor Kriter/Seçim Formu, İş Avansları Özet Raporu, Müşteri Açık Hesaplar, Firma-Usta Açık Hesaplar

### 8. Servis
- Servis Formu
- Servis Listesi

### 9. Firmalar
- Firma Tanım Formu
- Firma Listesi
- Firma Seri No Sorgusu

### 10. Görevler
- Yeni Görev / Görev Listesi
- Randevularım / Genel Randevu Listesi
- Duyurular

### 11. Kataloglar (12 Alt Kategori)
- **Genel Kataloglar:** Firma Tipleri, Ödeme Cinsleri, Banka Tanımları, Randevu Tipleri, Program Parametreleri (Genel, Firma, İş Adımı, Ödeme Cinsi, Para Cinsi, Hesap Planı, Bölüm), SMS Parametreleri
- **Müşteri Katalogları:** Müşteri Kaynakları, Eğitim Durumları, Görüşme Tipleri, Görüşme Sonuçları, Risk Tipleri, Adres Tipleri, Ek Alan Etiketleri
- **Teklif Katalogları:** Teklif İş Grupları, Teklif İş Tanımları, Teklif İş-Grup Bağlantıları, Özel Hükümler, Red Nedenleri
- **Prosedür/Satış Katalogları:** Satış Kodları, İş Adımları, İş Adımları Tekrar Nedenleri, Cihaz Çalışma Şekilleri, Kontrol Listesi Başlık & Detay
- **İGDAŞ Bilgi Katalogları:** Proje Kodları, Servis Kutu Tipleri, Servis Kutu Basınçları, Sayaç Tipleri, Kullanım Tipleri, Tüketim
- **Stok/Sipariş Katalogları:** Depo Tanımları, Üretici Tanımları, Stok Tipleri, Stok Grupları 1-2-3, Stok Birimleri, Sipariş Tipleri
- **Kullanıcı/Bölüm Katalogları:** Bölümler, Kullanıcılar, Kullanıcı Tipleri
- **Vade Farkı Katalogları:** Vade Farkı Cinsleri, Vade Farkı Oranları
- **Maliyet Katalogları:** Maliyet Grupları, Maliyet Kalemleri
- **Servis Katalogları:** Servis Nedenleri
- **Şikayet Katalogları:** Şikayet Analiz Kodları
- **Sistem/Hesaplamalar:** Stok Ortalamalarını Yeniden Hesapla, Muhasebe/Stok Kayıt Kilitleme Tarihleri
- Referans Ağacı Parametreleri

### 12. Anketler
- Anketler

### 13. Raporlar (15 Yönetici & Analiz Raporu)
- Günlük Stok Raporu, Stok Sevk Planı
- Günlük Kasa Raporu, Nakit Akışı
- Satış Analizleri, Satış Analiz Raporları
- Ödenmeyen Çek/Senet Ortalama Vadeleri, Ödeme Cinslerine Göre Ortalama Vadeler
- Tekrarlayan İşler Analiz Raporları, Tamamlanan İşlerin Ortalama Kapanma Süreleri
- Servis Analiz Raporları, Şikayet Analiz Raporları
- Bölüm/Kişi Bazında Hesaplar, Kullanım Raporları, Stok Analiz Raporları

### 14. SMS
- Doğum Günü Mesajı
- Ödeme Hatırlatma Mesajı

### 15. Yardım
- Yardım İndeksi, Şifre Değiştirme, Ek Dokümanlar

---

## 3. Üst Araç Çubuğu ve Hızlı Arama

### Araç Çubuğu (15 Buton)
| Grup | Butonlar |
|---|---|
| **Kayıt İşlemleri** | `Yeni`, `Kaydet`, `Vazgeç`, `Sil` |
| **Kayıt Gezinme** | `İlk Kayıt`, `Önceki Kayıt`, `Sonraki Kayıt`, `Son Kayıt` |
| **Liste & Dışa Aktarım** | `Listele`, `Excel'e Çıkar`, `PDF'e Çıkar` |
| **Pencere & Gezinme** | `Yeni Pencere`, `Geri`, `İş Paneli`, `Yardım` |

### Hızlı Arama Seçenekleri (`Aranacak`)
`Müşteri`, `Firma/Usta`, `Telefon`, `Abone No`, `Ürün Seri No`, `Apartman`, `Site`, `Cadde`, `Sokak`

---

## 4. Sol Gezinme Ağacı (`İş Paneli`)

- **Hızlı Proje/Müşteri Arama Kutusu** (`Ara`)
- **Teklifler:** Keşif Tespiti, Keşif Yapılması, Teklif Verilir, Tüketici 1. Arama, Tekrar Arama Gerekiyor mu?, Tüketici 2. Arama, Teklif Onaylanmadı (Otomatik Kapatılır), Teklif Satışa Çevrilir ve Kapatılır
- **Satışlar (Canlı Sayaçlı İş Adımları):**
  - Muhasebe Evrak Kontrol Tarihi
  - Malzeme Sevk Tarihi `[SMS]`
  - Röleve Geliş Tarihi
  - SİDAŞ Cihaz Değişim Başvurusu
  - SİDAŞ Gaz Açma Tarihi `[SMS] [P] [A] [G]`
  - Fatura Kesme Tarihi
- **Müşteri Şikayetleri:** Şikayet Alındı, Yönlendirildi, Sorumluda İşlemde, Bitirme Onayında, Kapatıldı
- **Görüşmeler**

---

## 5. Ana Panel (`İşlemler` — 9 Açılır/Kapanır Bölüm)

1. **Duyurular** (`Yeni Duyuru`)
2. **Bekleyen Görüşmeleriniz** (`Yeni Görüşme`) — 10 sütunlu tablo
3. **Yapmanız Gereken Görevler** (`Yeni Görev`) — 13 sütunlu tablo
4. **Atadığınız Görevler** — 13 sütunlu tablo
5. **Satış İşlemleriniz** (`Yeni Satış` + tam ekran iş listesi kısayolu)
6. **Teklif İşlemleriniz** (`Yeni Teklif` + Excel/PDF dışa aktarım) — 15 sütunlu tablo
7. **Sipariş İşlemleriniz** (`Yeni Sipariş`) — 11 sütunlu tablo
8. **Aktif Kampanyalar** (`Yeni Kampanya`) — 6 sütunlu tablo
9. **Randevularınız** (`Yeni Randevu`) — 10 sütunlu tablo

---

## 6. Önerilen Bulut Mimarisi (Vercel)

| Katman | Teknoloji | Neden? |
|---|---|---|
| **Frontend + Backend** | **Next.js (App Router) + TypeScript** | Vercel'in yerel platformu; tek projede hem hızlı arayüz hem güvenli API/Server Actions |
| **Arayüz** | **Tailwind CSS + shadcn/ui** | Birebir aynı 15 menülü üst çubuk, araç çubuğu, sol ağaç ve yüksek yoğunluklu ERP tabloları; mobil/tablet ve tüm tarayıcılarda (Chrome, Edge, Safari) sorunsuz |
| **Veritabanı** | **PostgreSQL (Supabase veya Neon)** | SQL Server'daki ilişkisel yapı, cari/stok hareketleri ve `DECIMAL` finansal hassasiyet için ideal |
| **ORM** | **Prisma veya Drizzle ORM** | Tip güvenli sorgular, kolay şema yönetimi ve migration |
| **Kimlik Doğrulama & Yetki** | **Rol Bazlı Oturum (NextAuth / Supabase Auth)** | Bölüm/kullanıcı bazlı yetkiler, kayıt kilitleme tarihleri, şifre değiştirme |
| **Dışa Aktarım** | **ExcelJS (.xlsx) + PDF üretimi** | Araç çubuğundaki `Excel'e Çıkar` ve `PDF'e Çıkar` işlevleri |

---

## 7. Aşamalı Dönüşüm Yol Haritası

| Faz | Kapsam | Çıktı |
|---|---|---|
| **Faz 1 — Çekirdek Kabuk & Temel Modüller** | 15 menülü üst çubuk, 15 butonlu araç çubuğu, hızlı arama, sol İş Paneli ağacı, 9 bölümlü Ana Pano, Kullanıcı/Yetki ve Kataloglar | Tüm menülerin çalıştığı, Vercel'de yayında çalışan temel iskelet |
| **Faz 2 — CRM, Teklifler & Satış/Proje Takibi** | Müşteri kartı, Görüşmeler, Teklif kartı & iş adımları, Satış/Proje takibi (SİDAŞ/İGDAŞ iş adımları), Görevler, Randevular, Şikayetler, Servis | Saha ve satış ekibinin günlük iş akışı |
| **Faz 3 — Stok, Depo & Seri No Yönetimi** | Stok kartları, 5 tip stok fişi (Giriş/Çıkış/Transfer/İade), Siparişler, Seri No takibi, Toplu fiyat & Sayım | Depo ve sevkiyat yönetimi |
| **Faz 4 — Muhasebe & Finans (Hesaplar)** | Hesap Planı, tüm fiş türleri (Tahsilat, Ödeme, Mahsup, Usta Hakedişi, Gider, Transfer, İş Avansı, KK Tahsilat), Çek/Senet bordro/ciro/iade/takip, Günlük Kasa & Kurlar | Tam muhasebe ve cari takip |
| **Faz 5 — Raporlar, SMS & Veri Göçü** | 15+ analiz raporu, Excel/PDF çıktıları, SMS entegrasyonu ve eski SQL Server veritabanından veri aktarımı | Eski XP sunucusunun tamamen kapatılabilmesi |
