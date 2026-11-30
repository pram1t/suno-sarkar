"use client";
/**
 * Browser voice I/O.
 *  - Sarvam mode (server has SARVAM_API_KEY): mic -> 16 kHz WAV with simple energy VAD -> /api/stt;
 *    TTS from /api/tts (WAV), next segment prefetched while the current one plays.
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
  onLevel?: (level: number, clear: boolean) => void;
  onInterim?: (text: string) => void;
}

const NOISY_FLOOR = 0.035; // RMS of ambient sound in the first 400 ms that we call "noisy"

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
  const result = (async (): Promise<Heard> => {
    const { stream, ctx, src } = await openMic();
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const chunks: Float32Array[] = [];
    let floor = 0, floorN = 0, speech = false, lastVoice = 0;
    const started = performance.now();

    await new Promise<void>((resolve) => {
      finish = resolve;
      proc.onaudioprocess = (e) => {
        const data = new Float32Array(e.inputBuffer.getChannelData(0));
        const level = rms(data);
        const now = performance.now();
        if (now - started < 400) {
          floor = (floor * floorN + level) / ++floorN;
        }
        const clear = level > Math.max(0.02, floor * 2.5);
        opts.onLevel?.(level, clear);
        chunks.push(data);
        if (clear) {
          speech = true;
          lastVoice = now;
        }
        // end-of-speech: 900 ms of quiet after speech; give up after 8 s of nothing; hard cap 20 s
        if ((speech && now - lastVoice > 900) || (!speech && now - started > 8000) || now - started > 20000) resolve();
      };
      src.connect(proc);
      proc.connect(ctx.destination);
    });

    proc.disconnect();
    src.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    const rate = ctx.sampleRate;
    await ctx.close();
    const noisy = floor > NOISY_FLOOR;
    if (aborted || !speech) return { text: "", confidence: null, lang: null, noisy };

    const body = new FormData();
    body.append("audio", wav(downsample(chunks, rate)));
    if (opts.lang) body.append("lang", opts.lang);
    opts.onInterim?.("…");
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
  rec.lang = BROWSER_LOCALE[opts.lang ?? "hi"];
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;

  // level meter (skipped on Android, where a second mic consumer can starve recognition)
  let meter: { stop: () => void } | null = null;
  let floor = 0;
  if (!/Android/i.test(navigator.userAgent)) {
    openMic()
      .then(({ stream, ctx, src }) => {
        const an = ctx.createAnalyser();
        an.fftSize = 1024;
        src.connect(an);
        const buf = new Float32Array(an.fftSize);
        const t0 = performance.now();
        let n = 0, raf = 0;
        const loop = () => {
          an.getFloatTimeDomainData(buf);
          const lv = rms(buf);
          if (performance.now() - t0 < 400) floor = (floor * n + lv) / ++n;
          opts.onLevel?.(lv, lv > Math.max(0.02, floor * 2.5));
          raf = requestAnimationFrame(loop);
        };
        loop();
        meter = { stop: () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); ctx.close(); } };
      })
      .catch(() => {});
  }

  let finalText = "", conf: number | null = null, aborted = false;
  const result = new Promise<Heard>((resolve) => {
    rec.onresult = (e) => {
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          finalText += r[0].transcript;
          conf = r[0].confidence || null; // Chrome reports 0 when it doesn't know
        } else interim += r[0].transcript;
      }
      opts.onInterim?.(finalText + interim);
    };
    rec.onerror = () => {};
    rec.onend = () => {
      meter?.stop();
      resolve(aborted ? { text: "", confidence: null, lang: null, noisy: false } : { text: finalText.trim(), confidence: conf, lang: null, noisy: floor > NOISY_FLOOR });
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

// ------------------------------------------------------------------ TTS queue

export interface Speaker {
  play: (texts: string[], lang: Lang, onIndex: (i: number) => void) => Promise<boolean>; // false if interrupted
  stop: () => void;
}

export function createSpeaker(sarvam: boolean): Speaker {
  let gen = 0;
  let audio: HTMLAudioElement | null = null;

  const fetchAudio = async (text: string, lang: Lang): Promise<string | null> => {
    const r = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, lang }) });
    if (!r.ok) return null;
    return URL.createObjectURL(await r.blob());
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
    async play(texts, lang, onIndex) {
      const myGen = ++gen;
      if (sarvam) {
        let next = texts.length ? fetchAudio(texts[0], lang) : null;
        for (let i = 0; i < texts.length; i++) {
          if (myGen !== gen) return false;
          onIndex(i);
          const url = await next;
          next = i + 1 < texts.length ? fetchAudio(texts[i + 1], lang) : null; // prefetch -> no gap
          if (!url) {
            await browserSay(texts[i], lang, myGen);
            continue;
          }
          await new Promise<void>((resolve) => {
            audio = new Audio(url);
            audio.onended = () => resolve();
            audio.onerror = () => resolve();
            audio.play().catch(() => resolve());
          });
          URL.revokeObjectURL(url);
        }
      } else {
        for (let i = 0; i < texts.length; i++) {
          if (myGen !== gen) return false;
          onIndex(i);
          await browserSay(texts[i], lang, myGen);
        }
      }
      return myGen === gen;
    },
    stop() {
      gen++;
      audio?.pause();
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
