/**
 * Sarvam AI adapter (server-only). Every function returns null when SARVAM_API_KEY is not set,
 * so callers fall back to the browser speech APIs / rule-based extraction.
 * Endpoints: https://docs.sarvam.ai — model names are env-configurable in case versions move.
 */
import { LOCALE, type Lang } from "./engine/i18n";

const BASE = "https://api.sarvam.ai";
const key = () => process.env.SARVAM_API_KEY?.trim() || "";
export const sarvamEnabled = () => key().length > 0;

const headers = () => ({ "api-subscription-key": key() });

// Sarvam's detected language -> ours. Bhojpuri/Maithili/Awadhi speakers are answered in Hindi
// (mutually intelligible, and what TTS speaks best). Unsupported languages map to null = keep current.
const LANG_FROM_CODE: Record<string, Lang> = {
  "en-IN": "en", "hi-IN": "hi", "ta-IN": "ta", "od-IN": "od", "or-IN": "od",
  "bho-IN": "hi", "mai-IN": "hi", "awa-IN": "hi",
};

export interface SttResult {
  transcript: string;
  lang: Lang | null;
  confidence: number | null;
}

/** Speech-to-text. language "unknown" lets Sarvam auto-detect on the first utterance. */
export async function sarvamStt(audio: Blob, lang: Lang | null): Promise<SttResult | null> {
  if (!sarvamEnabled()) return null;
  const form = new FormData();
  form.append("file", audio, "speech.wav");
  form.append("model", process.env.SARVAM_STT_MODEL || "saarika:v2.5");
  form.append("language_code", lang ? LOCALE[lang] : "unknown");
  const res = await fetch(`${BASE}/speech-to-text`, { method: "POST", headers: headers(), body: form });
  if (!res.ok) throw new Error(`Sarvam STT ${res.status}: ${await res.text()}`);
  const j = await res.json();
  // Sarvam returns language_probability for detection; there is no per-word confidence in the REST API,
  // so we use language_probability as a proxy when present, otherwise null ("unknown", not low).
  const conf = typeof j.language_probability === "number" ? j.language_probability : null;
  return { transcript: j.transcript ?? "", lang: LANG_FROM_CODE[j.language_code] ?? null, confidence: conf };
}

/** Text-to-speech -> MP3 bytes (≈2.3× smaller than WAV, so the voice starts sooner on slow mobile data). */
export async function sarvamTts(text: string, lang: Lang): Promise<Buffer | null> {
  if (!sarvamEnabled()) return null;
  const res = await fetch(`${BASE}/text-to-speech`, {
    method: "POST",
    headers: { ...headers(), "content-type": "application/json" },
    body: JSON.stringify({
      text: text.slice(0, 1500),
      target_language_code: LOCALE[lang],
      model: process.env.SARVAM_TTS_MODEL || "bulbul:v3",
      speaker: process.env.SARVAM_TTS_SPEAKER || "priya",
      pace: 0.95,
      speech_sample_rate: 22050,
      output_audio_codec: "mp3",
    }),
  });
  if (!res.ok) throw new Error(`Sarvam TTS ${res.status}: ${await res.text()}`);
  const j = await res.json();
  const b64: string | undefined = j.audios?.[0];
  return b64 ? Buffer.from(b64, "base64") : null;
}

/** Chat completion (OpenAI-compatible) used only for value extraction / intent fallback. */
export async function sarvamChat(system: string, user: string, timeoutMs = 4000): Promise<string | null> {
  if (!sarvamEnabled()) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}/v1/chat/completions`, {
      method: "POST",
      signal: ctrl.signal,
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({
        model: process.env.SARVAM_LLM_MODEL || "sarvam-105b",
        temperature: 0,
        max_tokens: 450,
        reasoning_effort: null, // sarvam-105b reasons by default; off = ~1.5 s and a direct JSON answer
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) return null;
    const j = await res.json();
    return j.choices?.[0]?.message?.content ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Transliterate Indic text to Latin for the PDF (official forms are filled in English capitals). */
export async function sarvamTransliterate(text: string, lang: Lang): Promise<string | null> {
  if (!sarvamEnabled() || !/[^\x00-\x7f]/.test(text)) return null;
  try {
    const res = await fetch(`${BASE}/transliterate`, {
      method: "POST",
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({ input: text, source_language_code: LOCALE[lang], target_language_code: "en-IN" }),
    });
    if (!res.ok) return null;
    const j = await res.json();
    return j.transliterated_text ?? null;
  } catch {
    return null;
  }
}
