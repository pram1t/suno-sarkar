import { NextResponse } from "next/server";
import { sarvamEnabled, sarvamStt } from "@/lib/sarvam";
import { LANGS, type Lang } from "@/lib/engine/i18n";

export const runtime = "nodejs";

/** Audio (16 kHz WAV from the browser) -> transcript via Sarvam. 501 tells the client to use browser STT. */
export async function POST(req: Request) {
  if (!sarvamEnabled()) return NextResponse.json({ error: "sarvam not configured" }, { status: 501 });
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
