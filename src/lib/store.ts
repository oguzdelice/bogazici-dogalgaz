import fs from "fs";
import path from "path";
import type { GasProData } from "@/types/gaspro";
import {
  decryptDataset,
  decryptEntityRecord,
  encryptDataset,
  encryptEntityRecord,
} from "@/lib/crypto";
import { ensureSchema, getPool, isPostgresEnabled } from "@/lib/db";

const DATA_FILE = path.join(process.cwd(), "data", "gaspro-local.json");

const INITIAL_DATA: GasProData = {
  customers: [
    {
      id: 1,
      code: "M-2026-001",
      fullName: "Ahmet Yılmaz",
      phone: "0346 221 10 20",
      mobile: "0532 411 22 33",
      aboneNo: "10045821",
      neighborhood: "İstasyon Mah.",
      street: "3. Sokak",
      avenue: "Atatürk Cad.",
      siteName: "Güneş Sitesi",
      apartment: "A Blok D:4",
      address: "İstasyon Mah. Atatürk Cad. Güneş Sitesi A Blok D:4",
      source: "Referans",
      riskType: "Normal",
      notes: "Kombi değişimi ve proje yenileme müşterisi",
      createdAt: "2026-12-01",
    },
    {
      id: 2,
      code: "M-2026-002",
      fullName: "Fatma Demir",
      phone: "0346 222 44 55",
      mobile: "0542 333 11 09",
      aboneNo: "10045912",
      neighborhood: "Kümbet Mah.",
      street: "12. Sokak",
      avenue: "Muhsin Yazıcıoğlu Bulv.",
      siteName: "Yeşil Vadi",
      apartment: "B Blok D:7",
      address: "Kümbet Mah. Yeşil Vadi B Blok D:7",
      source: "Web / Telefon",
      riskType: "Normal",
      notes: "İç tesisat + yoğuşmalı kombi montajı",
      createdAt: "2026-12-03",
    },
    {
      id: 3,
      code: "M-2026-003",
      fullName: "Mehmet Kaya",
      phone: "0346 224 78 90",
      mobile: "0505 612 88 41",
      aboneNo: "10046005",
      neighborhood: "Yenişehir Mah.",
      street: "8. Sokak",
      avenue: "Kardeşler Cad.",
      siteName: "Kardeşler Apt.",
      apartment: "No:14 D:2",
      address: "Yenişehir Mah. Kardeşler Cad. No:14 D:2",
      source: "Saha Ekibi",
      riskType: "Takipli",
      notes: "SİDAŞ gaz açma randevusu bekleniyor",
      createdAt: "2026-12-05",
    },
  ],
  sales: [
    {
      id: 1,
      saleNo: "STS-2026-501",
      customerId: 3,
      customerName: "Mehmet Kaya",
      phone: "0505 612 88 41",
      neighborhood: "Yenişehir Mah.",
      saleCode: "PROJE-DAIRE",
      saleDate: "2026-12-05",
      stageCode: 18,
      stageName: "SİDAŞ Gaz Açma Tarihi",
      igdasProjectCode: "SD-2026-8841",
      meterType: "G4",
      deviceSerialNo: "SN-2026-778912",
      totalAmount: 54000,
      paidAmount: 35000,
      salesperson: "Yönetici",
      closed: false,
      notes: "Gaz açma randevusu onaylandı, SMS gönderildi",
    },
    {
      id: 2,
      saleNo: "STS-2026-502",
      customerId: 1,
      customerName: "Ahmet Yılmaz",
      phone: "0532 411 22 33",
      neighborhood: "İstasyon Mah.",
      saleCode: "CIHAZ-DEGISIM",
      saleDate: "2026-12-09",
      stageCode: 2,
      stageName: "Muhasebe Evrak Kontrol Tarihi",
      igdasProjectCode: "SD-2026-8890",
      meterType: "G4",
      deviceSerialNo: "SN-2026-779005",
      totalAmount: 42000,
      paidAmount: 20000,
      salesperson: "Yönetici",
      closed: false,
      notes: "Sözleşme ve kimlik fotokopisi kontrol edilecek",
    },
    {
      id: 3,
      saleNo: "STS-2026-503",
      customerId: 2,
      customerName: "Fatma Demir",
      phone: "0542 333 11 09",
      neighborhood: "Kümbet Mah.",
      saleCode: "PROJE-DAIRE",
      saleDate: "2026-12-02",
      stageCode: 29,
      stageName: "Fatura Kesme Tarihi",
      igdasProjectCode: "SD-2026-8802",
      meterType: "G4",
      deviceSerialNo: "SN-2026-778510",
      totalAmount: 61500,
      paidAmount: 61500,
      salesperson: "Yönetici",
      closed: false,
      notes: "Gaz açıldı, e-Arşiv fatura kesilecek",
    },
  ],
  companies: [
    {
      id: 1,
      aktif: true,
      kod: "FRM-001",
      unvan: "Anadolu Isı A.Ş.",
      firmaTipi: "Tedarikçi",
      yetkili: "Kemal Aydın",
      telefon: "0346 225 10 10",
      cepTel: "0533 210 44 55",
      vergiDairesi: "Site V.D.",
      vergiNo: "1234567890",
      adres: "Organize Sanayi Bölgesi 2. Cad. No:18",
      aciklama: "Ana kombi ve radyatör tedarikçisi",
      createdAt: "2026-12-01",
    },
    {
      id: 2,
      aktif: true,
      kod: "UST-001",
      unvan: "Hasan Usta Tesisat Ekibi",
      firmaTipi: "Usta / Taşeron",
      yetkili: "Hasan Çelik",
      telefon: "",
      cepTel: "0544 610 33 22",
      vergiDairesi: "Kale V.D.",
      vergiNo: "9876543210",
      adres: "Merkez",
      aciklama: "İç tesisat ve kombi montaj ekibi",
      createdAt: "2026-12-01",
    },
  ],
  orders: [
    {
      id: 1,
      warehouse: "Merkez Depo",
      orderNo: "SIP-2026-044",
      orderDate: "2026-12-09",
      company: "Anadolu Isı A.Ş.",
      procedure: "Stok Tamamlama",
      jobDesc: "10 Adet 24 kW Tam Yoğuşmalı Kombi",
      dept: "Satın Alma",
      owner: "Yönetici",
      startDate: "2026-12-09",
      dueDate: "2026-12-15",
      duration: "6 Gün",
    },
  ],
  campaigns: [
    {
      id: 1,
      saleCode: "KMP-KIS-2026",
      name: "Kış Sezonu Kombi + Proje Vade Farksız 6 Taksit",
      date: "2026-11-01",
      validUntil: "2026-12-31",
      productType: "Yoğuşmalı Kombi",
    },
  ],
  announcements: [
    {
      id: 1,
      title: "Boğaziçi Doğalgaz Bulut Sistemi Devreye Alındı",
      content: "Tüm menüler, İş Paneli ve SİDAŞ iş adımları artık Chrome, Edge ve mobil cihazlardan sorunsuz çalışmaktadır.",
      author: "Sistem Yöneticisi",
      createdAt: "2026-12-12",
    },
  ],
  stocks: [
    {
      id: 1,
      code: "STK-KMB-24",
      name: "24 kW Tam Yoğuşmalı Kombi",
      unit: "ADET",
      group1: "Kombiler",
      manufacturer: "DemirDöküm",
      serialTracked: true,
      quantity: 14,
      criticalQty: 5,
      unitPrice: 28500,
      currency: "TRY",
    },
    {
      id: 2,
      code: "STK-BOR-34",
      name: "3/4 Doğalgaz Çelik Boru (6m)",
      unit: "BOY",
      group1: "Tesisat Malzemeleri",
      manufacturer: "Borusan",
      serialTracked: false,
      quantity: 85,
      criticalQty: 30,
      unitPrice: 640,
      currency: "TRY",
    },
    {
      id: 3,
      code: "STK-RAD-100",
      name: "PKKP 600x1000 Panel Radyatör",
      unit: "ADET",
      group1: "Radyatörler",
      manufacturer: "ECA",
      serialTracked: false,
      quantity: 22,
      criticalQty: 10,
      unitPrice: 3150,
      currency: "TRY",
    },
  ],
  stockVouchers: [
    {
      id: 1,
      fisTipi: "Stok GİRİŞ Fişi",
      depo: "Merkez Depo",
      tarih: "2026-12-09",
      firmaAdi: "Anadolu Isı A.Ş.",
      irsaliyeNo: "IRS-2026-881",
      irsaliyeTarihi: "2026-12-09",
      faturaNo: "FTR-2026-441",
      faturaTarihi: "2026-12-09",
      vadeGun: 30,
      kdvHesapla: true,
      cariIsle: true,
      aciklama: "5 Adet 24 kW Kombi alış girişi",
      tutar: 118750,
      iskonto: 0,
      kdv: 23750,
      genelToplam: 142500,
      createdAt: "2026-12-09",
    },
  ],
  accounts: [
    { id: 1, code: "100.01", name: "Merkez TL Kasası", type: "Kasa", debit: 142500, credit: 58000, currency: "TRY" },
    { id: 2, code: "102.01", name: "Ziraat Bankası Ticari Hesap", type: "Banka", debit: 485000, credit: 210000, currency: "TRY" },
    { id: 3, code: "120.01.001", name: "Ahmet Yılmaz (Müşteri)", type: "Müşteri", debit: 42000, credit: 20000, currency: "TRY" },
    { id: 4, code: "120.01.003", name: "Mehmet Kaya (Müşteri)", type: "Müşteri", debit: 54000, credit: 35000, currency: "TRY" },
    { id: 5, code: "320.01.010", name: "Anadolu Isı A.Ş. (Tedarikçi)", type: "Firma/Usta", debit: 120000, credit: 185000, currency: "TRY" },
  ],
  accountVouchers: [
    {
      id: 1,
      fisTuru: "Tahsilat Fişi",
      fisNo: "THS-2026-001",
      fisTarihi: "2026-12-09",
      makbuzNo: "MKB-1001",
      musteriAdi: "Ahmet Yılmaz",
      satisNo: "STS-2026-502",
      odemeCinsi: "Nakit",
      tutar: 20000,
      kdvTutari: 0,
      toplamTutar: 20000,
      aciklama: "Sözleşme peşinat tahsilatı",
      createdAt: "2026-12-09",
    },
  ],
  catalogs: [
    { id: 1, catalogKey: "musteri_kaynaklari", name: "Referans", description: "Mevcut müşteri tavsiyesi", active: true },
    { id: 2, catalogKey: "musteri_kaynaklari", name: "Web / Telefon", description: "İnternet veya çağrı merkezi", active: true },
    { id: 3, catalogKey: "musteri_kaynaklari", name: "Saha Ekibi", description: "Saha taraması", active: true },
    { id: 4, catalogKey: "igdas_sayac_tipleri", name: "G4", description: "Standart konut sayacı", active: true },
    { id: 5, catalogKey: "igdas_sayac_tipleri", name: "G6", description: "Büyük daire / işyeri sayacı", active: true },
    { id: 6, catalogKey: "depolar", name: "Merkez Depo", description: "Ana malzeme deposu", active: true },
    { id: 7, catalogKey: "depolar", name: "Servis Aracı Depo-1", description: "Mobil servis stoğu", active: true },
    { id: 8, catalogKey: "odeme_cinsleri", name: "Nakit", description: "Kasa tahsilatı", active: true },
    { id: 9, catalogKey: "odeme_cinsleri", name: "Kredi Kartı", description: "POS / Tek çekim veya taksit", active: true },
    { id: 10, catalogKey: "odeme_cinsleri", name: "Havale / EFT", description: "Banka transferi", active: true },
    { id: 11, catalogKey: "odeme_cinsleri", name: "Çek / Senet", description: "Vadeli tahsilat", active: true },
    { id: 12, catalogKey: "satis_kodlari", name: "120", description: "Kod: 120 | Kombi+Plastik Tesisat+Radyatör", active: true },
  ],
};

const ENTITY_KEYS: ReadonlyArray<keyof GasProData> = [
  "customers",
  "sales",
  "companies",
  "orders",
  "campaigns",
  "announcements",
  "stocks",
  "stockVouchers",
  "accounts",
  "accountVouchers",
  "catalogs",
];

function createEmptyData(): GasProData {
  return {
    customers: [],
    sales: [],
    companies: [],
    orders: [],
    campaigns: [],
    announcements: [],
    stocks: [],
    stockVouchers: [],
    accounts: [],
    accountVouchers: [],
    catalogs: [],
  };
}

let memoryCache: GasProData | null = null;
let lastMtimeMs = 0;

export function readData(): GasProData {
  const exists = fs.existsSync(DATA_FILE);
  if (exists) {
    try {
      const stat = fs.statSync(DATA_FILE);
      if (memoryCache && stat.mtimeMs === lastMtimeMs) {
        return memoryCache;
      }
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<GasProData>;
      const merged: GasProData = {
        ...structuredClone(INITIAL_DATA),
        ...parsed,
      };
      memoryCache = decryptDataset(merged);
      lastMtimeMs = stat.mtimeMs;
      return memoryCache;
    } catch (err) {
      console.error("[store] Mevcut veri dosyası okunamadı/parse edilemedi; dosya üzerine yazılmadı:", err);
      if (memoryCache) return memoryCache;
      return structuredClone(INITIAL_DATA);
    }
  }

  if (memoryCache) return memoryCache;
  memoryCache = structuredClone(INITIAL_DATA);
  writeData(memoryCache);
  return memoryCache;
}

export function writeData(data: GasProData): void {
  memoryCache = data;
  const dir = path.dirname(DATA_FILE);
  const tmpFile = path.join(
    dir,
    `.gaspro-local.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`
  );
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const encrypted = encryptDataset(data);
    fs.writeFileSync(tmpFile, JSON.stringify(encrypted, null, 2), "utf-8");
    fs.renameSync(tmpFile, DATA_FILE);
    lastMtimeMs = fs.statSync(DATA_FILE).mtimeMs;
  } catch (err) {
    console.error("[store] Veri dosyası yazılamadı:", err);
    try {
      if (fs.existsSync(tmpFile)) {
        fs.unlinkSync(tmpFile);
      }
    } catch {
      // ignore temp cleanup failure
    }
  }
}

export function nextId(items: { id: number }[]): number {
  return items.reduce((max, item) => (item.id > max ? item.id : max), 0) + 1;
}

export async function readDataAsync(): Promise<GasProData> {
  if (!isPostgresEnabled()) {
    return readData();
  }

  await ensureSchema();
  const pool = getPool();
  if (!pool) {
    return readData();
  }

  const res = await pool.query<{
    entity: string;
    id: number;
    data: Record<string, unknown>;
  }>(`SELECT entity, id, data FROM gaspro_records ORDER BY entity ASC, id DESC`);

  const dataset = createEmptyData();
  const validEntities = new Set<string>(ENTITY_KEYS);

  for (const row of res.rows) {
    if (!validEntities.has(row.entity)) continue;
    const key = row.entity as keyof GasProData;
    const record = row.data && typeof row.data === "object" ? row.data : { id: row.id };
    (dataset[key] as unknown as Array<Record<string, unknown>>).push(record);
  }

  return decryptDataset(dataset);
}

export async function writeDataAsync(data: GasProData): Promise<void> {
  if (!isPostgresEnabled()) {
    writeData(data);
    return;
  }

  await ensureSchema();
  const pool = getPool();
  if (!pool) {
    writeData(data);
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM gaspro_records");

    for (const entity of ENTITY_KEYS) {
      const items = (data[entity] ?? []) as unknown as Array<{ id: number } & Record<string, unknown>>;
      for (const item of items) {
        const id = Number(item.id);
        if (!Number.isFinite(id) || id <= 0) continue;
        const encrypted = encryptEntityRecord(entity, item);
        await client.query(
          `INSERT INTO gaspro_records (entity, id, data, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW())
           ON CONFLICT (entity, id) DO UPDATE
             SET data = EXCLUDED.data, updated_at = NOW()`,
          [entity, id, JSON.stringify(encrypted)]
        );
      }
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function insertEntityAsync(
  entity: keyof GasProData,
  record: Record<string, unknown>
): Promise<Record<string, unknown>> {
  if (!isPostgresEnabled()) {
    const data = readData();
    const list = data[entity] as unknown as Array<{ id: number } & Record<string, unknown>>;
    const explicitId = typeof record.id === "number" && record.id > 0 ? record.id : null;
    const newItem: Record<string, unknown> = {
      ...record,
      id: explicitId ?? nextId(list),
      createdAt:
        (typeof record.createdAt === "string" && record.createdAt) ||
        new Date().toISOString().slice(0, 10),
    };
    list.unshift(newItem as { id: number } & Record<string, unknown>);
    writeData(data);
    return newItem;
  }

  await ensureSchema();
  const pool = getPool()!;
  let targetId = typeof record.id === "number" && record.id > 0 ? record.id : 0;
  if (!targetId) {
    const maxRes = await pool.query<{ next_id: number }>(
      `SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM gaspro_records WHERE entity = $1`,
      [entity]
    );
    targetId = Number(maxRes.rows[0]?.next_id ?? 1);
  }

  const newItem: Record<string, unknown> = {
    ...record,
    id: targetId,
    createdAt:
      (typeof record.createdAt === "string" && record.createdAt) ||
      new Date().toISOString().slice(0, 10),
  };

  const encrypted = encryptEntityRecord(entity, newItem);
  await pool.query(
    `INSERT INTO gaspro_records (entity, id, data, updated_at)
     VALUES ($1, $2, $3::jsonb, NOW())
     ON CONFLICT (entity, id) DO UPDATE
       SET data = EXCLUDED.data, updated_at = NOW()`,
    [entity, targetId, JSON.stringify(encrypted)]
  );

  return newItem;
}

export async function updateEntityAsync(
  entity: keyof GasProData,
  id: number,
  patch: Record<string, unknown>
): Promise<Record<string, unknown> | null> {
  if (!Number.isFinite(id) || id <= 0) return null;

  if (!isPostgresEnabled()) {
    const data = readData();
    const list = data[entity] as unknown as Array<{ id: number } & Record<string, unknown>>;
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const merged = { ...list[idx], ...patch, id };
    list[idx] = merged;
    writeData(data);
    return merged;
  }

  await ensureSchema();
  const pool = getPool()!;
  const existingRes = await pool.query<{ data: Record<string, unknown> }>(
    `SELECT data FROM gaspro_records WHERE entity = $1 AND id = $2 LIMIT 1`,
    [entity, id]
  );
  if (existingRes.rows.length === 0) return null;

  const existingDecrypted = decryptEntityRecord(entity, existingRes.rows[0].data);
  const merged: Record<string, unknown> = { ...existingDecrypted, ...patch, id };
  const encrypted = encryptEntityRecord(entity, merged);

  await pool.query(
    `UPDATE gaspro_records
     SET data = $3::jsonb, updated_at = NOW()
     WHERE entity = $1 AND id = $2`,
    [entity, id, JSON.stringify(encrypted)]
  );

  return merged;
}

export async function bulkUpdateEntityAsync(
  entity: keyof GasProData,
  updates: Array<{ id: number; [k: string]: unknown }>
): Promise<number> {
  if (!Array.isArray(updates) || updates.length === 0) return 0;

  if (!isPostgresEnabled()) {
    const data = readData();
    const list = data[entity] as unknown as Array<{ id: number } & Record<string, unknown>>;
    const byId = new Map<number, number>();
    for (let i = 0; i < list.length; i++) {
      byId.set(list[i].id, i);
    }
    let count = 0;
    for (const upd of updates) {
      if (!upd || typeof upd !== "object") continue;
      const targetId = Number(upd.id);
      if (!targetId) continue;
      const idx = byId.get(targetId);
      if (idx !== undefined) {
        list[idx] = { ...list[idx], ...upd, id: targetId };
        count++;
      }
    }
    if (count > 0) {
      writeData(data);
    }
    return count;
  }

  await ensureSchema();
  const pool = getPool()!;
  const validUpdates = updates.filter(
    (u) => u && typeof u === "object" && Number.isFinite(Number(u.id)) && Number(u.id) > 0
  );
  if (validUpdates.length === 0) return 0;

  const ids = Array.from(new Set(validUpdates.map((u) => Number(u.id))));
  const client = await pool.connect();
  let count = 0;
  try {
    await client.query("BEGIN");
    const existingRes = await client.query<{ id: number; data: Record<string, unknown> }>(
      `SELECT id, data FROM gaspro_records WHERE entity = $1 AND id = ANY($2::int[])`,
      [entity, ids]
    );
    const existingById = new Map<number, Record<string, unknown>>();
    for (const row of existingRes.rows) {
      existingById.set(Number(row.id), decryptEntityRecord(entity, row.data));
    }

    for (const upd of validUpdates) {
      const targetId = Number(upd.id);
      const current = existingById.get(targetId);
      if (!current) continue;
      const merged: Record<string, unknown> = { ...current, ...upd, id: targetId };
      existingById.set(targetId, merged);
      const encrypted = encryptEntityRecord(entity, merged);
      await client.query(
        `UPDATE gaspro_records
         SET data = $3::jsonb, updated_at = NOW()
         WHERE entity = $1 AND id = $2`,
        [entity, targetId, JSON.stringify(encrypted)]
      );
      count++;
    }

    await client.query("COMMIT");
    return count;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteEntityAsync(
  entity: keyof GasProData,
  id: number
): Promise<boolean> {
  if (!Number.isFinite(id) || id <= 0) return false;

  if (!isPostgresEnabled()) {
    const data = readData();
    const list = data[entity] as Array<{ id: number }>;
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    const filtered = list.filter((item) => item.id !== id);
    (data as unknown as Record<string, unknown>)[entity] = filtered;
    writeData(data);
    return true;
  }

  await ensureSchema();
  const pool = getPool()!;
  const res = await pool.query(
    `DELETE FROM gaspro_records WHERE entity = $1 AND id = $2`,
    [entity, id]
  );
  return (res.rowCount ?? 0) > 0;
}
