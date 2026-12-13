/* eslint-disable @typescript-eslint/no-explicit-any -- Exotel event JSON is loosely shaped; fields are read defensively */
/**
 * Exotel Voicebot bridge — puts the Suno Sarkar phone line on an Indian number.
 *
 * Exotel's Voicebot applet opens a WebSocket to this server for every call and streams the caller's
 * audio (8 kHz, 16-bit PCM or μ-law, base64) plus keypad presses; we stream the agent's voice back.
 * Everything conversational is the SAME code the Twilio line uses (src/lib/phone/controller.ts):
 * this bridge only turns audio into the "speech / digits" events Twilio would have posted, and the
 * controller's TwiML reply back into audio. State lives in Postgres, so hang-up + call-back works
 * across both carriers.
 *
 *   npx tsx bridge/exotel-bridge.ts            # ws://localhost:8090  (expose via a tunnel as wss://)
 */
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";

// ---------------------------------------------------------------- env (.env, DB = Supabase)
for (const line of readFileSync(join(process.cwd(), ".env"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
}
if (process.env.SUPABASE_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.SUPABASE_DATABASE_URL;
  process.env.DIRECT_URL = process.env.SUPABASE_DIRECT_URL;
}
process.env.TWILIO_SKIP_SIGNATURE = "1"; // not a Twilio request; the controller is called in-process
const PORT = Number(process.env.BRIDGE_PORT ?? 8090);
const ORIGIN = process.env.PUBLIC_BASE_URL || "https://sunosarkar.vercel.app";

type Lang = "en" | "hi" | "ta" | "od";
const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", ta: "ta-IN", od: "od-IN" };

// ---------------------------------------------------------------- audio helpers

const RATE = 8000;

function mulawDecode(u: number): number {
  u = ~u & 0xff;
  const sign = u & 0x80, exp = (u >> 4) & 0x07, man = u & 0x0f;
  const s = (((man << 3) + 0x84) << exp) - 0x84;
  return sign ? -s : s;
}

function toPcm16(buf: Buffer, encoding: string): Int16Array {
  if (/mu-?law|ulaw|pcmu/i.test(encoding)) {
    const out = new Int16Array(buf.length);
    for (let i = 0; i < buf.length; i++) out[i] = mulawDecode(buf[i]);
    return out;
  }
  return new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + (buf.length & ~1)));
}

function rms(s: Int16Array): number {
  let acc = 0;
  for (let i = 0; i < s.length; i++) acc += s[i] * s[i];
  return Math.sqrt(acc / Math.max(1, s.length));
}

function wav(pcm: Int16Array, rate = RATE): Buffer {
  const b = Buffer.alloc(44 + pcm.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36);
  b.writeUInt32LE(pcm.length * 2, 40);
  Buffer.from(pcm.buffer, pcm.byteOffset, pcm.length * 2).copy(b, 44);
  return b;
}

/** PCM payload of a WAV file (skips to the "data" chunk) */
function wavData(w: Buffer): Buffer {
  let off = 12;
  while (off + 8 <= w.length) {
    const id = w.toString("ascii", off, off + 4), size = w.readUInt32LE(off + 4);
    if (id === "data") return w.subarray(off + 8, off + 8 + size);
    off += 8 + size + (size & 1);
  }
  return w.subarray(44);
}

// ---------------------------------------------------------------- Sarvam (8 kHz for the phone line)

const ttsCache = new Map<string, Buffer>();
async function tts8k(text: string, lang: Lang): Promise<Buffer> {
  const k = `${lang}|${text}`;
  const hit = ttsCache.get(k);
  if (hit) return hit;
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY ?? "", "content-type": "application/json" },
    body: JSON.stringify({
      text: text.slice(0, 1500),
      target_language_code: LOCALE[lang],
      model: process.env.SARVAM_TTS_MODEL || "bulbul:v3",
      speaker: process.env.SARVAM_TTS_SPEAKER || "priya",
      pace: 0.95,
      speech_sample_rate: RATE,
      output_audio_codec: "wav",
    }),
  });
  if (!res.ok) throw new Error(`TTS ${res.status} ${await res.text()}`);
  const j = (await res.json()) as { audios?: string[] };
  const pcm = Buffer.concat((j.audios ?? []).map((a) => wavData(Buffer.from(a, "base64"))));
  if (ttsCache.size > 2000) ttsCache.delete(ttsCache.keys().next().value!);
  ttsCache.set(k, pcm);
  return pcm;
}

async function stt(pcm: Int16Array, lang: Lang): Promise<{ text: string; confidence?: number }> {
  const fd = new FormData();
  fd.append("file", new Blob([new Uint8Array(wav(pcm))], { type: "audio/wav" }), "a.wav");
  fd.append("model", process.env.SARVAM_STT_MODEL || "saarika:v2.5");
  fd.append("language_code", LOCALE[lang]);
  const res = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY ?? "" },
    body: fd,
  });
  if (!res.ok) {
    console.error("STT", res.status, await res.text());
    return { text: "" };
  }
  const j = (await res.json()) as { transcript?: string };
  return { text: (j.transcript ?? "").trim(), confidence: 0.9 };
}

/** split a reply into sentences (Devanagari danda, ?, !, .), merging very short pieces */
function splitSentences(text: string): string[] {
  const raw = text.split(/(?<=[।?!.])\s+/).map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  for (const s of raw) {
    if (out.length && (out[out.length - 1].length < 25 || s.length < 12)) out[out.length - 1] += " " + s;
    else out.push(s);
  }
  return out.length ? out : [text];
}

const ACK: Record<Lang, string> = { hi: "जी।", en: "Okay.", ta: "சரி.", od: "ହଁ।" };
const ACK_CACHE = new Map<Lang, Buffer>();

/** synthesise every fixed line once at startup, so menus, questions and hints play instantly */
async function prewarm() {
  const t0 = Date.now();
  const { PHONE } = await import("../src/lib/phone/lines");
  const lines = new Set<string>();
  const add = (text: string, lang: Lang) => splitSentences(text).forEach((p) => lines.add(`${lang}\u0000${p}`));
  for (const lang of ["hi", "en", "ta"] as Lang[]) {
    for (const v of Object.values(PHONE)) if (!/\{/.test(v[lang])) add(v[lang], lang);
    for (const f of ["mudra", "pm_kisan", "widow_pension"]) {
      const d = JSON.parse(readFileSync(join(process.cwd(), "data", "schemes", `${f}.json`), "utf8"));
      for (const fld of d.fields ?? []) if (typeof fld === "object" && fld.plainQuestion?.[lang]) add(fld.plainQuestion[lang], lang);
      if (d.criteria?.[lang]) add(d.criteria[lang], lang); // eligibility read out before every form
    }
    const shared = JSON.parse(readFileSync(join(process.cwd(), "data", "schemes", "_fields.json"), "utf8"));
    for (const [k, fld] of Object.entries<any>(shared)) if (k !== "_comment" && fld.plainQuestion?.[lang]) add(fld.plainQuestion[lang], lang);
    ACK_CACHE.set(lang, await tts8k(ACK[lang], lang).catch(() => Buffer.alloc(0)));
  }
  const todo = [...lines];
  let done = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (todo.length) {
        const [lang, text] = todo.shift()!.split("\u0000") as [Lang, string];
        await tts8k(text, lang).catch(() => {});
        done++;
      }
    }),
  );
  console.log(`prewarmed ${done} phone lines in ${Date.now() - t0} ms`);
}

// ---------------------------------------------------------------- controller reply (TwiML) → actions

interface Reply {
  text: string;
  lang: Lang;
  step: string | null; // null = no further input (hang up after speaking)
  numDigits?: number;
  hangup: boolean;
}

function parseTwiml(xml: string): Reply {
  const parts: string[] = [];
  let lang: Lang = "hi";
  for (const m of xml.matchAll(/<Play>([^<]+)<\/Play>|<Say language="([^"]+)">([^<]+)<\/Say>/g)) {
    if (m[1]) {
      const u = new URL(m[1].replace(/&amp;/g, "&"), "http://x");
      lang = (u.searchParams.get("l") as Lang) ?? lang;
      parts.push(Buffer.from(u.searchParams.get("t") ?? "", "base64url").toString("utf8"));
    } else {
      lang = (Object.entries(LOCALE).find(([, v]) => v === m[2])?.[0] as Lang) ?? lang;
      parts.push(m[3].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"'));
    }
  }
  const g = xml.match(/<Gather[^>]*action="([^"]+)"[^>]*>/);
  const step = g ? new URL(g[1].replace(/&amp;/g, "&"), "http://x").searchParams.get("step") : null;
  const nd = g?.[0].match(/numDigits="(\d+)"/);
  return { text: parts.join(" ").trim(), lang, step, numDigits: nd ? Number(nd[1]) : undefined, hangup: xml.includes("<Hangup/>") };
}

// ---------------------------------------------------------------- one call

// loaded after the env above is set, so Prisma connects to the right database
let onIncoming: typeof import("../src/lib/phone/controller").onIncoming;
let onTurn: typeof import("../src/lib/phone/controller").onTurn;

function e164(raw: string): string {
  const d = (raw ?? "").replace(/\D/g, "");
  return d.length >= 10 ? `+91${d.slice(-10)}` : `+${d}`;
}

class Call {
  streamSid = "";
  callSid = "";
  phone = "";
  encoding = "raw/slin";
  step: string | null = null;
  numDigits?: number;
  lang: Lang = "hi";
  speaking = false;
  busy = false;
  closed = false;
  digits = "";
  digitTimer?: NodeJS.Timeout;
  idleTimer?: NodeJS.Timeout;
  speakTimer?: NodeJS.Timeout;
  // VAD
  floor = 300;
  voiced = 0;
  silenceMs = 0;
  inSpeech = false;
  captured: Int16Array[] = [];
  preroll: Int16Array[] = [];
  markN = 0;
  bargeMs = 0;

  constructor(private ws: WebSocket) {}

  send(o: unknown) {
    if (this.ws.readyState === this.ws.OPEN) this.ws.send(JSON.stringify(o));
  }

  log(...a: unknown[]) {
    console.log(`[${this.phone.slice(-4) || "????"}]`, ...a);
  }

  async start(msg: Record<string, any>) {
    const s = msg.start ?? msg;
    this.streamSid = msg.stream_sid ?? s.stream_sid ?? "";
    this.callSid = s.call_sid ?? s.callSid ?? this.streamSid;
    this.phone = e164(s.from ?? s.custom_parameters?.from ?? "");
    this.encoding = String(s.media_format?.encoding ?? "raw/slin");
    this.log("call start", this.callSid, this.encoding, s.media_format?.sample_rate);
    await this.run(() => onIncoming(this.ev({})));
  }

  ev(extra: { speech?: string; confidence?: number; digits?: string }) {
    return { phone: this.phone, callSid: this.callSid, origin: ORIGIN, ...extra };
  }

  /** run one controller step and speak its reply */
  async run(fn: () => Promise<Response>) {
    if (this.busy || this.closed) return;
    this.busy = true;
    clearTimeout(this.idleTimer);
    try {
      const r = parseTwiml(await (await fn()).text());
      this.step = r.step;
      this.numDigits = r.numDigits;
      this.lang = r.lang;
      this.log("🤖", r.text.slice(0, 120));
      await this.speak(r.text, r.lang);
      if (r.hangup || !r.step) {
        // let the last words finish, then end the stream (the flow's next applet hangs up)
        setTimeout(() => this.ws.close(), 600);
      }
    } catch (e) {
      console.error("turn failed", e);
      await this.speak("Maaf kijiye, ek pal. Kripya phir se boliye.", "hi").catch(() => {});
    } finally {
      this.busy = false;
    }
  }

  /** queue raw audio to the caller; tracks when the queue will have finished playing */
  playEnd = 0;
  play(pcm: Buffer) {
    if (!pcm.length) return;
    this.speaking = true;
    // 100 ms chunks (multiples of 320 bytes, as Exotel requires)
    for (let off = 0; off < pcm.length; off += 1600) {
      this.send({ event: "media", stream_sid: this.streamSid, media: { payload: pcm.subarray(off, off + 1600).toString("base64") } });
    }
    this.playEnd = Math.max(Date.now(), this.playEnd) + (pcm.length / 2 / RATE) * 1000;
  }

  /**
   * Speak sentence by sentence: every sentence is synthesised in parallel, and the first one starts
   * playing as soon as it is ready instead of waiting for the whole reply (the biggest latency win).
   */
  async speak(text: string, lang: Lang) {
    if (!text) return this.listen();
    const t0 = Date.now();
    this.resetVad();
    this.bargeMs = 0;
    this.preroll = [];
    const parts = splitSentences(text);
    const jobs = parts.map((p) => tts8k(p, lang).catch(() => Buffer.alloc(0)));
    for (let i = 0; i < jobs.length; i++) {
      const pcm = await jobs[i];
      if (i === 0) this.log(`⏱ first audio ${Date.now() - t0} ms (${parts.length} sentence${parts.length > 1 ? "s" : ""})`);
      if (this.closed) return;
      this.play(pcm);
    }
    const name = `say-${++this.markN}`;
    this.send({ event: "mark", stream_sid: this.streamSid, mark: { name } });
    // fall back to the queued audio length in case the mark echo never comes
    clearTimeout(this.speakTimer);
    this.speakTimer = setTimeout(() => this.doneSpeaking(name), Math.max(0, this.playEnd - Date.now()) + 600);
  }

  doneSpeaking(name: string) {
    if (!this.speaking || name !== `say-${this.markN}`) return;
    clearTimeout(this.speakTimer);
    this.speaking = false;
    this.listen();
  }

  listen() {
    this.resetVad();
    clearTimeout(this.idleTimer);
    if (!this.step || this.closed) return;
    // nothing said or typed for 8 s → the controller's "silence" path (repeat, then goodbye)
    // the OTP may still be arriving by SMS: give it longer before the silence path
    this.idleTimer = setTimeout(() => this.submit({}), this.step === "otp" ? 20000 : 8000);
  }

  resetVad() {
    this.voiced = 0;
    this.silenceMs = 0;
    this.inSpeech = false;
    this.captured = [];
  }

  onMedia(payload: string) {
    if (this.busy || !this.step) return;
    const pcm = toPcm16(Buffer.from(payload, "base64"), this.encoding);
    const frameMs = (pcm.length / RATE) * 1000;
    if (this.speaking) {
      // voice barge-in: clear, sustained speech from the caller (well above the line noise and any
      // echo of our own voice) stops the agent mid-sentence and is captured as the answer — e.g.
      // "nahi" in the middle of "koi aur form bharna hai?"
      const lv = rms(pcm);
      this.preroll.push(pcm);
      if (this.preroll.length > 15) this.preroll.shift();
      this.bargeMs = lv > Math.max(1600, this.floor * 5) ? this.bargeMs + frameMs : Math.max(0, this.bargeMs - frameMs / 2);
      if (this.bargeMs < 320) return;
      this.send({ event: "clear", stream_sid: this.streamSid });
      this.markN++; // ignore the echo of the interrupted mark
      clearTimeout(this.speakTimer);
      this.speaking = false;
      this.playEnd = Date.now();
      this.bargeMs = 0;
      this.log("✋ barge-in");
      clearTimeout(this.idleTimer);
      this.resetVad();
      this.inSpeech = true;
      this.captured = [...this.preroll];
      return;
    }
    const level = rms(pcm);
    const loud = level > Math.max(700, this.floor * 3);
    if (!this.inSpeech) {
      this.floor = this.floor * 0.95 + Math.min(level, 3000) * 0.05;
      this.preroll.push(pcm);
      if (this.preroll.length > 15) this.preroll.shift();
      this.voiced = loud ? this.voiced + frameMs : 0;
      if (this.voiced >= 120) {
        this.inSpeech = true;
        clearTimeout(this.idleTimer);
        this.captured = [...this.preroll];
      }
      return;
    }
    this.captured.push(pcm);
    this.silenceMs = loud ? 0 : this.silenceMs + frameMs;
    const total = this.captured.reduce((n, c) => n + c.length, 0) / RATE;
    // digits are said with pauses; everything else ends after a short breath
    const endAfter = this.step === "otp" ? 1100 : 700;
    if (this.silenceMs >= endAfter || total > 15) void this.finishUtterance();
  }

  async finishUtterance() {
    const chunks = this.captured;
    this.resetVad();
    const n = chunks.reduce((a, c) => a + c.length, 0);
    const all = new Int16Array(n);
    let o = 0;
    for (const c of chunks) {
      all.set(c, o);
      o += c.length;
    }
    if (n < RATE * 0.35) return this.listen(); // a click / breath, not speech
    this.busy = true;
    // a short "जी…" right away, so the caller never hears dead air while we transcribe + think
    if (this.step === "engine") {
      const ack = ACK_CACHE.get(this.lang);
      if (ack) this.play(ack);
    }
    const t0 = Date.now();
    const { text, confidence } = await stt(all, this.lang);
    this.busy = false;
    this.log("🗣", text || "(nothing recognised)", `⏱ stt ${Date.now() - t0} ms`);
    if (!text) return this.listen();
    const t1 = Date.now();
    await this.submit({ speech: text, confidence });
    this.log(`⏱ turn ${Date.now() - t1} ms`);
  }

  onDtmf(d: string) {
    if (this.speaking) {
      // keypad while the agent talks = barge-in: cut the audio and take the key
      this.send({ event: "clear", stream_sid: this.streamSid });
      this.speaking = false;
      clearTimeout(this.speakTimer);
    }
    clearTimeout(this.idleTimer);
    clearTimeout(this.digitTimer);
    if (d === "#") return void this.submitDigits();
    this.digits += d;
    if (this.numDigits && this.digits.length >= this.numDigits) return void this.submitDigits();
    this.digitTimer = setTimeout(() => void this.submitDigits(), 2500);
  }

  async submitDigits() {
    clearTimeout(this.digitTimer);
    const digits = this.digits;
    this.digits = "";
    if (digits) {
      this.log("⌨", digits);
      await this.submit({ digits });
    }
  }

  async submit(ev: { speech?: string; confidence?: number; digits?: string }) {
    if (!this.step) return;
    const step = this.step;
    await this.run(() => onTurn(step, { ...this.ev(ev), silent: !ev.speech && !ev.digits }));
  }
}

// ---------------------------------------------------------------- server

const server = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/plain" });
  res.end("Suno Sarkar Exotel bridge: OK\n");
});
const wss = new WebSocketServer({ server });
wss.on("connection", (ws) => {
  const call = new Call(ws);
  ws.on("message", (raw) => {
    let msg: Record<string, any>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    switch (msg.event) {
      case "start":
        void call.start(msg);
        break;
      case "media":
        call.onMedia(msg.media?.payload ?? "");
        break;
      case "dtmf":
        call.onDtmf(String(msg.dtmf?.digit ?? msg.digit ?? ""));
        break;
      case "mark":
        call.doneSpeaking(String(msg.mark?.name ?? ""));
        break;
      case "stop":
        call.closed = true;
        call.log("call end");
        break;
    }
  });
  ws.on("close", () => (call.closed = true));
});
void import("../src/lib/phone/controller").then((m) => {
  onIncoming = m.onIncoming;
  onTurn = m.onTurn;
  void prewarm();
  server.listen(PORT, () => console.log(`Exotel bridge on ws://localhost:${PORT} (DB: ${process.env.DATABASE_URL?.includes("supabase") ? "Supabase" : "local"})`));
});
