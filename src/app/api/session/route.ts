import { NextResponse } from "next/server";
import { startSession } from "@/lib/engine/orchestrator";
import { LANGS, type Lang } from "@/lib/engine/i18n";
import { exportCarry } from "@/lib/carry";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { deviceId?: unknown; lang?: unknown; fresh?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const { deviceId, lang, fresh } = body;
  if (!deviceId || typeof deviceId !== "string" || deviceId.length > 100) {
    return NextResponse.json({ error: "deviceId required" }, { status: 400 });
  }
  // fresh: "start over" — abandon any unfinished form instead of offering to resume it
  const result = await startSession(deviceId, LANGS.includes(lang as Lang) ? (lang as Lang) : "en", fresh === true);
  return NextResponse.json({ ...result, carry: await exportCarry(result.sessionId) });
}
