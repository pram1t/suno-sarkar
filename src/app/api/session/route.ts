import { NextResponse } from "next/server";
import { startSession } from "@/lib/engine/orchestrator";
import { LANGS, type Lang } from "@/lib/engine/i18n";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { withAudio } from "@/lib/security/tts-sign";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!(await rateLimit(`session:${clientIp(req)}`, 20, 60))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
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
  return NextResponse.json(withAudio(result));
}
