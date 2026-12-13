import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Demo inbox: the last SMS the system sent (or would have sent), numbers masked. Off unless DEMO_INBOX != "off". */
export async function GET() {
  if (process.env.DEMO_INBOX === "off") return NextResponse.json({ messages: [] });
  const rows = await prisma.smsOutbox.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
  return NextResponse.json({
    messages: rows.map((r) => ({
      id: r.id,
      to: r.to.replace(/\d(?=\d{4})/g, "•"),
      body: r.body,
      kind: r.kind,
      status: r.status,
      error: r.error,
      at: r.createdAt,
    })),
  });
}
