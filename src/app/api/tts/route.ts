import { NextResponse } from "next/server";
import { sarvamEnabled, sarvamTts } from "@/lib/sarvam";
import { LANGS, type Lang } from "@/lib/engine/i18n";

export const runtime = "nodejs";

const cache = new Map<string, Buffer>(); // agent lines repeat a lot; keep TTS under the 800 ms budget

export async function POST(req: Request) {
  if (!sarvamEnabled()) return NextResponse.json({ error: "sarvam not configured" }, { status: 501 });
  const { text, lang } = await req.json();
  const l: Lang = LANGS.includes(lang) ? lang : "hi";
  const k = `${l}|${text}`;
  try {
    let wav = cache.get(k);
    if (!wav) {
      wav = (await sarvamTts(String(text), l)) ?? undefined;
      if (!wav) return NextResponse.json({ error: "no audio" }, { status: 502 });
      if (cache.size > 500) cache.delete(cache.keys().next().value!);
      cache.set(k, wav);
    }
    return new Response(new Uint8Array(wav), { headers: { "content-type": "audio/mpeg", "cache-control": "public, max-age=86400" } });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 502 });
  }
}
