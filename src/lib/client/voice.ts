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
}

const NOISY_FLOOR = 0.045; // ambient RMS we call "noisy" (measured as a low percentile, not a mean)
const MIN_SPEECH = 0.018; // absolute RMS below which nothing counts as speech

// ------------------------------------------------------------------ mic + level meter

async function openMic() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  const src = ctx.createMediaStreamSource(stream);
  return { stream, ctx, src };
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
    const { stream, ctx, src } = await openMic();
    const proc = ctx.createScriptProcessor(2048, 1, 1);
    const chunks: Float32Array[] = [];
    const floor = new NoiseFloor();
    let speech = false, lastVoice = 0, speechFrames = 0;
    const started = performance.now();

    await new Promise<void>((resolve) => {
      finish = resolve;
      proc.onaudioprocess = (e) => {
        const data = new Float32Array(e.inputBuffer.getChannelData(0));
        const level = rms(data);
        const now = performance.now();
        floor.push(level);
        const clear = floor.isSpeech(level);
        opts.onLevel?.(level, clear);
        chunks.push(data);
        if (clear) {
          speechFrames++;
          if (speechFrames >= 2) speech = true; // two frames in a row-ish: ignore single clicks/taps
          lastVoice = now;
        }
        // end-of-speech after quiet; give up after 9 s of nothing; hard cap 30 s (long account numbers)
        if ((speech && now - lastVoice > endSilence) || (!speech && now - started > 9000) || now - started > 30000) resolve();
      };
      src.connect(proc);
      proc.connect(ctx.destination);
    });

    proc.disconnect();
    src.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    const rate = ctx.sampleRate;
    await ctx.close();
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

  // level meter (skipped on Android, where a second mic consumer can starve recognition)
  let meter: { stop: () => void } | null = null;
  const floor = new NoiseFloor();
  if (!/Android/i.test(navigator.userAgent)) {
    openMic()
      .then(({ stream, ctx, src }) => {
        const an = ctx.createAnalyser();
        an.fftSize = 1024;
        src.connect(an);
        const buf = new Float32Array(an.fftSize);
        let raf = 0;
        const loop = () => {
          an.getFloatTimeDomainData(buf);
          const lv = rms(buf);
          floor.push(lv);
          opts.onLevel?.(lv, floor.isSpeech(lv));
          raf = requestAnimationFrame(loop);
        };
        loop();
        meter = { stop: () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); ctx.close(); } };
      })
      .catch(() => {});
  }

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
}

export function createSpeaker(sarvam: boolean): Speaker {
  let gen = 0;
  let audio: HTMLAudioElement | null = null;
  const cache = new Map<string, Promise<string | null>>(); // key -> object URL (kept for reuse)

  const key = (text: string, lang: Lang) => `${lang}|${text}`;
  const fetchAudio = (text: string, lang: Lang): Promise<string | null> => {
    const k = key(text, lang);
    let p = cache.get(k);
    if (!p) {
      p = fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, lang }) })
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
