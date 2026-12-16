export interface CustomerAddress {
  id: number;
  adresTipi: string;
  aboneNo: string;
  aboneDaireNo: string;
  semt: string;
  mahalle: string;
  cadde: string;
  sokak: string;
  site: string;
  apartman: string;
  kapiNo: string;
  daireNo: string;
  postaKodu: string;
  ilce: string;
  il: string;
  ulke: string;
  telefon: string;
}

export interface Customer {
  id: number;
  code: string;
  fullName: string;
  aktif?: boolean;
  tuketiciKlupNo?: string;
  satici?: string;
  firmaUnvan?: string;
  altBayi?: string;
  pozisyonu?: string;
  source: string;
  musteriTipi?: "Bireysel" | "Apartman" | "Site";
  grupMusteri?: string;
  phone: string;
  phone2?: string;
  isTel?: string;
  mobile: string;
  fax?: string;
  email?: string;
  web?: string;
  tcKimlikNo?: string;
  babaAdi?: string;
  anneAdi?: string;
  dogumYeri?: string;
  dogumTarihi?: string;
  cinsiyeti?: "Kadın" | "Erkek" | "";
  medeniHali?: "Evli" | "Bekar" | "";
  evlilikTarihi?: string;
  cocukSayisi?: string;
  meslegi?: string;
  egitimDurumu?: string;
  referans?: string;
  hatirli?: boolean;
  riskType: string;
  vergiDairesi?: string;
  vergiNo?: string;
  aboneNo: string;
  aboneDaireNo?: string;
  semt?: string;
  neighborhood: string;
  street: string;
  avenue: string;
  siteName: string;
  apartment: string;
  kapiNo?: string;
  daireNo?: string;
  postaKodu?: string;
  ilce?: string;
  il?: string;
  ulke?: string;
  address: string;
  notes: string;
  createdAt: string;
  addresses?: CustomerAddress[];
}

export interface SaleStepRow {
  id: number;
  isTanimi: string;
  sorumluBolum: string;
  isiYapan: string;
  tarih: string;
  terminTarihi: string;
  tamamlandi: boolean;
}

export interface SaleMaterialRow {
  id: number;
  stokKodu: string;
  adi: string;
  ozellikleri: string;
  miktar: number;
  sevkTarihi: string;
  seriNo: string;
  konumu: string;
  tutari: number;
}

export interface SalePaymentRow {
  id: number;
  vade: string;
  tutar: number;
  belgeNo: string;
  aciklama: string;
  cins: string;
  odendi?: boolean;
  odemeTarihi?: string;
}

export interface Sale {
  id: number;
  aktif?: boolean;
  saleNo: string;
  customerId: number;
  customerName: string;
  phone: string;
  neighborhood: string;
  saleCode: string;
  satisIsAdi?: string;
  saleDate: string;
  anlasmaTarihi?: string;
  imalatBaslangic?: string;
  imalatBitis?: string;
  ustasi?: string;
  cihazCalisma?: string;
  sozlesmeKocanNo?: string;
  aboneNo?: string;
  aboneDaireNo?: string;
  satisAdresi?: string;
  tavsiyeEden?: string;
  odemeSekli?: string;
  kabulOdemeSekli?: "Peşin" | "Vadeli";
  pesinat?: number;
  taksitSayisi?: number;
  pesinToplam?: number;
  vadeliToplam?: number;
  malMaliyeti?: number;
  dahiliGider?: number;
  hariciGider?: number;
  vadeFarki?: number;
  faturaNo?: string;
  faturaTarihi?: string;
  fiiliSevkTarihi?: string;
  steps?: SaleStepRow[];
  materials?: SaleMaterialRow[];
  payments?: SalePaymentRow[];
  stageCode: number;
  stageName: string;
  igdasProjectCode: string;
  meterType: string;
  deviceSerialNo: string;
  totalAmount: number;
  paidAmount: number;
  salesperson: string;
  beklemede?: boolean;
  iptal?: boolean;
  closed: boolean;
  notes: string;
}

export interface CompanyRecord {
  id: number;
  aktif: boolean;
  kod: string;
  unvan: string;
  firmaTipi: string;
  yetkili: string;
  telefon: string;
  cepTel: string;
  vergiDairesi: string;
  vergiNo: string;
  adres: string;
  aciklama: string;
  createdAt: string;
}

export interface OrderItem {
  id: number;
  warehouse: string;
  orderNo: string;
  orderDate: string;
  company: string;
  procedure: string;
  jobDesc: string;
  dept: string;
  owner: string;
  startDate: string;
  dueDate: string;
  duration: string;
}

export interface CampaignItem {
  id: number;
  saleCode: string;
  name: string;
  date: string;
  validUntil: string;
  productType: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  content: string;
  author: string;
  createdAt: string;
}

export interface StockItem {
  id: number;
  aktif?: boolean;
  code: string;
  name: string;
  ozellik?: string;
  unit: string;
  stokTipi?: string;
  group1: string;
  group2?: string;
  group3?: string;
  barkod?: string;
  orjinalBarkod?: string;
  orjinalKodu?: string;
  orjinalAdi?: string;
  manufacturer: string;
  maxIndirimOrani?: number;
  bayiIndirimOrani?: number;
  kdvOrani?: number;
  asgariTeklifSayisi?: number;
  teklifteFiyatsiz?: boolean;
  serialTracked: boolean;
  altSatisAc?: boolean;
  sonAlisFiyati?: number;
  sonAlisTarihi?: string;
  ortalamaAlisFiyati?: number;
  depoFiyati?: number;
  altBayiFiyati?: number;
  garantiSuresi?: string;
  ranza?: string;
  raf?: string;
  quantity: number;
  criticalQty: number;
  unitPrice: number;
  currency: string;
  aciklama?: string;
}

export interface StockVoucherLine {
  id: number;
  stokKodu: string;
  stokAdi: string;
  seriNo: string;
  miktar: number;
  birimFiyat: number;
  iskontoOrani: number;
  kdvOrani: number;
  tutar: number;
  kdvTutari: number;
  toplamTutar: number;
}

export interface StockVoucher {
  id: number;
  fisTipi: "Stok GİRİŞ Fişi" | "Stok ÇIKIŞ Fişi" | "Karşı Depoya TRANSFER Fişi" | "Karşı Depodan TRANSFER Fişi" | "İade Giriş Fişi";
  depo: string;
  karsiDepo?: string;
  tarih: string;
  siparisNo?: string;
  firmaAdi?: string;
  musteriAdi?: string;
  projeNo?: string;
  irsaliyeNo?: string;
  irsaliyeTarihi?: string;
  faturaNo?: string;
  faturaTarihi?: string;
  vadeGun?: number;
  kdvHesapla?: boolean;
  cariIsle?: boolean;
  ustasi?: string;
  sevkAdresi?: string;
  aciklama?: string;
  lines?: StockVoucherLine[];
  tutar: number;
  iskonto: number;
  kdv: number;
  genelToplam: number;
  createdAt: string;
}

export interface AccountItem {
  id: number;
  aktif?: boolean;
  code: string;
  name: string;
  type: "Kasa" | "Banka" | "Müşteri" | "Firma/Usta" | "Gider" | "Gelir";
  maliyetGrubu?: string;
  debit: number;
  credit: number;
  currency: string;
}

export interface AccountVoucher {
  id: number;
  fisTuru: string; // Tahsilat Fişi, Ödeme Fişi, Hesap (Mahsup) Fişi, Usta Hakedişi, Gider Fişi, Transfer Fişi, vb.
  fisNo: string;
  fisTarihi: string;
  makbuzNo?: string;
  belgeNo?: string;
  belgeTarihi?: string;
  borcluHesapKodu?: string;
  borcluHesapAdi?: string;
  alacakliHesapKodu?: string;
  alacakliHesapAdi?: string;
  musteriAdi?: string;
  firmaAdi?: string;
  satisNo?: string;
  odemeCinsi?: string;
  banka?: string;
  senetSubesi?: string;
  vade?: string;
  bankayaVerilmesin?: boolean;
  dovizli?: boolean;
  dovizCinsi?: string;
  dovizKuru?: number;
  tutar: number;
  kdvTutari: number;
  toplamTutar: number;
  aciklama?: string;
  createdAt: string;
}

export interface CatalogItem {
  id: number;
  catalogKey: string;
  name: string;
  description: string;
  active: boolean;
}

export interface GasProData {
  customers: Customer[];
  sales: Sale[];
  companies: CompanyRecord[];
  orders: OrderItem[];
  campaigns: CampaignItem[];
  announcements: AnnouncementItem[];
  stocks: StockItem[];
  stockVouchers: StockVoucher[];
  accounts: AccountItem[];
  accountVouchers: AccountVoucher[];
  catalogs: CatalogItem[];
}
