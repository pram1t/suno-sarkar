import { prisma } from "@/lib/db";
import { sarvamEnabled } from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Liveness + dependency check for load balancers / uptime monitors. 503 when the database is down. */
export async function GET() {
  const t = Date.now();
  let db: { ok: boolean; ms: number; error?: string };
  try {
    await prisma.$queryRaw`SELECT 1`;
    db = { ok: true, ms: Date.now() - t };
  } catch (e) {
    db = { ok: false, ms: Date.now() - t, error: String(e).slice(0, 120) };
  }
  const body = {
    ok: db.ok,
    db,
    speech: sarvamEnabled() ? "sarvam" : "browser-fallback",
    phone: process.env.TWILIO_ACCOUNT_SID ? "twilio" : "off",
    region: process.env.VERCEL_REGION ?? "local",
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
  };
  return Response.json(body, { status: db.ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
