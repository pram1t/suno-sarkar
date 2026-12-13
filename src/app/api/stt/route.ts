import { NextResponse } from "next/server";
import { sarvamEnabled, sarvamStt } from "@/lib/sarvam";
import { LANGS, type Lang } from "@/lib/engine/i18n";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

/** Audio (16 kHz WAV from the browser) -> transcript via Sarvam. 501 tells the client to use browser STT. */
export async function POST(req: Request) {
  if (!sarvamEnabled()) return NextResponse.json({ error: "sarvam not configured" }, { status: 501 });
  // speech-to-text is the most expensive call per turn; cap it per IP so a script can't drain the quota
  if (!(await rateLimit(`stt:${clientIp(req)}`, 40, 60))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const form = await req.formData();
  const audio = form.get("audio");
  const langRaw = form.get("lang");
  const lang = LANGS.includes(langRaw as Lang) ? (langRaw as Lang) : null;
  if (!(audio instanceof Blob)) return NextResponse.json({ error: "audio required" }, { status: 400 });
  try {
    const started = Date.now();
    const r = await sarvamStt(audio, lang);
    return NextResponse.json({ ...r, ms: Date.now() - started });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 502 });
  }
}
