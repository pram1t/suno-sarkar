/**
 * Signed text-to-speech URLs. /api/tts only synthesises lines the server itself produced, so nobody can
 * use our endpoint to spend Sarvam credits on arbitrary text. Signed GET URLs are also cacheable by the
 * CDN: every caller hearing "What is your full name?" in Hindi gets the same cached audio file.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Lang } from "../engine/i18n";
import type { TurnResult } from "../engine/types";

const SECRET = () => process.env.SESSION_SECRET || process.env.SARVAM_API_KEY || "suno-sarkar-local-dev";
const sig = (text: string, lang: string) => createHmac("sha256", SECRET()).update(`tts|${lang}|${text}`).digest("base64url").slice(0, 22);

export function ttsUrl(text: string, lang: Lang): string {
  return `/api/tts?l=${lang}&t=${Buffer.from(text).toString("base64url")}&s=${sig(text, lang)}`;
}

export function ttsSigOk(text: string, lang: string, s: string | null | undefined): boolean {
  if (!s) return false;
  const a = Buffer.from(s), b = Buffer.from(sig(text, lang));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Attach signed audio URLs for every line the client may speak: replies, prefetches, and the summary. */
export function withAudio<T extends Pick<TurnResult, "say" | "prefetch" | "snapshot">>(r: T): T & { audio: Record<string, string> } {
  const lang = r.snapshot.lang;
  const lines = new Set<string>([...r.say.map((s) => s.text), ...(r.prefetch ?? [])]);
  const summary = r.say.filter((s) => s.kind === "readback" || s.kind === "done").map((s) => s.text).join(" ");
  if (summary) lines.add(summary.slice(0, 1400));
  const audio: Record<string, string> = {};
  for (const t of lines) if (t) audio[`${lang}|${t}`] = ttsUrl(t, lang);
  return { ...r, audio };
}
