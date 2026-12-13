import React from "react";
import type { Metadata } from "next";
import { findMenuLabelBySlug } from "@/lib/gaspro-menus";
import { ReportsModule } from "@/components/modules/ReportsModule";
import { ChequeCashModule } from "@/components/modules/ChequeCashModule";
import { StockToolsModule } from "@/components/modules/StockToolsModule";
import { GeneralToolsModule } from "@/components/modules/GeneralToolsModule";

const CHEQUE_CASH_SLUGS = new Set([
  "cek-senet-bordrosu",
  "cek-senet-bordro-listesi",
  "cek-senet-ciro",
  "cek-senet-iade",
  "cek-senet-takip",
  "odendi-makbuzu",
  "odendi-makbuz-listesi",
  "gunluk-kasa-kapatma",
]);

const STOCK_TOOL_SLUGS = new Set([
  "siparis-formu",
  "siparis-fis-listesi",
  "seri-no-sorgulama",
  "firma-seri-no",
  "toplu-fiyat-girisi",
  "stok-sayim-listesi",
  "baglanti-hesaplari",
  "stok-ortalamalari",
  "kayit-kilitleme",
]);

const GENERAL_TOOL_SLUGS = new Set([
  "kampanya-kaydi",
  "yardim-indeksi",
  "sifre-degistirme",
]);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = findMenuLabelBySlug(slug);
  return {
    title,
    description: `${title} — Boğaziçi Doğalgaz yönetim ve takip modülü`,
  };
}

export default async function DynamicModulePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const title = findMenuLabelBySlug(slug);

  if (CHEQUE_CASH_SLUGS.has(slug)) {
    return <ChequeCashModule slug={slug} title={title} />;
  }
  if (STOCK_TOOL_SLUGS.has(slug)) {
    return <StockToolsModule slug={slug} title={title} />;
  }
  if (GENERAL_TOOL_SLUGS.has(slug)) {
    return <GeneralToolsModule slug={slug} title={title} />;
  }
  return <ReportsModule slug={slug} title={title} />;
}
