import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { readDataAsync } from "@/lib/store";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  const data = await readDataAsync();
  const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const mode = (req.nextUrl.searchParams.get("mode") || "M").toUpperCase();

  if (q) {
    let customers: typeof data.customers = [];
    let sales: typeof data.sales = [];
    let companies: typeof data.companies = [];

    switch (mode) {
      case "M": // Müşteri
        customers = (data.customers || []).filter(
          (c) =>
            (c.fullName || "").toLowerCase().includes(q) ||
            (c.code || "").toLowerCase().includes(q)
        );
        break;
      case "F": // Firma/Usta (yalnızca Firmalar/Ustalar)
        companies = (data.companies || []).filter(
          (f) =>
            (f.unvan || "").toLowerCase().includes(q) ||
            (f.yetkili || "").toLowerCase().includes(q) ||
            (f.kod || "").toLowerCase().includes(q)
        );
        break;
      case "L": // Telefon
        customers = (data.customers || []).filter(
          (c) =>
            (c.mobile || "").toLowerCase().includes(q) ||
            (c.isTel || "").toLowerCase().includes(q) ||
            (c.phone || "").toLowerCase().includes(q)
        );
        break;
      case "N": // Abone No
        customers = (data.customers || []).filter((c) =>
          (c.aboneNo || "").toLowerCase().includes(q)
        );
        break;
      case "U": // Ürün Seri No
        sales = (data.sales || []).filter((s) =>
          (s.deviceSerialNo || "").toLowerCase().includes(q)
        );
        break;
      case "A": // Apartman
        customers = (data.customers || []).filter((c) =>
          (c.apartment || "").toLowerCase().includes(q)
        );
        break;
      case "T": // Site
        customers = (data.customers || []).filter((c) =>
          (c.siteName || "").toLowerCase().includes(q)
        );
        break;
      case "C": // Cadde
        customers = (data.customers || []).filter((c) =>
          (c.avenue || "").toLowerCase().includes(q)
        );
        break;
      case "O": // Sokak
        customers = (data.customers || []).filter((c) =>
          (c.street || "").toLowerCase().includes(q)
        );
        break;
      default:
        break;
    }

    return NextResponse.json({
      mode,
      q,
      customers,
      sales,
      companies,
      accounts: [],
    });
  }

  // Compute live sidebar tree counts
  const saleCounts: Record<number, number> = {};
  for (const s of data.sales) {
    if (!s.closed) {
      saleCounts[s.stageCode] = (saleCounts[s.stageCode] || 0) + 1;
    }
  }

  return NextResponse.json({
    data,
    counts: {
      sales: saleCounts,
    },
  });
}
