"use client";
/**
 * Browser voice I/O.
 *  - Sarvam mode (server has SARVAM_API_KEY): mic -> 16 kHz WAV with an adaptive energy VAD -> /api/stt;
 *    TTS from /api/tts (WAV) through a shared cache, so likely next lines are fetched ahead of time.
 *  - Fallback mode: Web Speech API (SpeechRecognition + speechSynthesis), zero setup, Chrome/Android.
 * Both modes expose a live input level for the waveform and a "noisy" flag from the noise floor.
 */
import { BROWSER_LOCALE, type Lang } from "../engine/i18n";

export interface Heard {
  text: string;
  confidence: number | null;
  lang: Lang | null;
  noisy: boolean;
}

export interface ListenHandle {
  stop: () => void; // finish now and return what was heard
  abort: () => void; // discard
  result: Promise<Heard>;
}

export interface ListenOpts {
  lang: Lang | null;
  sarvam: boolean;
  /** quiet time that ends the utterance. Digits are spoken with pauses ("9… 8… 7…"), so they get longer. */
  endSilenceMs?: number;
  onLevel?: (level: number, clear: boolean) => void;
  onInterim?: (text: string) => void;
  /** "transcribing": recording finished, waiting for the recogniser */
  onStage?: (stage: "transcribing") => void;
  /** the mic is live: from here on, every word is captured */
  onReady?: () => void;
}

const NOISY_FLOOR = 0.045; // ambient RMS we call "noisy" (measured as a low percentile, not a mean)
const MIN_SPEECH = 0.018; // absolute RMS below which nothing counts as speech

// ------------------------------------------------------------------ mic hub (kept warm)

/**
 * One microphone for the whole session. Opening a mic (getUserMedia + AudioContext + first frames)
 * costs 0.5–2 s on phones and Bluetooth headsets; doing it on every tap meant the first words were
 * lost. The hub opens once, keeps a short rolling pre-roll, and hands frames to whoever is listening.
 * It lets go of the mic after a quiet spell or when the tab is hidden, so the OS mic dot goes away.
 */
type FrameSink = (data: Float32Array) => void;
const PREROLL_MS = 600;
const IDLE_RELEASE_MS = 45000;

class MicHub {
  private opening: Promise<void> | null = null;
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private proc: ScriptProcessorNode | null = null;
  private sinks = new Set<FrameSink>();
  private ring: Float32Array[] = [];
  private ringMax = 14;
  private idle: ReturnType<typeof setTimeout> | undefined;
  rate = 48000;

  constructor() {
    if (typeof document !== "undefined")
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && !this.sinks.size) this.release();
      });
  }

  get live() {
    return !!this.stream && this.stream.getAudioTracks().some((t) => t.readyState === "live");
  }

  /** open (or reuse) the mic. Safe to call often: call it early (on press, while a question plays). */
  warm(): Promise<void> {
    this.touch();
    if (this.live && this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
      return Promise.resolve();
    }
    if (this.opening) return this.opening;
    this.opening = (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
        });
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AC();
        if (ctx.state === "suspended") await ctx.resume().catch(() => {});
        const src = ctx.createMediaStreamSource(stream);
        const proc = ctx.createScriptProcessor(2048, 1, 1);
        this.rate = ctx.sampleRate;
        this.ringMax = Math.ceil(((PREROLL_MS / 1000) * ctx.sampleRate) / 2048);
        this.ring = [];
        proc.onaudioprocess = (e) => {
          const data = new Float32Array(e.inputBuffer.getChannelData(0));
          this.ring.push(data);
          if (this.ring.length > this.ringMax) this.ring.shift();
          this.sinks.forEach((f) => f(data));
        };
        src.connect(proc);
        proc.connect(ctx.destination);
        stream.getAudioTracks().forEach((t) => (t.onended = () => this.release()));
        this.stream = stream;
        this.ctx = ctx;
        this.src = src;
        this.proc = proc;
      } finally {
        this.opening = null;
      }
    })();
    return this.opening;
  }

  /** subscribe to frames; returns the pre-roll (audio from just before the call) and an unsubscribe */
  attach(sink: FrameSink): { preroll: Float32Array[]; detach: () => void } {
    this.sinks.add(sink);
    if (this.idle) clearTimeout(this.idle);
    return {
      preroll: [...this.ring],
      detach: () => {
        this.sinks.delete(sink);
        this.touch();
      },
    };
  }

  /** forget the pre-roll (it holds the tail of our own spoken question) */
  clearPreroll() {
    this.ring = [];
  }

  private touch() {
    if (this.idle) clearTimeout(this.idle);
    this.idle = setTimeout(() => {
      if (!this.sinks.size) this.release();
    }, IDLE_RELEASE_MS);
  }

  release() {
    if (this.idle) clearTimeout(this.idle);
    this.proc?.disconnect();
    this.src?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => {});
    this.stream = null;
    this.ctx = null;
    this.src = null;
    this.proc = null;
    this.ring = [];
  }
}

let hub: MicHub | null = null;
const getHub = () => (hub ??= new MicHub());

/** open the mic ahead of time so the next listen starts instantly. Never throws. */
export function warmMic(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return Promise.resolve(false);
  return getHub()
    .warm()
    .then(() => true)
    .catch(() => false);
}

/** the next listen must not include the last ~0.6 s (our own voice was playing) */
export function clearMicPreroll() {
  hub?.clearPreroll();
}

/** warm the mic at page load, but only if permission was already given (never a surprise prompt) */
export async function warmMicIfAllowed() {
  try {
    const st = await navigator.permissions?.query({ name: "microphone" as PermissionName });
    if (st?.state === "granted") await warmMic();
  } catch {}
}

function rms(buf: Float32Array) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

/**
 * Adaptive noise floor. Uses the quietest frames (20th percentile of a rolling window) instead of the
 * first 400 ms, so a person who starts talking immediately is not mistaken for background noise.
 */
class NoiseFloor {
  private frames: number[] = [];
  push(level: number) {
    this.frames.push(level);
    if (this.frames.length > 120) this.frames.shift();
  }
  get value() {
    if (this.frames.length < 4) return 0.01;
    const sorted = [...this.frames].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.2)];
  }
  isSpeech(level: number) {
    return level > Math.max(MIN_SPEECH, this.value * 2.5);
  }
}

// ------------------------------------------------------------------ WAV encoding

function downsample(chunks: Float32Array[], from: number, to = 16000): Int16Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const merged = new Float32Array(total);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.length;
  }
  const ratio = from / to;
  const out = new Int16Array(Math.floor(total / ratio));
  for (let i = 0; i < out.length; i++) {
    const s = Math.max(-1, Math.min(1, merged[Math.floor(i * ratio)]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function wav(pcm: Int16Array, rate = 16000): Blob {
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data");
  v.setUint32(40, pcm.length * 2, true);
  new Int16Array(buf, 44).set(pcm);
  return new Blob([buf], { type: "audio/wav" });
}

// ------------------------------------------------------------------ Sarvam path: record + VAD + upload

function listenSarvam(opts: ListenOpts): ListenHandle {
  let finish: (() => void) | null = null;
  let aborted = false;
  const endSilence = opts.endSilenceMs ?? 900;
  const result = (async (): Promise<Heard> => {
    const mic = getHub();
    const chunks: Float32Array[] = [];
    const floor = new NoiseFloor();
    let speech = false, lastVoice = 0, speechFrames = 0;
    let started = performance.now();
    let done = false;
    const ended = new Promise<void>((resolve) => {
      finish = () => {
        done = true;
        resolve();
      };
    });
    const onFrame = (data: Float32Array) => {
      if (done) return;
      const level = rms(data);
      const now = performance.now();
      floor.push(level);
      const clear = floor.isSpeech(level);
      opts.onLevel?.(level, clear);
      chunks.push(data);
      if (clear) {
        speechFrames++;
        if (speechFrames >= 2) speech = true; // ignore single clicks/taps
        lastVoice = now;
      }
      // end-of-speech after quiet; give up after 9 s of nothing; hard cap 30 s (long account numbers)
      if ((speech && now - lastVoice > endSilence) || (!speech && now - started > 9000) || now - started > 30000) finish?.();
    };
    // subscribe first, then make sure the mic is open: if it was warm, nothing is missed at all;
    // if it has to open now, every frame from the first one is kept
    const { preroll, detach } = mic.attach(onFrame);
    try {
      await mic.warm();
    } catch (e) {
      detach();
      throw e;
    }
    started = performance.now(); // silence timeout counts from when the mic is actually live
    // words said just as the button was pressed live in the pre-roll: keep them
    if (preroll.length) {
      chunks.unshift(...preroll);
      preroll.forEach((p) => floor.push(rms(p)));
      if (preroll.slice(-4).some((p) => floor.isSpeech(rms(p)))) {
        speechFrames = Math.max(speechFrames, 1);
        lastVoice = performance.now();
      }
    }
    opts.onReady?.();
    await ended;
    detach();
    const rate = mic.rate;
    const noisy = floor.value > NOISY_FLOOR;
    if (aborted || !speech) return { text: "", confidence: null, lang: null, noisy };

    opts.onStage?.("transcribing");
    const body = new FormData();
    body.append("audio", wav(downsample(chunks, rate)));
    if (opts.lang) body.append("lang", opts.lang);
    const r = await fetch("/api/stt", { method: "POST", body });
    if (!r.ok) return { text: "", confidence: null, lang: null, noisy };
    const j = await r.json();
    return { text: j.transcript ?? "", confidence: j.confidence ?? null, lang: j.lang ?? null, noisy };
  })();
  return {
    stop: () => finish?.(),
    abort: () => {
      aborted = true;
      finish?.();
    },
    result,
  };
}

// ------------------------------------------------------------------ Web Speech fallback

type SR = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};

export function browserSttAvailable() {
  return typeof window !== "undefined" && !!((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition);
}

function listenBrowser(opts: ListenOpts): ListenHandle {
  const W = window as unknown as Record<string, new () => SR>;
  const rec = new (W.SpeechRecognition || W.webkitSpeechRecognition)();
  const long = (opts.endSilenceMs ?? 0) > 1200;
  rec.lang = BROWSER_LOCALE[opts.lang ?? "hi"];
  rec.interimResults = true;
  // digits: keep listening through pauses and stop ourselves after a quiet gap
  rec.continuous = long;
  rec.maxAlternatives = 1;

  // level meter from the shared warm mic (skipped on Android, where a second mic consumer can starve recognition)
  let meter: { stop: () => void } | null = null;
  const floor = new NoiseFloor();
  if (!/Android/i.test(navigator.userAgent)) {
    const { detach } = getHub().attach((data) => {
      const lv = rms(data);
      floor.push(lv);
      opts.onLevel?.(lv, floor.isSpeech(lv));
    });
    meter = { stop: detach };
    void warmMic();
  }
  queueMicrotask(() => opts.onReady?.());

  let finalText = "", conf: number | null = null, aborted = false;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  const result = new Promise<Heard>((resolve, reject) => {
    rec.onresult = (e) => {
      let interim = "";
      finalText = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          finalText += r[0].transcript + " ";
          conf = r[0].confidence || null; // Chrome reports 0 when it doesn't know
        } else interim += r[0].transcript;
      }
      opts.onInterim?.((finalText + interim).trim());
      if (long) {
        clearTimeout(quiet);
        quiet = setTimeout(() => rec.stop(), opts.endSilenceMs);
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        meter?.stop();
        reject(Object.assign(new Error("mic blocked"), { name: "NotAllowedError" }));
      }
    };
    rec.onend = () => {
      clearTimeout(quiet);
      meter?.stop();
      resolve(aborted ? { text: "", confidence: null, lang: null, noisy: false } : { text: finalText.trim(), confidence: conf, lang: null, noisy: floor.value > NOISY_FLOOR });
    };
  });
  rec.start();
  return {
    stop: () => rec.stop(),
    abort: () => {
      aborted = true;
      rec.abort();
    },
    result,
  };
}

export function listen(opts: ListenOpts): ListenHandle {
  return opts.sarvam ? listenSarvam(opts) : listenBrowser(opts);
}

// ------------------------------------------------------------------ TTS: cache + queue

export interface Speaker {
  /** fetch audio ahead of time (likely next question) so it plays with no gap */
  prefetch: (texts: string[], lang: Lang) => void;
  /** resolve when the first line is ready to play (or after maxWait), so text and voice appear together */
  ready: (text: string, lang: Lang, maxWaitMs?: number) => Promise<void>;
  play: (texts: string[], lang: Lang, onIndex: (i: number) => void) => Promise<boolean>; // false if interrupted
  stop: () => void;
  /** signed audio urls from the server (TurnResult.audio); only these lines can be synthesised */
  addUrls: (urls: Record<string, string> | undefined) => void;
  /** signed url for a line, if the server issued one */
  urlFor: (text: string, lang: Lang) => string | undefined;
}

export function createSpeaker(sarvam: boolean): Speaker {
  let gen = 0;
  let audio: HTMLAudioElement | null = null;
  const cache = new Map<string, Promise<string | null>>(); // key -> object URL (kept for reuse)
  const signed = new Map<string, string>(); // key -> signed /api/tts url (GET, CDN-cached)

  const key = (text: string, lang: Lang) => `${lang}|${text}`;
  const fetchAudio = (text: string, lang: Lang): Promise<string | null> => {
    const k = key(text, lang);
    let p = cache.get(k);
    if (!p) {
      const url = signed.get(k);
      if (!url) return Promise.resolve(null); // not a server-issued line: the caller falls back to device voice
      p = fetch(url)
        .then(async (r) => (r.ok ? URL.createObjectURL(await r.blob()) : null))
        .catch(() => null);
      p.then((u) => {
        if (!u) cache.delete(k); // don't cache failures
      });
      cache.set(k, p);
      if (cache.size > 120) {
        const oldest = cache.keys().next().value!;
        cache.get(oldest)?.then((u) => u && URL.revokeObjectURL(u));
        cache.delete(oldest);
      }
    }
    return p;
  };

  const browserSay = (text: string, lang: Lang, myGen: number) =>
    new Promise<void>((resolve) => {
      if (!("speechSynthesis" in window) || myGen !== gen) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = BROWSER_LOCALE[lang];
      const voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith(BROWSER_LOCALE[lang]));
      if (voice) u.voice = voice;
      u.rate = 0.95;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
      // Chrome sometimes never fires onend
      setTimeout(resolve, 1500 + text.length * 120);
    });

  return {
    addUrls(urls) {
      for (const [k, v] of Object.entries(urls ?? {})) signed.set(k, v);
      if (signed.size > 400) signed.delete(signed.keys().next().value!);
    },
    urlFor: (text, lang) => signed.get(key(text, lang)),
    prefetch(texts, lang) {
      if (!sarvam) return;
      texts.filter(Boolean).forEach((t) => void fetchAudio(t, lang));
    },
    async ready(text, lang, maxWaitMs = 1500) {
      if (!sarvam || !text) return;
      await Promise.race([fetchAudio(text, lang), new Promise((r) => setTimeout(r, maxWaitMs))]);
    },
    async play(texts, lang, onIndex) {
      const myGen = ++gen;
      for (let i = 0; i < texts.length; i++) {
        if (myGen !== gen) return false;
        onIndex(i);
        if (sarvam) {
          const url = await fetchAudio(texts[i], lang);
          if (i + 1 < texts.length) void fetchAudio(texts[i + 1], lang); // keep the next line warm
          if (myGen !== gen) return false; // interrupted while the audio was downloading: never play stale audio
          if (!url) {
            await browserSay(texts[i], lang, myGen);
            continue;
          }
          await new Promise<void>((resolve) => {
            const a = new Audio(url);
            audio = a;
            a.onended = () => resolve();
            a.onerror = () => resolve();
            a.onpause = () => resolve(); // stop() pauses: release the queue immediately
            a.play().catch(() => resolve());
          });
        } else {
          await browserSay(texts[i], lang, myGen);
        }
      }
      return myGen === gen;
    },
    stop() {
      gen++;
      audio?.pause();
      audio = null;
      if ("speechSynthesis" in window) speechSynthesis.cancel();
    },
  };
}

export function deviceId(): string {
  try {
    let id = localStorage.getItem("suno-device");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("suno-device", id);
    }
    return id;
  } catch {
    return "anon-" + Math.random().toString(36).slice(2);
  }
}
