import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: session.uid,
      username: session.username,
      fullName: session.fullName,
      role: session.role,
    },
  });
}
