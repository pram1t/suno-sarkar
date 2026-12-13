import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";

const timingSafeEq = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Demo inbox: the last SMS the system sent (or would have sent), numbers masked.
 * The bodies contain OTPs, so it needs ?key=DEMO_INBOX_KEY. Without a key configured it is open only
 * in local development, never on a deployed server.
 */
export async function GET(req: Request) {
  const want = process.env.DEMO_INBOX_KEY;
  const got = new URL(req.url).searchParams.get("key");
  const allowed = want ? timingSafeEq(got ?? "", want) : !process.env.VERCEL && process.env.NODE_ENV !== "production";
  if (!allowed || process.env.DEMO_INBOX === "off") return NextResponse.json({ messages: [], locked: true }, { status: 403 });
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
