import { NextResponse } from "next/server";
import { sarvamEnabled, sarvamTts } from "@/lib/sarvam";
import { LANGS, type Lang } from "@/lib/engine/i18n";

export const runtime = "nodejs";

const cache = new Map<string, Buffer>(); // agent lines repeat a lot; keep TTS under the 800 ms budget

/** GET /api/tts?l=hi&t=<base64url text> — for the phone line, where Twilio <Play> fetches the audio. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const text = Buffer.from(u.searchParams.get("t") ?? "", "base64url").toString("utf8").slice(0, 1500);
  return synth(text, u.searchParams.get("l"));
}

export async function POST(req: Request) {
  const { text, lang } = await req.json();
  return synth(String(text), lang);
}

async function synth(text: string, lang: unknown) {
  if (!sarvamEnabled()) return NextResponse.json({ error: "sarvam not configured" }, { status: 501 });
  const l: Lang = LANGS.includes(lang as Lang) ? (lang as Lang) : "hi";
  const k = `${l}|${text}`;
  try {
    let wav = cache.get(k);
    if (!wav) {
      wav = (await sarvamTts(String(text), l)) ?? undefined;
      if (!wav) return NextResponse.json({ error: "no audio" }, { status: 502 });
      if (cache.size > 500) cache.delete(cache.keys().next().value!);
      cache.set(k, wav);
    }
    return new Response(new Uint8Array(wav), { headers: { "content-type": "audio/mpeg", "cache-control": "public, max-age=86400, s-maxage=31536000, immutable" } });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 502 });
  }
}
