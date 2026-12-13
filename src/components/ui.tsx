"use client";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { FieldView, Snapshot } from "@/lib/engine/types";
import type { Lang } from "@/lib/engine/i18n";
import { CountUp, DrawCheck, Press } from "./fx";
import { DOC_NAME, SCHEME_DOCS } from "@/lib/engine/docs-meta";

// ------------------------------------------------------------------ on-screen (non-spoken) labels

const UI = {
  tap: { en: "Tap to speak", hi: "बोलने के लिए दबाइए", ta: "பேச அழுத்துங்கள்", od: "କହିବାକୁ ଦବାନ୍ତୁ" },
  listening: { en: "Listening…", hi: "सुन रही हूँ…", ta: "கேட்கிறேன்…", od: "ଶୁଣୁଛି…" },
  speaking: { en: "Speaking — tap to interrupt", hi: "बोल रही हूँ — बीच में बोलने के लिए दबाइए", ta: "பேசுகிறேன் — இடையில் பேச அழுத்துங்கள்", od: "କହୁଛି — ମଝିରେ କହିବାକୁ ଦବାନ୍ତୁ" },
  thinking: { en: "Understanding…", hi: "समझ रही हूँ…", ta: "புரிந்துகொள்கிறேன்…", od: "ବୁଝୁଛି…" },
  yes: { en: "Yes, correct", hi: "हाँ, सही है", ta: "ஆம், சரி", od: "ହଁ, ଠିକ୍" },
  no: { en: "No", hi: "नहीं", ta: "இல்லை", od: "ନାହିଁ" },
  form: { en: "Form", hi: "फ़ॉर्म", ta: "படிவம்", od: "ଫର୍ମ" },
  question: { en: "Question", hi: "सवाल", ta: "கேள்வி", od: "ପ୍ରଶ୍ନ" },
  noisy: { en: "Too noisy — speak closer", hi: "शोर ज़्यादा है — पास बोलिए", ta: "சத்தம் அதிகம் — அருகில் பேசுங்கள்", od: "ଗହଳି ଅଧିକ — ପାଖରେ କୁହନ୍ତୁ" },
  clear: { en: "Voice is clear", hi: "आवाज़ साफ़ है", ta: "குரல் தெளிவாக உள்ளது", od: "ସ୍ୱର ସ୍ପଷ୍ଟ" },
  eligible: { en: "You are eligible", hi: "आप योग्य हैं", ta: "நீங்கள் தகுதியானவர்", od: "ଆପଣ ଯୋଗ୍ୟ" },
  ineligible: { en: "Not eligible for this scheme", hi: "इस योजना के लिए योग्य नहीं", ta: "இந்தத் திட்டத்திற்குத் தகுதியில்லை", od: "ଏହି ଯୋଜନା ପାଇଁ ଯୋଗ୍ୟ ନୁହଁନ୍ତି" },
  rulesNote: { en: "Checked against the official rules file", hi: "सरकारी नियमों की फ़ाइल से जाँचा गया", ta: "அரசு விதிகள் கோப்பின்படி சரிபார்க்கப்பட்டது", od: "ସରକାରୀ ନିୟମ ଫାଇଲରୁ ଯାଞ୍ଚ" },
  tryInstead: { en: "Apply for this instead:", hi: "इसकी जगह आवेदन करें:", ta: "இதற்குப் பதிலாக விண்ணப்பிக்கலாம்:", od: "ଏହା ବଦଳରେ ଆବେଦନ କରନ୍ତୁ:" },
  readback: { en: "Listen and check", hi: "सुनिए और जाँचिए", ta: "கேட்டுச் சரிபாருங்கள்", od: "ଶୁଣନ୍ତୁ ଓ ଯାଞ୍ଚ କରନ୍ତୁ" },
  changed: { en: "Changed", hi: "बदला गया", ta: "மாற்றப்பட்டது", od: "ବଦଳାଯାଇଛି" },
  reused: { en: "From last form", hi: "पिछले फ़ॉर्म से", ta: "முந்தைய படிவத்திலிருந்து", od: "ଆଗ ଫର୍ମରୁ" },
  helper: { en: "Helper will fill", hi: "मददगार भरेंगे", ta: "உதவியாளர் நிரப்புவார்", od: "ସହାୟକ ଭରିବେ" },
  done: { en: "Your form is ready", hi: "फ़ॉर्म तैयार है", ta: "படிவம் தயார்", od: "ଫର୍ମ ପ୍ରସ୍ତୁତ" },
  tracking: { en: "Tracking number", hi: "ट्रैकिंग नंबर", ta: "கண்காணிப்பு எண்", od: "ଟ୍ରାକିଂ ନମ୍ବର" },
  whatsapp: { en: "Send on WhatsApp", hi: "WhatsApp पर भेजें", ta: "வாட்ஸ்அப்பில் அனுப்பு", od: "ହ୍ୱାଟସଆପରେ ପଠାନ୍ତୁ" },
  typeIt: { en: "Type the correction", hi: "लिखकर सुधारें", ta: "தட்டச்சு செய்து திருத்து", od: "ଲେଖି ସଂଶୋଧନ" },
  carry: { en: "Carry these to the bank / CSC", hi: "बैंक / CSC पर ये साथ ले जाएँ", ta: "வங்கி / CSC க்கு இவற்றை எடுத்துச் செல்லுங்கள்", od: "ବ୍ୟାଙ୍କ / CSC କୁ ଏଗୁଡ଼ିକ ନିଅନ୍ତୁ" },
  thisForm: { en: "this form (PDF or the SMS)", hi: "यह फ़ॉर्म (PDF या SMS)", ta: "இந்த படிவம் (PDF அல்லது SMS)", od: "ଏହି ଫର୍ମ (PDF କିମ୍ବା SMS)" },
  pdf: { en: "Open PDF", hi: "PDF खोलें", ta: "PDF திற", od: "PDF ଖୋଲନ୍ତୁ" },
  family: { en: "Show family live", hi: "परिवार को लाइव दिखाएँ", ta: "குடும்பத்திற்கு நேரலையில் காட்டு", od: "ପରିବାରକୁ ଲାଇଭ ଦେଖାନ୍ତୁ" },
  signNote: { en: "Sign or add your thumbprint yourself", hi: "दस्तख़त / अँगूठा आप ख़ुद लगाएँ", ta: "கையெழுத்தை நீங்களே இடுங்கள்", od: "ଦସ୍ତଖତ ଆପଣ ନିଜେ କରନ୍ତୁ" },
  homeHint: { en: "Say something like “I want to fill the MUDRA loan form”", hi: "बोलिए, जैसे — “मुद्रा लोन का फ़ॉर्म भरना है”", ta: "சொல்லுங்கள், உதாரணமாக — “முத்ரா கடன் படிவம் நிரப்ப வேண்டும்”", od: "କୁହନ୍ତୁ, ଯେପରି — “ମୁଦ୍ରା ଋଣ ଫର୍ମ ଭରିବାକୁ ଅଛି”" },
  edit: { en: "Change", hi: "बदलें", ta: "மாற்று", od: "ବଦଳାନ୍ତୁ" },
  replay: { en: "Play again", hi: "फिर सुनें", ta: "மீண்டும் கேள்", od: "ପୁଣି ଶୁଣନ୍ତୁ" },
  handoff: { en: "A helper will fill some answers on WhatsApp", hi: "कुछ सवाल मददगार WhatsApp से भरेंगे", ta: "சில கேள்விகளை உதவியாளர் நிரப்புவார்", od: "କିଛି ପ୍ରଶ୍ନ ସହାୟକ ଭରିବେ" },
  askHelper: { en: "Ask a helper", hi: "मददगार से भरवाएँ", ta: "உதவியாளரிடம் கேள்", od: "ସହାୟକଙ୍କୁ ପଚାରନ୍ତୁ" },
  hero1: { en: "You speak,", hi: "आप बोलो,", ta: "நீங்கள் பேசுங்கள்,", od: "ଆପଣ କୁହନ୍ତୁ," },
  hero2: { en: "the government listens.", hi: "सरकार सुनेगी।", ta: "அரசு கேட்கும்.", od: "ସରକାର ଶୁଣିବ।" },
  s1: { en: "MUDRA Loan", hi: "मुद्रा लोन", ta: "முத்ரா கடன்", od: "ମୁଦ୍ରା ଋଣ" },
  s2: { en: "PM-KISAN", hi: "पीएम-किसान", ta: "பிஎம்-கிசான்", od: "ପିଏମ-କିସାନ" },
  s3: { en: "Widow Pension", hi: "विधवा पेंशन", ta: "விதவை ஓய்வூதியம்", od: "ବିଧବା ଭତ୍ତା" },
  language: { en: "Language", hi: "भाषा", ta: "மொழி", od: "ଭାଷା" },
  startForm: { en: "Yes, fill the form", hi: "हाँ, फ़ॉर्म भरें", ta: "ஆம், படிவம் நிரப்பு", od: "ହଁ, ଫର୍ମ ଭରନ୍ତୁ" },
  notNow: { en: "Not now", hi: "अभी नहीं", ta: "இப்போது வேண்டாம்", od: "ଏବେ ନୁହେଁ" },
  detected: { en: "Speaking", hi: "भाषा", ta: "மொழி", od: "ଭାଷା" },
  netError: { en: "Connection problem — tap the mic to try again", hi: "नेटवर्क में दिक्कत — दोबारा कोशिश के लिए माइक दबाइए", ta: "இணைப்பில் சிக்கல் — மீண்டும் முயல மைக்கை அழுத்துங்கள்", od: "ନେଟୱର୍କ ସମସ୍ୟା — ପୁଣି ଚେଷ୍ଟା ପାଇଁ ମାଇକ ଦବାନ୍ତୁ" },
  micBlocked: { en: "Microphone is blocked — allow mic access in your browser", hi: "माइक बंद है — ब्राउज़र में माइक की अनुमति दीजिए", ta: "மைக் தடுக்கப்பட்டுள்ளது — உலாவியில் அனுமதி கொடுங்கள்", od: "ମାଇକ ବନ୍ଦ ଅଛି — ବ୍ରାଉଜରରେ ଅନୁମତି ଦିଅନ୍ତୁ" },
  restarted: { en: "Started a fresh session", hi: "नया सत्र शुरू किया", ta: "புதிய அமர்வு தொடங்கியது", od: "ନୂଆ ସେସନ ଆରମ୍ଭ ହେଲା" },
  startOver: { en: "Start over", hi: "फिर से शुरू करें", ta: "மீண்டும் தொடங்கு", od: "ପୁଣି ଆରମ୍ଭ କରନ୍ତୁ" },
  understanding: { en: "Understanding what you said", hi: "आपकी बात समझ रही हूँ", ta: "நீங்கள் சொன்னதைப் புரிந்துகொள்கிறேன்", od: "ଆପଣଙ୍କ କଥା ବୁଝୁଛି" },
} as const;
export type UIKey = keyof typeof UI;
export const ui = (k: UIKey, lang: Lang) => UI[k][lang] ?? UI[k].en;

const spring = { type: "spring" as const, stiffness: 420, damping: 30 };
export const glass = "border border-white/70 bg-white/70 shadow-[0_10px_40px_-12px_rgba(27,31,59,0.25)] backdrop-blur-xl";

// ------------------------------------------------------------------ "understanding…" (recording done, recogniser working)

/** Morphing sound bars + a light sweep across the label — replaces the bare "…" while speech is transcribed. */
export function Understanding({ lang, compact = false }: { lang: Lang; compact?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-3 rounded-full ${compact ? "" : "border border-white/80 bg-white/70 px-4 py-2 shadow-[0_8px_28px_-12px_rgba(27,31,59,0.4)] backdrop-blur-xl"}`}
      initial={{ opacity: 0, y: 8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6 }}
      transition={spring}
    >
      <span className="flex h-6 items-center gap-[3px]" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <motion.span
            key={i}
            className="w-[4px] rounded-full bg-gradient-to-t from-saffron to-indigo"
            initial={{ height: 6 }}
            animate={reduce ? { height: 12 } : { height: [6, 22, 10, 18, 6] }}
            transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.12, ease: "easeInOut" }}
          />
        ))}
      </span>
      <span className="relative overflow-hidden font-semibold text-ink" style={{ fontSize: compact ? "1.05rem" : "clamp(1rem, 2.4vh, 1.35rem)" }}>
        {ui("understanding", lang)}
        {!reduce && (
          <motion.span
            aria-hidden
            className="absolute inset-y-0 -left-1/3 w-1/3 skew-x-[-20deg] bg-gradient-to-r from-transparent via-white/80 to-transparent"
            animate={{ x: ["0%", "420%"] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
      </span>
    </motion.div>
  );
}

// ------------------------------------------------------------------ mic button: liquid, audio-reactive

export type Mode = "idle" | "listening" | "thinking" | "speaking";

const MIC_BG: Record<Mode, string> = {
  idle: "linear-gradient(140deg,#ffb15c 0%,#f28c28 45%,#d9601a 100%)",
  listening: "linear-gradient(140deg,#5fe07a 0%,#1a9e22 55%,#0e6e10 100%)",
  thinking: "linear-gradient(140deg,#a3a9d6 0%,#5d6280 100%)",
  speaking: "linear-gradient(140deg,#8b96ff 0%,#2f3a8f 70%)",
};
const BLOB = ["50% 50% 50% 50%", "58% 42% 55% 45% / 45% 55% 45% 55%", "44% 56% 40% 60% / 60% 40% 58% 42%", "50% 50% 50% 50%"];

// ring of sound bars around the mic: gentle breathing when idle, rhythmic when speaking, swells with the voice when listening
const RING_BARS = 48;
const RING_SEED = Array.from({ length: RING_BARS }, (_, i) => 0.45 + 0.55 * Math.abs(Math.sin(i * 2.399) * Math.cos(i * 0.7)));
const RING_COLOR: Record<Mode, string> = { idle: "bg-saffron", listening: "bg-leaf", thinking: "bg-indigo", speaking: "bg-indigo" };

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- parked, see MicButton
function WaveRing({ mode, react, size, reduce }: { mode: Mode; react: number; size: number; reduce: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  // cursor direction (radians) and closeness (0..1), sprung so the ring leans smoothly toward the pointer
  const angle = useMotionValue(-Math.PI / 2);
  const near = useSpring(0, { stiffness: 120, damping: 20 });
  useEffect(() => {
    if (reduce) return;
    const onMove = (e: PointerEvent) => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const dx = e.clientX - (box.left + box.width / 2);
      const dy = e.clientY - (box.top + box.height / 2);
      angle.set(Math.atan2(dy, dx));
      near.set(0.35 + 0.65 * Math.max(0, 1 - Math.hypot(dx, dy) / (size * 4)));
    };
    const onLeave = () => near.set(0);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [angle, near, size, reduce]);
  if (mode === "thinking") return null; // the orbiting conic ring takes over
  const r = size * 0.42;
  const len = size * 0.16;
  const w = Math.max(2.5, size * 0.016);
  const amp = mode === "idle" ? 0.7 : 1;
  const dur = mode === "idle" ? 2.2 : mode === "listening" ? 0.9 : 1.1;
  return (
    <motion.span
      ref={ref}
      className="pointer-events-none absolute inset-0"
      aria-hidden
      animate={{ scale: 1 + react * 0.9 }}
      transition={{ type: "spring", stiffness: 300, damping: 16 }}
    >
      {RING_SEED.map((s, i) => (
        <RingBar key={i} i={i} s={s} angle={angle} near={near} cls={RING_COLOR[mode]} w={w} len={len} r={r} size={size} amp={amp} dur={dur} reduce={reduce} />
      ))}
    </motion.span>
  );
}

function RingBar({ i, s, angle, near, cls, w, len, r, size, amp, dur, reduce }: { i: number; s: number; angle: MotionValue<number>; near: MotionValue<number>; cls: string; w: number; len: number; r: number; size: number; amp: number; dur: number; reduce: boolean }) {
  const deg = (i * 360) / RING_BARS;
  const own = ((deg - 90) * Math.PI) / 180; // bar 0 points up
  // bars facing the cursor stretch out (up to ~2.4x), the far side stays calm
  const reach = useTransform(() => 1 + near.get() * 1.4 * Math.max(0, Math.cos(angle.get() - own)) ** 3);
  return (
    <span className="absolute inset-0" style={{ transform: `rotate(${deg}deg)` }}>
      <motion.span className="absolute" style={{ width: w, height: len, left: size / 2 - w / 2, top: size / 2 - r - len, transformOrigin: "50% 100%", scaleY: reach }}>
        <motion.span
          className={`absolute inset-0 rounded-full ${cls}`}
          style={{ transformOrigin: "50% 100%", opacity: 0.8 }}
          initial={{ scaleY: 0.2 }}
          animate={reduce ? { scaleY: 0.35 } : { scaleY: [0.18, amp * s, 0.3, amp * s * 0.75, 0.18] }}
          transition={reduce ? { duration: 0.3 } : { duration: dur + s * 0.6, repeat: Infinity, delay: (i % 12) * 0.07, ease: "easeInOut" }}
        />
      </motion.span>
    </span>
  );
}

export function MicButton({ mode, level, onPress, onPressStart, size = 200 }: { mode: Mode; level: number; onPress: () => void; onPressStart?: () => void; size?: number }) {
  const reduce = useReducedMotion();
  const inner = size * 0.78;
  const react = mode === "listening" ? Math.min(level * 7, 0.3) : 0;
  return (
    <motion.button
      onPointerDown={() => onPressStart?.()}
      onClick={() => {
        navigator.vibrate?.(18);
        onPress();
      }}
      aria-label="mic"
      data-noburst
      className="relative grid place-items-center rounded-full outline-none"
      style={{ width: size, height: size }}
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.9 }}
      transition={{ type: "spring", stiffness: 400, damping: 17 }}
    >
      {/* halo rings */}
      {!reduce && (mode === "idle" || mode === "speaking") &&
        [0, 1, 2].map((i) => (
          <motion.span
            key={`${mode}-${i}`}
            className={`absolute inset-0 rounded-full ${mode === "idle" ? "border-2 border-saffron/60" : "border-2 border-indigo/40"}`}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: [0.8, 1.55], opacity: [0.35, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, delay: i * 0.85, ease: "easeOut" }}
          />
        ))}
      {/* sound-bar ring parked for now — uncomment to bring it back */}
      {/* <WaveRing key={mode} mode={mode} react={react} size={size} reduce={!!reduce} /> */}
      {/* listening: audio-reactive glow */}
      {mode === "listening" && (
        <motion.span
          className="absolute inset-0 rounded-full bg-leaf/25 blur-md"
          animate={{ scale: 1.05 + react * 2.2 }}
          transition={{ type: "spring", stiffness: 300, damping: 14 }}
        />
      )}
      {/* thinking: orbiting conic ring */}
      {mode === "thinking" && (
        <motion.span
          className="absolute inset-[3%] rounded-full"
          style={{ background: "conic-gradient(from 0deg, transparent 0 60%, #f28c28 75%, #2f3a8f 90%, transparent 100%)", WebkitMask: "radial-gradient(circle, transparent 62%, black 63%)", mask: "radial-gradient(circle, transparent 62%, black 63%)" }}
          animate={{ rotate: 360 }}
          transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
        />
      )}
      <motion.span
        className="relative grid place-items-center overflow-hidden text-white shadow-[0_18px_50px_-10px_rgba(27,31,59,0.55),inset_0_2px_10px_rgba(255,255,255,0.35)]"
        style={{ width: inner, height: inner, borderRadius: "50%" }}
        animate={{
          background: MIC_BG[mode],
          scale: 1 + react,
          borderRadius: mode === "listening" && !reduce ? BLOB : "50%",
        }}
        transition={{
          background: { duration: 0.5 },
          scale: { type: "spring", stiffness: 500, damping: 15 },
          borderRadius: mode === "listening" && !reduce ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" } : { duration: 0.3 },
        }}
      >
        {/* glossy highlight */}
        <span className="pointer-events-none absolute -top-1/4 left-1/2 h-1/2 w-3/4 -translate-x-1/2 rounded-full bg-white/25 blur-xl" />
        <AnimatePresence mode="wait">
          {mode === "speaking" ? (
            <motion.span key="spk" className="flex items-center gap-1.5" style={{ height: size * 0.26 }} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.5 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <motion.span key={i} className="block w-2 rounded-full bg-white" style={{ height: "100%" }} animate={{ scaleY: [0.3, 1, 0.45, 0.85, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.11 }} />
              ))}
            </motion.span>
          ) : mode === "thinking" ? (
            <motion.span key="thk" className="flex gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="h-3.5 w-3.5 rounded-full bg-white" animate={{ y: [0, -10, 0] }} transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.13 }} />
              ))}
            </motion.span>
          ) : (
            <motion.svg
              key="mic"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              style={{ width: size * 0.32, height: size * 0.32 }}
              initial={{ opacity: 0, scale: 0.4, rotate: -30 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.4 }}
              transition={spring}
            >
              <rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3.5" />
            </motion.svg>
          )}
        </AnimatePresence>
      </motion.span>
    </motion.button>
  );
}

// ------------------------------------------------------------------ waveform (lights green when speech is clear)

export function Waveform({ levels, clear, active }: { levels: number[]; clear: boolean; active: boolean }) {
  return (
    <div className="flex h-16 items-center justify-center gap-[3px]" aria-hidden>
      {levels.map((l, i) => (
        <motion.span
          key={i}
          className="w-[5px] rounded-full"
          animate={{
            height: Math.max(6, Math.min(64, l * 900)),
            backgroundColor: active ? (clear ? "#138808" : "#a3a7bd") : "#e8dfd0",
          }}
          transition={{ type: "spring", stiffness: 600, damping: 20 }}
        />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Form Mirror (the demo screen)

export function FormMirror({ snap, highlight, family = false }: { snap: Snapshot; highlight?: string | null; family?: boolean }) {
  const lang = snap.lang;
  const listRef = useRef<HTMLOListElement>(null);
  // keep the active row in view as the form fills
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>("[data-active=true]");
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [snap.currentFieldKey, highlight]);
  if (!snap.scheme) return null;
  const pct = (snap.progress.done / Math.max(1, snap.progress.total)) * 100;
  return (
    // near-opaque glass: the background sun must not glow through the form fields
    <motion.div layout className={`overflow-hidden rounded-3xl ${glass.replace("bg-white/70", "bg-white/[0.93]")}`}>
      <div className="tricolor h-1.5" />
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div>
          <div className="text-xs font-semibold tracking-wider text-muted uppercase">{snap.scheme.nameEn}</div>
          <div className="text-xl font-extrabold">{snap.scheme.name}</div>
        </div>
        <div className="relative grid h-14 w-14 shrink-0 place-items-center">
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#e9ebfa" strokeWidth="3.5" />
            <motion.circle cx="18" cy="18" r="15.5" fill="none" stroke="#138808" strokeWidth="3.5" strokeLinecap="round" pathLength={100} strokeDasharray="100" animate={{ strokeDashoffset: 100 - pct }} transition={{ type: "spring", stiffness: 80, damping: 18 }} />
          </svg>
          <span className="text-sm font-bold text-ink">
            <CountUp value={snap.progress.done} />/{snap.progress.total}
          </span>
        </div>
      </div>
      <ol ref={listRef} className="max-h-[62vh] divide-y divide-line/70 overflow-y-auto">
        {snap.fields.map((f, idx) => (
          <MirrorRow key={f.key} f={f} idx={idx} lang={lang} family={family} active={f.key === snap.currentFieldKey && (snap.phase === "ask" || snap.phase === "confirm")} hl={highlight === f.key} />
        ))}
      </ol>
    </motion.div>
  );
}

function MirrorRow({ f, idx, lang, family, active, hl }: { f: FieldView; idx: number; lang: Lang; family: boolean; active: boolean; hl: boolean }) {
  const shown = family || f.sensitive ? f.masked : f.display;
  const text = f.status === "help" ? ui("helper", lang) : shown ?? (active ? "…" : "—");
  return (
    <motion.li
      data-active={active || hl}
      layout
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: idx * 0.035, ...spring }}
      className="relative flex items-center gap-3 px-5 py-3"
    >
      {(active || hl) && (
        <motion.span layoutId="mirror-active" className="absolute inset-0 -z-0 bg-gradient-to-r from-saffron/20 via-saffron/8 to-transparent" transition={spring}>
          <motion.span className="absolute inset-y-0 left-0 w-1 bg-saffron" layoutId="mirror-bar" />
        </motion.span>
      )}
      <div className="relative min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          {f.formLabel}
          <AnimatePresence>
            {f.corrected && (
              <motion.span initial={{ scale: 0, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 15 }} className="rounded-md bg-saffron/15 px-1.5 text-xs font-semibold text-saffron-deep">
                {ui("changed", lang)}
              </motion.span>
            )}
            {f.reused && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="rounded-md bg-indigo-soft px-1.5 text-xs font-semibold text-indigo">
                {ui("reused", lang)}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${f.status}-${text}`}
            initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -10, filter: "blur(4px)" }}
            transition={{ duration: 0.25 }}
            className={`truncate text-lg ${f.status === "confirmed" ? "font-semibold" : f.status === "confirming" ? "font-semibold text-saffron-deep" : "text-muted/60"}`}
          >
            {text}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="relative grid h-8 w-8 shrink-0 place-items-center">
        <AnimatePresence mode="wait">
          {f.status === "confirmed" ? (
            <motion.span key="ok" className="grid h-8 w-8 place-items-center rounded-full bg-leaf text-white shadow-[0_4px_14px_-2px_rgba(19,136,8,0.6)]" initial={{ scale: 0 }} animate={{ scale: [0, 1.25, 1] }} exit={{ scale: 0 }} transition={{ duration: 0.45 }}>
              <DrawCheck className="h-5 w-5" delay={0.12} />
            </motion.span>
          ) : f.status === "help" ? (
            <motion.span key="help" initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-xl">🤝</motion.span>
          ) : active ? (
            <motion.span key="act" className="h-3.5 w-3.5 rounded-full bg-saffron" animate={{ scale: [1, 1.5, 1], opacity: [1, 0.6, 1] }} transition={{ duration: 1.1, repeat: Infinity }} />
          ) : (
            <motion.span key="pend" className="h-3 w-3 rounded-full border-2 border-line" initial={{ scale: 0 }} animate={{ scale: 1 }} />
          )}
        </AnimatePresence>
      </div>
    </motion.li>
  );
}

// ------------------------------------------------------------------ Eligibility verdict card

export function EligibilityCard({ snap }: { snap: Snapshot }) {
  const e = snap.eligibility;
  if (!e || !snap.scheme) return null;
  const ok = e.status !== "ineligible";
  const lang = snap.lang;
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
      className={`relative overflow-hidden rounded-3xl border-2 p-6 ${ok ? "border-leaf/60 bg-gradient-to-br from-leaf-soft via-white/80 to-white/60" : "border-saffron/70 bg-gradient-to-br from-saffron/15 via-white/80 to-white/60"} backdrop-blur-xl`}
    >
      <motion.span
        aria-hidden
        className={`absolute -top-20 -right-20 h-56 w-56 rounded-full blur-3xl ${ok ? "bg-leaf/30" : "bg-saffron/30"}`}
        animate={{ scale: [1, 1.2, 1], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 3, repeat: Infinity }}
      />
      <div className="relative flex items-center gap-4">
        <motion.div
          className={`grid h-16 w-16 shrink-0 place-items-center rounded-full text-white ${ok ? "bg-leaf shadow-[0_8px_30px_-4px_rgba(19,136,8,0.7)]" : "bg-saffron shadow-[0_8px_30px_-4px_rgba(242,140,40,0.7)]"}`}
          initial={{ scale: 0, rotate: -90 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.1 }}
        >
          {ok ? <DrawCheck className="h-9 w-9" delay={0.35} /> : <span className="text-3xl font-black">!</span>}
        </motion.div>
        <div>
          <div className="text-sm text-muted">{snap.scheme.name}</div>
          <motion.div className="text-2xl font-extrabold" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 }}>
            {ui(ok ? "eligible" : "ineligible", lang)}
          </motion.div>
        </div>
      </div>
      <motion.p className="relative mt-4 text-xl leading-relaxed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
        {ok ? e.benefit : e.failed[0]?.explain}
      </motion.p>
      {!ok && snap.suggestion && (
        <motion.div className="relative mt-4 rounded-2xl bg-white/90 p-4 shadow-sm" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, ...spring }}>
          <div className="text-base text-muted">{ui("tryInstead", lang)}</div>
          <div className="flex items-center gap-2 text-xl font-bold text-leaf">
            {snap.suggestion.name}
            <motion.span animate={{ x: [0, 6, 0] }} transition={{ duration: 1.2, repeat: Infinity }}>→</motion.span>
          </div>
        </motion.div>
      )}
      {e.category && (
        <motion.div className="relative mt-3 inline-block rounded-full bg-white/90 px-3 py-1 text-base font-semibold" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5, type: "spring", stiffness: 500, damping: 15 }}>
          MUDRA · {e.category}
        </motion.div>
      )}
      <div className="relative mt-4 text-sm text-muted">⚖️ {ui("rulesNote", lang)}</div>
    </motion.div>
  );
}

// ------------------------------------------------------------------ Read-back list

export function Readback({ snap, playing, onReplay, onEdit, onType }: {
  snap: Snapshot;
  playing: string | null;
  onReplay: (key: string) => void;
  onEdit: (key: string) => void;
  /** typed correction (no voice needed) */
  onType?: (key: string, value: string) => void;
}) {
  const lang = snap.lang;
  const [typing, setTyping] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const save = (key: string) => {
    if (draft.trim() && onType) onType(key, draft.trim());
    setTyping(null);
    setDraft("");
  };
  return (
    <div className={`overflow-hidden rounded-3xl ${glass}`}>
      <div className="flex items-center gap-2 border-b border-line/70 px-5 py-4 text-xl font-extrabold">
        <motion.span animate={{ rotate: [0, -12, 12, 0] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1 }}>🔊</motion.span>
        {ui("readback", lang)}
      </div>
      <motion.ul className="divide-y divide-line/70" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.05 } } }}>
        {snap.fields.map((f) => {
          const on = playing === f.key;
          return (
            <motion.li
              key={f.key}
              variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: spring } }}
              animate={{ backgroundColor: on ? "rgba(47,58,143,0.09)" : "rgba(255,255,255,0)", scale: on ? 1.01 : 1 }}
              className={`relative flex items-center gap-3 px-5 py-3 ${f.corrected ? "border-l-4 border-saffron" : ""}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-base text-muted">
                  {f.label}
                  {on && (
                    <span className="flex h-3 items-end gap-[2px]">
                      {[0, 1, 2].map((i) => (
                        <motion.span key={i} className="w-[3px] rounded-full bg-indigo" animate={{ height: ["30%", "100%", "30%"] }} transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.12 }} />
                      ))}
                    </span>
                  )}
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  {typing === f.key ? (
                    <motion.form
                      key="input"
                      className="mt-1 flex gap-2"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        save(f.key);
                      }}
                    >
                      <input
                        autoFocus
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => e.key === "Escape" && setTyping(null)}
                        inputMode={f.type === "digits" || f.type === "number" || f.type === "currency" ? "numeric" : "text"}
                        className="h-12 min-w-0 flex-1 rounded-xl border-2 border-indigo/40 bg-white px-3 text-xl font-semibold outline-none focus:border-indigo"
                        placeholder={f.display ?? ""}
                      />
                      <Press className="h-12 rounded-xl bg-leaf px-4 text-lg font-bold text-white">✓</Press>
                    </motion.form>
                  ) : (
                    <motion.div key="value" className="text-xl font-semibold break-words" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                      {f.status === "help" ? ui("helper", lang) : f.display ?? "—"}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <Press onClick={() => onReplay(f.key)} className="h-12 w-12 rounded-full bg-indigo-soft text-xl text-indigo" aria-label={ui("replay", lang)}>
                ▶
              </Press>
              {onType && typing !== f.key && (
                <Press
                  onClick={() => {
                    setTyping(f.key);
                    setDraft(f.value ?? "");
                  }}
                  className="h-12 w-12 rounded-full bg-saffron/15 text-xl text-saffron-deep"
                  aria-label={ui("typeIt", lang)}
                  title={ui("typeIt", lang)}
                >
                  ✏️
                </Press>
              )}
              <Press onClick={() => onEdit(f.key)} className="h-12 rounded-full border-2 border-saffron px-4 text-base font-semibold text-saffron-deep">
                🎙️ {ui("edit", lang)}
              </Press>
            </motion.li>
          );
        })}
      </motion.ul>
    </div>
  );
}

// ------------------------------------------------------------------ Done

export function DoneScreen({ snap, onShare, onFamily }: { snap: Snapshot; onShare: () => void; onFamily: () => void }) {
  const lang = snap.lang;
  const pdf = `/api/session/${snap.sessionId}/pdf`;
  const id = snap.trackingId ?? "";
  return (
    <div className="space-y-4">
      <motion.div
        className="relative overflow-hidden rounded-3xl border-2 border-leaf/60 bg-gradient-to-br from-leaf-soft via-white/85 to-white/70 p-6 text-center backdrop-blur-xl"
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 18 }}
      >
        <motion.div className="absolute inset-x-0 -top-24 mx-auto h-48 w-48 rounded-full bg-leaf/30 blur-3xl" animate={{ scale: [1, 1.3, 1] }} transition={{ duration: 2.5, repeat: Infinity }} />
        <motion.div
          className="relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-leaf text-white shadow-[0_10px_40px_-6px_rgba(19,136,8,0.75)]"
          initial={{ scale: 0 }}
          animate={{ scale: [0, 1.3, 1] }}
          transition={{ duration: 0.6, delay: 0.15 }}
        >
          <DrawCheck className="h-11 w-11" delay={0.45} />
        </motion.div>
        <motion.div className="relative mt-3 text-3xl font-extrabold" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }}>
          {ui("done", lang)}
        </motion.div>
        <div className="relative mt-1 text-lg text-muted">{snap.scheme?.name}</div>
        <div className="relative mt-4 text-base text-muted">{ui("tracking", lang)}</div>
        <div className="relative flex justify-center font-mono text-3xl font-extrabold tracking-wider" style={{ perspective: 600 }}>
          {id.split("").map((ch, i) => (
            <motion.span key={i} initial={{ rotateX: -90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ delay: 0.5 + i * 0.05, type: "spring", stiffness: 300, damping: 20 }}>
              {ch}
            </motion.span>
          ))}
        </div>
      </motion.div>
      {/* what to carry: the #1 reason applications bounce at the counter is a missing paper */}
      <motion.div className={`rounded-3xl p-5 ${glass}`} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, ...spring }}>
        <div className="mb-3 text-lg font-bold">📎 {ui("carry", lang)}</div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {[...(SCHEME_DOCS[snap.scheme?.code ?? ""] ?? []).map((d) => DOC_NAME[d][lang]), ui("thisForm", lang)].map((d, i) => (
            <motion.li
              key={d}
              className="flex items-center gap-3 rounded-2xl bg-white/70 px-4 py-3 text-lg font-semibold"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.35 + i * 0.08 }}
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-leaf-soft text-leaf">✓</span>
              {d}
            </motion.li>
          ))}
        </ul>
      </motion.div>
      <motion.div className={`overflow-hidden rounded-3xl ${glass}`} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, ...spring }}>
        <iframe src={`${pdf}#toolbar=0&view=FitH`} className="h-[420px] w-full" title="PDF" />
      </motion.div>
      <motion.div className="grid gap-3 sm:grid-cols-2" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 0.5 } } }}>
        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } }}>
          <Press sheen onClick={onShare} className="h-16 w-full rounded-2xl bg-gradient-to-br from-[#3be37f] to-[#14a84b] text-xl font-bold text-white shadow-[0_10px_30px_-8px_rgba(20,168,75,0.8)]">
            {ui("whatsapp", lang)}
          </Press>
        </motion.div>
        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } }}>
          <Press onClick={() => window.open(pdf, "_blank")} className="h-16 w-full rounded-2xl border-2 border-indigo bg-white/80 text-xl font-bold text-indigo">
            {ui("pdf", lang)}
          </Press>
        </motion.div>
      </motion.div>
      <Press onClick={onFamily} className="h-14 w-full rounded-2xl bg-indigo-soft text-lg font-semibold text-indigo">
        👨‍👩‍👧 {ui("family", lang)}
      </Press>
      <p className="text-center text-base text-muted">✍️ {ui("signNote", lang)}</p>
    </div>
  );
}

// ------------------------------------------------------------------ home: rotating example prompts

const EXAMPLES: Record<Lang, string[]> = {
  en: ["I need a loan for my shop", "How do I get PM-KISAN money?", "My husband passed away. Is there a pension?", "What papers do I need for a loan?", "I want to fill the MUDRA loan form"],
  hi: ["मुझे दुकान के लिए लोन चाहिए", "पीएम-किसान का पैसा कैसे मिलेगा?", "पति नहीं रहे, क्या पेंशन मिलेगी?", "लोन के लिए कौन से कागज़ चाहिए?", "मुद्रा लोन का फ़ॉर्म भरना है"],
  ta: ["என் கடைக்குக் கடன் வேண்டும்", "பிஎம்-கிசான் பணம் எப்படிப் பெறுவது?", "கணவர் இறந்துவிட்டார், ஓய்வூதியம் உண்டா?", "கடனுக்கு என்ன ஆவணங்கள் வேண்டும்?", "முத்ரா கடன் படிவம் நிரப்ப வேண்டும்"],
  od: ["ମୋ ଦୋକାନ ପାଇଁ ଋଣ ଦରକାର", "ପିଏମ-କିଷାନ ଟଙ୍କା କିପରି ମିଳିବ?", "ସ୍ୱାମୀ ନାହାନ୍ତି, ଭତ୍ତା ମିଳିବ କି?", "ଋଣ ପାଇଁ କେଉଁ କାଗଜ ଦରକାର?", "ମୁଦ୍ରା ଋଣ ଫର୍ମ ଭରିବାକୁ ଅଛି"],
};
const SAY_LIKE: Record<Lang, string> = { en: "Say something like", hi: "कुछ ऐसे बोलिए", ta: "இப்படிச் சொல்லுங்கள்", od: "ଏପରି କୁହନ୍ତୁ" };

/** "Say something like" + example prompts that roll up from below, pause, and roll out the top — one at a time. */
export function PromptTicker({ lang }: { lang: Lang }) {
  const reduce = useReducedMotion();
  const items = EXAMPLES[lang] ?? EXAMPLES.en;
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    const t = setInterval(() => setI((n) => (n + 1) % items.length), 2800);
    return () => clearInterval(t);
  }, [lang, items.length]);
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="text-[0.62em] font-semibold tracking-wide text-muted uppercase">{SAY_LIKE[lang]}</span>
      <div className="relative w-full overflow-hidden [mask-image:linear-gradient(180deg,transparent,black_22%,black_78%,transparent)]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${lang}-${i}`}
            className="px-6 py-1 text-center leading-snug font-semibold whitespace-nowrap max-sm:whitespace-normal"
            initial={reduce ? { opacity: 0 } : { y: "100%", opacity: 0, filter: "blur(3px)" }}
            animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
            exit={reduce ? { opacity: 0 } : { y: "-100%", opacity: 0, filter: "blur(3px)" }}
            transition={{ type: "spring", stiffness: 140, damping: 20 }}
          >
            “{items[i]}”
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="flex gap-1.5">
        {items.map((_, k) => (
          <motion.span key={k} className="h-1.5 w-1.5 rounded-full bg-saffron" animate={{ scale: k === i ? 1.5 : 1, opacity: k === i ? 1 : 0.3 }} transition={{ duration: 0.3 }} />
        ))}
      </div>
    </div>
  );
}
