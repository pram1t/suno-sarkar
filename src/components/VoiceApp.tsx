"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Segment, Snapshot, TurnResult } from "@/lib/engine/types";
import type { Lang } from "@/lib/engine/i18n";
import { browserSttAvailable, clearMicPreroll, createSpeaker, deviceId, listen, warmMic, warmMicIfAllowed, type ListenHandle, type Speaker } from "@/lib/client/voice";
import { AnimatePresence, motion } from "motion/react";
import { DoneScreen, EligibilityCard, FormMirror, MicButton, PromptTicker, Readback, Understanding, Waveform, glass, ui, type Mode } from "./ui";
import { Aurora, Confetti, CountUp, Page, Press, WordReveal } from "./fx";
import { LANG_OPTIONS, LangSwitcher } from "./LangSwitcher";
import { Logo } from "./Logo";
import { LetterBurst } from "./LetterBurst";
import { DigiLockerFlow, type DlResult } from "./DigiLocker";

const BARS = 36;
const YES: Record<Lang, string> = { en: "yes", hi: "हाँ", ta: "ஆம்", od: "ହଁ" };
const NO: Record<Lang, string> = { en: "no", hi: "नहीं", ta: "இல்லை", od: "ନାହିଁ" };
const LANG_KEY = "suno-lang";

/** Mic size that keeps the landing page on one screen at any window height. */
function useMicSize() {
  const [size, setSize] = useState(200);
  useEffect(() => {
    const fit = () => setSize(Math.round(Math.max(120, Math.min(230, window.innerHeight * 0.25, window.innerWidth * 0.55))));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return size;
}

type Screen = "home" | "interview" | "verdict" | "readback" | "done";
type TurnBody = { text?: string; confidence?: number | null; noisy?: boolean; heardLang?: Lang | null; editKey?: string; setLang?: Lang };
type Notice = { id: number; text: string; tone: "info" | "error" };

export default function VoiceApp() {
  const [sarvam, setSarvam] = useState<boolean | null>(null);
  const sarvamRef = useRef(false);
  const [helpline, setHelpline] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [mode, setMode] = useState<Mode>("idle");
  const [say, setSay] = useState<Segment[]>([]);
  // DigiLocker panel: shown once per form, right when it starts (before the first question is spoken)
  const [dl, setDl] = useState<{ sid: string; say: Segment[] } | null>(null);
  const dlOffered = useRef(new Set<string>());
  const [segIdx, setSegIdx] = useState(-1);
  const [expect, setExpect] = useState<TurnResult["expect"]>("free");
  const [transcript, setTranscript] = useState("");
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0));
  const [clear, setClear] = useState(false);
  const [noisy, setNoisy] = useState(false);
  const [langHint, setLangHint] = useState<Lang>("en");
  const micSize = useMicSize();
  const [showForm, setShowForm] = useState(false);
  const [debug, setDebug] = useState(false);
  const [noMic, setNoMic] = useState(false);
  const [latency, setLatency] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice((n) => (n?.id === notice.id ? null : n)), notice.tone === "error" ? 4500 : 2600);
    return () => clearTimeout(t);
  }, [notice]);

  const sessionId = useRef<string | null>(null);
  const speaker = useRef<Speaker | null>(null);
  const listening = useRef<ListenHandle | null>(null);
  const handsFree = useRef(false);
  const intro = useRef<Segment[] | null>(null);
  const lang: Lang = snap?.scheme ? snap.lang : langHint;
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;
  const snapRef = useRef<Snapshot | null>(snap);
  snapRef.current = snap;
  const startRef = useRef<() => void>(() => {});
  const turnSeq = useRef(0);
  const expectRef = useRef<TurnResult["expect"]>(expect);
  expectRef.current = expect;

  // ---------------------------------------------------------------- boot
  useEffect(() => {
    setDebug(new URLSearchParams(location.search).has("debug"));
    (async () => {
      const cfg = await fetch("/api/config").then((r) => r.json());
      setSarvam(cfg.sarvam);
      sarvamRef.current = !!cfg.sarvam;
      setHelpline(cfg.helpline ?? null);
      speaker.current = createSpeaker(cfg.sarvam);
      // mic already allowed on this device: open it now so the first tap records instantly
      if (cfg.sarvam) void warmMicIfAllowed();
      if (!cfg.sarvam && !browserSttAvailable()) setNoMic(true);
      let saved: Lang = "en";
      try {
        const v = localStorage.getItem(LANG_KEY) as Lang | null;
        if (v && LANG_OPTIONS.some((o) => o.code === v)) saved = v;
      } catch {}
      setLangHint(saved);
      const r: TurnResult = await fetch("/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deviceId: deviceId(), lang: saved }),
      }).then((x) => x.json());
      sessionId.current = r.sessionId;
      speaker.current?.addUrls(r.audio);
      setSnap(r.snapshot);
      setExpect(r.expect);
      if (r.say.length) {
        intro.current = r.say; // resume line — audio needs a first tap to be allowed to play
        setSay(r.say);
        setSegIdx(0);
      }
    })();
  }, []);

  // ---------------------------------------------------------------- speaking
  const speak = useCallback(async (segs: Segment[]) => {
    if (!segs.length || !speaker.current) return true;
    setMode("speaking");
    // open the mic while the question plays, so listening starts the instant it ends
    if (handsFree.current && sarvamRef.current) void warmMic();
    const done = await speaker.current.play(
      segs.map((s) => s.text),
      langRef.current,
      (i) => setSegIdx(i),
    );
    clearMicPreroll(); // the last moments of audio are our own voice, not the person's answer
    return done;
  }, []);

  // ---------------------------------------------------------------- one turn
  const flash = useCallback((text: string, tone: Notice["tone"] = "info") => {
    setNotice({ id: Date.now(), text, tone });
  }, []);

  const newSession = useCallback(async (fresh: boolean) => {
    const r: TurnResult = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deviceId: deviceId(), lang: langRef.current, fresh }),
    }).then((x) => x.json());
    sessionId.current = r.sessionId;
    speaker.current?.addUrls(r.audio);
    setSnap(r.snapshot);
    return r;
  }, []);

  const sendTurn = useCallback(
    async (body: TurnBody, retried = false): Promise<void> => {
      if (!sessionId.current) return;
      const seq = ++turnSeq.current; // a newer tap/utterance makes this turn's reply stale
      setMode("thinking");
      const t0 = performance.now();
      // one id per answer: a network retry re-sends the SAME id, and the server replays its stored reply
      // instead of applying "haan" twice (which would answer the next question)
      const clientTurnId = crypto.randomUUID();
      const post = () =>
        fetch(`/api/session/${sessionId.current}/turn`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          // the picker is only a hint before the first utterance; after that, the voice decides
          body: JSON.stringify({ ...body, lang: snapRef.current?.scheme ? null : langRef.current, clientTurnId }),
        });
      let res: Response;
      try {
        res = await post().catch(async () => {
          await new Promise((r) => setTimeout(r, 600));
          return post(); // flaky mobile data: one safe retry
        });
      } catch {
        setMode("idle");
        handsFree.current = false;
        return flash(ui("netError", langRef.current), "error");
      }
      if (res.status === 410 && !retried) {
        // the session no longer exists (e.g. cleared after the retention period): start fresh, replay once
        await newSession(true);
        flash(ui("restarted", langRef.current));
        return sendTurn(body, true);
      }
      if (!res.ok) {
        setMode("idle");
        handsFree.current = false;
        return flash(ui("netError", langRef.current), "error");
      }
      const r: TurnResult = await res.json();
      setLatency(Math.round(performance.now() - t0));
      sessionId.current = r.sessionId;
      speaker.current?.addUrls(r.audio);

      // reply language follows the speaker: sync the picker + voice to what the server chose
      const spoken = r.snapshot.lang;
      if (spoken !== langRef.current) {
        if (!body.setLang) flash(`🗣️ ${ui("detected", spoken)}: ${LANG_OPTIONS.find((o) => o.code === spoken)?.native ?? spoken}`);
        langRef.current = spoken;
        setLangHint(spoken);
        try {
          localStorage.setItem(LANG_KEY, spoken);
        } catch {}
      }
      // warm the next questions now, and hold the new text until its voice is ready (≤1.5 s),
      // so words on screen and words in the ear arrive together
      speaker.current?.addUrls(r.audio);
      speaker.current?.prefetch(r.prefetch ?? [], spoken);
      if (r.say[0]) await speaker.current?.ready(r.say[0].text, spoken);
      if (seq !== turnSeq.current) return; // user already moved on (tapped / spoke again): never talk over them
      setSnap(r.snapshot);
      setSay(r.say);
      setSegIdx(0);
      setExpect(r.expect);
      expectRef.current = r.expect;
      // a form just started: offer to bring the details from DigiLocker before asking anything
      if (r.snapshot.scheme && r.snapshot.phase === "ask" && r.snapshot.progress.done === 0 && !dlOffered.current.has(r.sessionId)) {
        dlOffered.current.add(r.sessionId);
        setMode("idle");
        setDl({ sid: r.sessionId, say: r.say });
        return;
      }
      const finished = await speak(r.say);
      if (finished && r.expect !== "none" && handsFree.current) startRef.current();
      else if (finished) setMode("idle");
    },
    [speak, flash, newSession],
  );

  // ---------------------------------------------------------------- listening
  const startListening = useCallback(() => {
    if (sarvam === null) return;
    setTranscript("");
    setNoisy(false);
    setMode("listening");
    const h = listen({
      // Sarvam: always auto-detect (speak any supported language, any turn). Browser STT can't
      // auto-detect, so it listens in the current conversation language.
      lang: sarvam ? null : langRef.current,
      sarvam,
      // numbers are said digit by digit with natural pauses: don't cut the person off mid-number
      endSilenceMs: expectRef.current === "digits" ? 2400 : 1000,
      onLevel: (lv, isClear) => {
        setLevels((prev) => [...prev.slice(1), lv]);
        setClear(isClear);
      },
      onInterim: (txt) => setTranscript(txt),
      onStage: () => {
        setMode("thinking"); // recording done; show "understanding…" while the recogniser works
        setTranscript("");
      },
    });
    listening.current = h;
    h.result
      .then((heard) => {
        if (listening.current !== h) return; // aborted / superseded
        listening.current = null;
        setLevels(Array(BARS).fill(0));
        setTranscript(heard.text);
        setNoisy(heard.noisy && !heard.text.trim()); // only flag noise when it actually cost us the words
        if (heard.text.trim()) return sendTurn({ text: heard.text, confidence: heard.confidence, noisy: heard.noisy, heardLang: heard.lang });
        // heard nothing: never loop the mic on silence. One spoken nudge if it is noisy, then wait for a tap.
        handsFree.current = false;
        if (heard.noisy) return sendTurn({ text: "", noisy: true });
        setMode("idle");
      })
      .catch((e: unknown) => {
        listening.current = null;
        handsFree.current = false;
        setMode("idle");
        const name = (e as { name?: string })?.name;
        flash(ui(name === "NotAllowedError" || name === "SecurityError" ? "micBlocked" : "netError", langRef.current), "error");
      });
  }, [sarvam, sendTurn, flash]);
  startRef.current = startListening;

  const stopAll = () => {
    turnSeq.current++; // any reply still loading is now stale and must not play
    speaker.current?.stop();
    const h = listening.current;
    listening.current = null;
    h?.abort();
  };

  // ---------------------------------------------------------------- the one button
  // finger down → start opening the mic ~100-200 ms before the click lands
  const onMicDown = () => {
    if (sarvam) void warmMic();
  };
  const onMic = async () => {
    handsFree.current = true;
    if (mode === "thinking") return;
    if (mode === "listening") return listening.current?.stop();
    if (mode === "speaking") {
      speaker.current?.stop(); // barge-in: stop talking, start listening
      clearMicPreroll();
      return startListening();
    }
    if (intro.current) {
      const segs = intro.current;
      intro.current = null;
      const finished = await speak(segs);
      if (finished) startListening();
      return;
    }
    startListening();
  };

  const answer = (text: string) => {
    handsFree.current = true;
    stopAll();
    setTranscript(text);
    sendTurn({ text, confidence: 1 });
  };

  const replay = async (key: string) => {
    stopAll();
    const seg = say.find((s) => s.fieldKey === key && s.kind === "readback");
    const f = snap?.fields.find((x) => x.key === key);
    const text = seg?.text ?? (f ? `${f.label}: ${f.display ?? ""}` : "");
    if (!text) return;
    await speak([{ text, kind: "readback", fieldKey: key }]);
    setMode("idle");
  };

  const edit = (key: string) => {
    handsFree.current = true;
    stopAll();
    sendTurn({ editKey: key });
  };

  // ---------------------------------------------------------------- language switcher
  const changeLang = (l: Lang) => {
    setLangHint(l);
    langRef.current = l;
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {}
    // mid-form: switch the session and hear the current question again in the new language
    if (snapRef.current?.scheme) {
      stopAll();
      sendTurn({ setLang: l });
    } else if (sessionId.current) {
      stopAll();
      setMode("idle");
      setSay([]);
      setTranscript("");
    }
  };

  // ---------------------------------------------------------------- start over (never trap the user)
  const startOver = async () => {
    stopAll();
    handsFree.current = false;
    intro.current = null;
    setMode("thinking");
    try {
      const r = await newSession(true);
      setSay(r.say);
      setExpect(r.expect);
      setTranscript("");
      setShowForm(false);
    } catch {
      flash(ui("netError", langRef.current), "error");
    }
    setMode("idle");
  };

  // ---------------------------------------------------------------- sharing
  const familyLink = () => (snap ? `${location.origin}/family/${snap.shareToken}` : "");
  const share = async () => {
    if (!snap) return;
    const lines = snap.fields.filter((f) => f.status === "confirmed").map((f) => `${f.label}: ${f.sensitive ? f.masked : f.display}`);
    const text = `${snap.scheme?.name} — ${snap.trackingId}\n${lines.join("\n")}\n\nPDF: ${location.origin}/api/session/${snap.shareToken}/pdf`;
    // a spoken summary as an audio file (WhatsApp shows it like a voice note) when Sarvam TTS is available
    if (sarvam && navigator.canShare) {
      try {
        const spoken = say.filter((s) => s.kind === "readback" || s.kind === "done").map((s) => s.text).join(" ") || text;
        const url = speaker.current?.urlFor(spoken.slice(0, 1400), lang);
        const r = url ? await fetch(url) : null;
        if (r?.ok) {
          const file = new File([await r.blob()], `${snap.trackingId}.mp3`, { type: "audio/mpeg" });
          if (navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text });
        }
      } catch {
        /* fall through to text */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };
  const shareFamily = async () => {
    const url = familyLink();
    if (navigator.share) {
      try {
        return await navigator.share({ url, title: "Suno Sarkar" });
      } catch {}
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(url)}`, "_blank");
  };

  // ---------------------------------------------------------------- which screen
  const cur = say[segIdx];
  const phase = snap?.phase;
  let screen: Screen = "interview";
  if (!snap?.scheme || phase === "resume_offer" || (phase === "another" && !snap.trackingId)) screen = "home";
  else if (snap.trackingId && (phase === "another" || phase === "closed")) screen = "done";
  else if (phase === "suggest_offer" || (mode === "speaking" && cur?.kind === "verdict")) screen = "verdict";
  else if (phase === "readback" || phase === "pick_field") screen = "readback";
  if (phase === "resume_offer" && snap?.scheme) screen = "home";

  const status = mode === "listening" ? ui("listening", lang) : mode === "speaking" ? ui("speaking", lang) : mode === "thinking" ? ui("thinking", lang) : ui("tap", lang);
  const agentLine = cur?.text ?? say[say.length - 1]?.text ?? "";
  const showChips = mode !== "thinking" && (expect === "yesno" || phase === "readback");
  // consulting on the home screen: shrink the mic so the reply + suggestion card still fit one screen
  const consulting = screen === "home" && !snap?.scheme && (phase === "suggest_offer" || agentLine.length > 90);

  // ---------------------------------------------------------------- render
  const level = levels[levels.length - 1];
  const progressPct = snap ? (snap.progress.done / Math.max(1, snap.progress.total)) * 100 : 0;
  return (
    <div className={`relative isolate overflow-x-hidden ${screen === "home" ? "flex h-dvh flex-col overflow-hidden" : "min-h-dvh"}`}>
      <Aurora mode={mode} level={level} />
      <LetterBurst />
      <Confetti fire={screen === "done"} />
      <AnimatePresence>
        {dl && (
          <DigiLockerFlow
            key={dl.sid}
            sessionId={dl.sid}
            lang={lang}
            fieldLabel={(k, r) => r.snapshot.fields.find((f) => f.key === k)?.label ?? k}
            onSkip={async () => {
              // fill by questions: ask the first question now
              const pending = dl.say;
              setDl(null);
              handsFree.current = true;
              setSay(pending);
              setSegIdx(0);
              const finished = await speak(pending);
              if (finished) startRef.current();
            }}
            onDone={async (r: DlResult) => {
              setDl(null);
              speaker.current?.addUrls(r.audio);
              setSnap(r.snapshot);
              setSay(r.say);
              setSegIdx(0);
              setExpect(r.expect);
              expectRef.current = r.expect;
              handsFree.current = true;
              const finished = await speak(r.say);
              if (finished && r.expect !== "none") startRef.current();
            }}
          />
        )}
      </AnimatePresence>
      {/* toast: detected language, network trouble, blocked mic */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-16 z-[60] flex justify-center px-4">
        <AnimatePresence>
          {notice && (
            <motion.div
              key={notice.id}
              className={`rounded-full px-4 py-2 text-base font-semibold shadow-[0_10px_30px_-10px_rgba(27,31,59,0.5)] backdrop-blur-xl ${notice.tone === "error" ? "bg-alert text-white" : "border border-white/80 bg-white/85 text-indigo"}`}
              initial={{ opacity: 0, y: -16, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 420, damping: 28 }}
            >
              {notice.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="tricolor h-1.5" />
      <motion.header
        className="mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-3 px-4 py-3"
        initial={{ y: -30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 22 }}
      >
        {/* the wave bars in the mark move while listening / speaking */}
        <Logo mode={mode} size={52} />
        <div className="flex items-center gap-2 text-sm">
          <AnimatePresence>
            {latency !== null && (
              <motion.span key={latency} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="rounded-full bg-white/70 px-2 py-0.5 text-muted backdrop-blur">
                {latency} ms
              </motion.span>
            )}
          </AnimatePresence>
          {helpline && (
            <a
              href={`tel:${helpline}`}
              title="No smartphone? Call the helpline from any phone"
              className="flex items-center gap-1.5 rounded-full bg-saffron px-3 py-1 font-bold text-white shadow-[0_6px_18px_-8px_rgba(217,96,26,0.8)]"
            >
              <span aria-hidden>📞</span>
              <span className="hidden md:inline">{helpline.replace(/^(\+\d)(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3 $4").replace(/^\+91(\d{2})(\d{4})(\d{4})$/, "+91 $1 $2 $3")}</span>
              <span className="md:hidden">Call</span>
            </a>
          )}
          <AnimatePresence>
            {(snap?.scheme || say.length > 0) && (
              <motion.button
                key="restart"
                onClick={startOver}
                aria-label={ui("startOver", lang)}
                title={ui("startOver", lang)}
                className="grid h-11 w-11 place-items-center rounded-full border border-white/80 bg-white/70 text-indigo shadow-[0_6px_24px_-10px_rgba(27,31,59,0.45)] backdrop-blur-xl"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                whileHover={{ rotate: -90, scale: 1.06 }}
                whileTap={{ scale: 0.9 }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 3-6.7" />
                  <path d="M3 4v5h5" />
                </svg>
              </motion.button>
            )}
          </AnimatePresence>
          <LangSwitcher lang={lang} onChange={changeLang} />
        </div>
      </motion.header>

      {/* thin progress beam under the header */}
      <AnimatePresence>
        {snap?.scheme && screen !== "home" && (
          <motion.div className="mx-auto mb-4 h-1.5 max-w-6xl overflow-hidden rounded-full bg-white/60" initial={{ opacity: 0, scaleX: 0.6 }} animate={{ opacity: 1, scaleX: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="relative h-full rounded-full bg-gradient-to-r from-saffron via-leaf to-leaf" animate={{ width: `${progressPct}%` }} transition={{ type: "spring", stiffness: 70, damping: 18 }}>
              <motion.span className="absolute inset-y-0 right-0 w-16 bg-gradient-to-r from-transparent to-white/80" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1.4, repeat: Infinity }} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {noMic && (
        <div className="mx-auto max-w-3xl px-4">
          <div className="rounded-xl bg-saffron/15 p-3 text-base backdrop-blur">
            This browser has no speech recognition. Use Chrome (desktop/Android), or add the Sarvam API key. Add <code>?debug=1</code> to type instead.
          </div>
        </div>
      )}
      {sarvam === false && !noMic && screen === "home" && (
        <motion.div className="mx-auto -mb-2 flex justify-center px-4" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
          <span className="rounded-full border border-saffron/40 bg-white/70 px-3 py-1 text-sm text-muted backdrop-blur">
            🔑 <b>SARVAM_API_KEY</b> not set — using the browser&apos;s built-in voice (Chrome). Add the key for Indic voices &amp; auto language detection.
          </span>
        </motion.div>
      )}

      <AnimatePresence mode="wait">
        {screen === "home" ? (
          <Page id="home" className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col items-center justify-evenly px-6 pb-[max(12px,2vh)] text-center">
            <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.12 } } }} className="flex flex-col items-center">
              <AnimatePresence mode="wait">
                <motion.h1
                  key={lang}
                  className="leading-[1.12] font-extrabold"
                  style={{ fontSize: "clamp(1.9rem, min(7.2vh, 9vw), 3.9rem)" }}
                  initial={{ opacity: 0, y: 18, filter: "blur(10px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -14, filter: "blur(8px)" }}
                  transition={{ type: "spring", stiffness: 240, damping: 24 }}
                >
                  {ui("hero1", lang)}
                  <br />
                  <span className="bg-gradient-to-r from-saffron-deep via-saffron to-leaf bg-clip-text text-transparent">{ui("hero2", lang)}</span>
                </motion.h1>
              </AnimatePresence>
              <motion.div variants={heroItem} className="mt-[1.6vh] flex flex-wrap justify-center gap-2">
                {(["s1", "s2", "s3"] as const).map((k, i) => (
                  <motion.span
                    key={k + lang}
                    className="rounded-full bg-white/70 px-3 py-1 text-base text-muted shadow-sm backdrop-blur"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1, y: [0, -4, 0] }}
                    transition={{ opacity: { delay: i * 0.06 }, scale: { delay: i * 0.06, type: "spring", stiffness: 400, damping: 20 }, y: { duration: 3, repeat: Infinity, delay: i * 0.4 } }}
                  >
                    {ui(k, lang)}
                  </motion.span>
                ))}
              </motion.div>
            </motion.div>

            <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 180, damping: 14, delay: 0.3 }}>
              <MicButton mode={mode} level={level} onPress={onMic} onPressStart={onMicDown} size={consulting ? Math.round(micSize * 0.62) : micSize} />
            </motion.div>

            <div className="flex w-full flex-col items-center gap-[1.2vh]">
              <AnimatePresence mode="wait">
                <motion.p key={status} className="text-xl font-semibold" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                  {status}
                </motion.p>
              </AnimatePresence>
              <div className="flex h-10 items-center">
                {mode === "listening" ? <Waveform levels={levels.slice(-28)} clear={clear} active /> : null}
              </div>

              <div className="flex min-h-[2.6em] max-w-2xl items-start justify-center" style={{ fontSize: consulting ? "clamp(1rem, 2.3vh, 1.35rem)" : "clamp(1.1rem, 2.7vh, 1.6rem)" }}>
                {mode === "thinking" && !transcript ? (
                  <Understanding lang={lang} />
                ) : (
                  (mode === "listening" || mode === "thinking") && transcript ? (
                    <WordReveal className="leading-snug font-semibold [text-wrap:balance]" text={`“${transcript}”`} />
                  ) : agentLine ? (
                    <WordReveal className="leading-snug font-semibold [text-wrap:balance]" text={agentLine} />
                  ) : (
                    <PromptTicker lang={lang} />
                  )
                )}
              </div>
              {/* consult: the scheme the assistant thinks fits, with a one-tap (or one-word) start */}
              <AnimatePresence>
                {phase === "suggest_offer" && snap?.suggestion && !snap.scheme && (
                  <motion.div
                    key={snap.suggestion.code}
                    className={`w-full max-w-md rounded-3xl p-4 text-left ${glass}`}
                    initial={{ opacity: 0, y: 30, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 20, scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 300, damping: 24 }}
                  >
                    <div className="flex items-start gap-3">
                      <motion.span
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-saffron to-saffron-deep text-xl text-white shadow-[0_6px_18px_-6px_rgba(242,140,40,0.9)]"
                        initial={{ rotate: -20, scale: 0 }}
                        animate={{ rotate: 0, scale: 1 }}
                        transition={{ type: "spring", stiffness: 400, damping: 14, delay: 0.15 }}
                      >
                        {snap.suggestion.code === "PM_KISAN" ? "🌾" : snap.suggestion.code === "MUDRA" ? "🏪" : "🤲"}
                      </motion.span>
                      <div className="min-w-0">
                        <div className="text-lg font-extrabold">{snap.suggestion.name}</div>
                        <div className="text-base leading-snug text-muted">{snap.suggestion.summary}</div>
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Press sheen onClick={() => answer(YES[lang])} className="h-12 flex-1 rounded-2xl bg-gradient-to-br from-[#2bb43a] to-leaf px-4 text-lg font-bold text-white shadow-[0_6px_18px_-6px_rgba(19,136,8,0.9)]">
                        {ui("startForm", lang)}
                      </Press>
                      <Press onClick={() => answer(NO[lang])} className="h-12 rounded-2xl border-2 border-ink/15 bg-white/80 px-4 text-lg font-bold">
                        {ui("notNow", lang)}
                      </Press>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {expect === "yesno" && phase === "resume_offer" && (
                  <motion.div className="flex gap-3" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}>
                    <Press sheen onClick={() => answer(YES[lang])} className="h-14 rounded-2xl bg-gradient-to-br from-[#2bb43a] to-leaf px-8 text-xl font-bold text-white shadow-lg">
                      {ui("yes", lang)}
                    </Press>
                    <Press onClick={() => answer(NO[lang])} className="h-14 rounded-2xl border-2 border-ink/15 bg-white/80 px-8 text-xl font-bold">
                      {ui("no", lang)}
                    </Press>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </Page>
        ) : snap ? (
          <Page id="work" className="mx-auto grid max-w-6xl gap-6 px-4 pb-44 lg:grid-cols-[1fr_1.05fr]">
            {/* left: the conversation / current screen */}
            <section className={`${showForm ? "hidden lg:block" : ""}`}>
              <AnimatePresence mode="wait">
                <Page id={screen} className="space-y-5">
                  {screen === "interview" && (
                    <div className={`relative overflow-hidden rounded-3xl p-6 ${glass}`}>
                      <motion.span aria-hidden className="absolute -top-16 -right-16 h-44 w-44 rounded-full bg-saffron/25 blur-3xl" animate={{ scale: mode === "listening" ? [1, 1.3, 1] : 1 }} transition={{ duration: 1.5, repeat: mode === "listening" ? Infinity : 0 }} />
                      <div className="relative mb-4 flex items-center justify-between text-base text-muted">
                        <span className="rounded-full bg-indigo-soft px-3 py-0.5 font-semibold text-indigo">
                          {ui("question", lang)} <CountUp value={Math.min(snap.progress.done + 1, snap.progress.total)} />/{snap.progress.total}
                        </span>
                        <span>{snap.scheme?.name}</span>
                      </div>
                      <WordReveal className="relative text-3xl leading-snug font-extrabold" text={agentLine || snap.question || ""} />
                      <AnimatePresence>
                        {snap.pendingDisplay && phase === "confirm" && (
                          <motion.div
                            key={snap.pendingDisplay}
                            className="relative mt-5 overflow-hidden rounded-2xl bg-gradient-to-r from-saffron/20 to-saffron/5 px-5 py-4 text-3xl font-extrabold text-saffron-deep"
                            initial={{ opacity: 0, scale: 0.9, rotateX: -40 }}
                            animate={{ opacity: 1, scale: 1, rotateX: 0 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            transition={{ type: "spring", stiffness: 300, damping: 20 }}
                          >
                            <motion.span aria-hidden className="absolute inset-y-0 -left-1/3 w-1/3 skew-x-[-20deg] bg-white/50" animate={{ x: ["0%", "450%"] }} transition={{ duration: 1.2, ease: "easeInOut" }} />
                            <span className="relative">{snap.pendingDisplay}</span>
                          </motion.div>
                        )}
                      </AnimatePresence>
                      {snap.handoff && (
                        <motion.div className="relative mt-4 flex items-center justify-between gap-3 rounded-xl bg-indigo-soft px-4 py-3 text-base text-indigo" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                          <span>🤝 {ui("handoff", lang)}</span>
                          <Press onClick={shareFamily} className="shrink-0 rounded-full bg-indigo px-3 py-1 font-semibold text-white">
                            {ui("askHelper", lang)}
                          </Press>
                        </motion.div>
                      )}
                    </div>
                  )}
                  {screen === "verdict" && <EligibilityCard snap={snap} />}
                  {screen === "readback" && (
                    <>
                      {snap.eligibility && snap.eligibility.status !== "ineligible" && <EligibilityCard snap={snap} />}
                      <Readback
                        snap={snap}
                        playing={mode === "speaking" ? cur?.fieldKey ?? null : null}
                        onReplay={replay}
                        onEdit={edit}
                        onType={(key, value) => {
                          stopAll();
                          sendTurn({ editKey: key, text: value, confidence: 1 });
                        }}
                      />
                    </>
                  )}
                  {screen === "done" && <DoneScreen snap={snap} onShare={share} onFamily={shareFamily} />}
                  {screen !== "interview" && agentLine && (
                    <div className={`rounded-3xl px-5 py-4 ${glass}`}>
                      <WordReveal className="text-2xl leading-snug font-semibold" text={agentLine} />
                    </div>
                  )}
                </Page>
              </AnimatePresence>
            </section>

            {/* right: live Form Mirror */}
            <motion.section className={`${showForm ? "" : "hidden lg:block"}`} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 160, damping: 22, delay: 0.1 }}>
              <div className="lg:sticky lg:top-4">
                <FormMirror snap={snap} highlight={mode === "speaking" ? cur?.fieldKey : null} />
              </div>
            </motion.section>
          </Page>
        ) : null}
      </AnimatePresence>

      {/* floating glass dock: mic + waveform + live transcript + confirm chips (one-handed reach) */}
      <AnimatePresence>
        {screen !== "home" && snap && (
          <motion.div
            className="fixed inset-x-3 bottom-3 z-40"
            initial={{ y: 140, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 140, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
          >
            <div className={`mx-auto flex max-w-6xl items-center gap-4 rounded-[28px] px-4 py-3 ${glass}`}>
              <MicButton mode={mode} level={level} onPress={onMic} onPressStart={onMicDown} size={100} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-base text-muted">
                  <AnimatePresence mode="wait">
                    <motion.span key={status} className="font-semibold text-ink" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
                      {status}
                    </motion.span>
                  </AnimatePresence>
                  <AnimatePresence>
                    {noisy && (
                      <motion.span key="noisy" initial={{ scale: 0 }} animate={{ scale: 1, x: [0, -3, 3, -2, 0] }} exit={{ scale: 0 }} className="rounded-full bg-alert/10 px-2 text-sm font-semibold text-alert">
                        {ui("noisy", lang)}
                      </motion.span>
                    )}
                    {mode === "listening" && clear && (
                      <motion.span key="clear" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="rounded-full bg-leaf-soft px-2 text-sm font-semibold text-leaf">
                        {ui("clear", lang)}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                {mode === "listening" ? (
                  <Waveform levels={levels.slice(-24)} clear={clear} active />
                ) : mode === "thinking" && !transcript ? (
                  <div className="py-1">
                    <Understanding lang={lang} compact />
                  </div>
                ) : (
                  <AnimatePresence mode="wait">
                    <motion.p key={transcript} className="truncate text-xl" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                      {transcript ? `“${transcript}”` : " "}
                    </motion.p>
                  </AnimatePresence>
                )}
                <AnimatePresence>
                  {showChips && (
                    <motion.div className="mt-1 flex gap-2" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ type: "spring", stiffness: 400, damping: 28 }}>
                      <Press sheen onClick={() => answer(YES[lang])} className="h-12 rounded-xl bg-gradient-to-br from-[#2bb43a] to-leaf px-5 text-lg font-bold text-white shadow-[0_6px_18px_-6px_rgba(19,136,8,0.9)]">
                        {ui("yes", lang)}
                      </Press>
                      <Press onClick={() => answer(NO[lang])} className="h-12 rounded-xl border-2 border-ink/15 bg-white/80 px-5 text-lg font-bold">
                        {ui("no", lang)}
                      </Press>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <Press onClick={() => setShowForm((v) => !v)} className="h-12 shrink-0 rounded-xl bg-indigo-soft px-4 text-lg font-semibold text-indigo lg:hidden">
                {showForm ? ui("question", lang) : ui("form", lang)}
              </Press>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {debug && (
        <form
          className="fixed top-14 right-3 z-50 flex gap-2 rounded-xl bg-ink p-2 shadow-lg"
          onSubmit={(e) => {
            e.preventDefault();
            const input = e.currentTarget.elements.namedItem("t") as HTMLInputElement;
            if (input.value.trim()) answer(input.value.trim());
            input.value = "";
          }}
        >
          <input name="t" placeholder="debug: type an utterance" className="w-72 rounded-lg bg-white px-2 py-1 text-base text-ink" />
          <button className="rounded-lg bg-saffron px-3 text-white">↵</button>
        </form>
      )}
    </div>
  );
}

const heroItem = {
  hidden: { opacity: 0, y: 24, filter: "blur(8px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { type: "spring" as const, stiffness: 220, damping: 22 } },
};
