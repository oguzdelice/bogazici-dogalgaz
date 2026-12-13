import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { GasProProvider } from "@/components/GasProContext";
import { GasProShell } from "@/components/GasProShell";

export const metadata: Metadata = {
  title: {
    default: "Boğaziçi Doğalgaz — İş Takip ve Muhasebe Sistemi",
    template: "%s | Boğaziçi Doğalgaz",
  },
  description: "Boğaziçi Doğalgaz bütünleşik iş takip, stok ve muhasebe bulut yönetim sistemi",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="font-sans antialiased">
        <Suspense fallback={<div className="p-4 text-sm text-slate-500">Boğaziçi Doğalgaz yükleniyor...</div>}>
          <GasProProvider>
            <GasProShell>{children}</GasProShell>
          </GasProProvider>
        </Suspense>
      </body>
    </html>
  );
}
