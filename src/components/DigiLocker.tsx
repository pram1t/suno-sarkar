"use client";
/**
 * DigiLocker document fetch for the web app. Shown when a form starts:
 *   1. "Is your Aadhaar linked to your mobile?"   no → fill by questions
 *   2. consent naming each document AND the only details taken from it, Aadhaar-linked mobile
 *   3. OTP (6 boxes)
 *   4. fetching animation: documents arrive one by one, then the filled details fly into the form
 * Source is a DEMO (production: DigiLocker requester API); nothing here imitates DigiLocker's branding.
 */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/engine/i18n";
import type { TurnResult } from "@/lib/engine/types";
import { Press } from "./fx";
import { glass } from "./ui";

type Doc = { type: string; name: string; fields: string };
export type DlResult = TurnResult & { filled: string[]; documents: { type: string; name: string }[] };

const ICON: Record<string, string> = { aadhaar: "🪪", bank_passbook: "🏦", land_record: "🌾", death_certificate: "📜", ration_card: "🍚" };

const T = {
  linkTitle: { en: "Is your Aadhaar linked to your mobile number?", hi: "क्या आपका आधार आपके मोबाइल नंबर से जुड़ा है?", ta: "உங்கள் ஆதார் உங்கள் மொபைல் எண்ணுடன் இணைக்கப்பட்டுள்ளதா?", od: "ଆପଣଙ୍କ ଆଧାର ମୋବାଇଲ ନମ୍ବର ସହ ଯୋଡ଼ା କି?" },
  linkSub: { en: "If yes, I can bring your details from DigiLocker, so you answer fewer questions.", hi: "अगर हाँ, तो मैं आपकी जानकारी डिजिलॉकर से ले आऊँगी, और आपको कम सवालों के जवाब देने होंगे।", ta: "ஆம் என்றால், DigiLocker இலிருந்து விவரங்களைப் பெறுவேன்; குறைவான கேள்விகள்.", od: "ହଁ ହେଲେ, DigiLocker ରୁ ତଥ୍ୟ ଆଣିବି, କମ ପ୍ରଶ୍ନ।" },
  yesLinked: { en: "Yes, it's linked", hi: "हाँ, जुड़ा है", ta: "ஆம், இணைக்கப்பட்டுள்ளது", od: "ହଁ, ଯୋଡ଼ା" },
  noManual: { en: "No — I'll answer questions", hi: "नहीं — सवालों से भरेंगे", ta: "இல்லை — கேள்விகளால் நிரப்புவோம்", od: "ନା — ପ୍ରଶ୍ନରେ ଭରିବା" },
  consentTitle: { en: "Only these will be taken from your DigiLocker", hi: "आपके डिजिलॉकर से सिर्फ़ ये लिया जाएगा", ta: "உங்கள் DigiLocker இலிருந்து இவை மட்டுமே எடுக்கப்படும்", od: "DigiLocker ରୁ କେବଳ ଏଗୁଡ଼ିକ ନିଆଯିବ" },
  nothingElse: { en: "Nothing else. Aadhaar is kept as its last 4 digits only.", hi: "इसके अलावा कुछ नहीं। आधार के सिर्फ़ आख़िरी 4 अंक रखे जाते हैं।", ta: "வேறு எதுவும் இல்லை. ஆதாரின் கடைசி 4 இலக்கங்கள் மட்டுமே.", od: "ଆଉ କିଛି ନୁହେଁ। ଆଧାରର କେବଳ ଶେଷ 4 ଅଙ୍କ।" },
  mobile: { en: "Aadhaar-linked mobile number", hi: "आधार से जुड़ा मोबाइल नंबर", ta: "ஆதார் இணைந்த மொபைல் எண்", od: "ଆଧାର ସହ ଯୋଡ଼ା ମୋବାଇଲ ନମ୍ବର" },
  sendOtp: { en: "Send OTP", hi: "ओटीपी भेजें", ta: "OTP அனுப்பு", od: "OTP ପଠାନ୍ତୁ" },
  otpTitle: { en: "Enter the OTP", hi: "ओटीपी डालिए", ta: "OTP ஐ உள்ளிடுங்கள்", od: "OTP ଦିଅନ୍ତୁ" },
  sentTo: { en: "Sent by SMS to", hi: "एसएमएस से भेजा गया:", ta: "SMS மூலம் அனுப்பப்பட்டது:", od: "SMS ରେ ପଠାଗଲା:" },
  verify: { en: "Verify & fetch", hi: "जाँचें और लाएँ", ta: "சரிபார்த்து பெறு", od: "ଯାଞ୍ଚ କରି ଆଣନ୍ତୁ" },
  resend: { en: "Resend OTP", hi: "दोबारा भेजें", ta: "மீண்டும் அனுப்பு", od: "ପୁଣି ପଠାନ୍ତୁ" },
  wrong: { en: "That OTP didn't match. Try again.", hi: "ओटीपी मेल नहीं खाया। फिर से डालिए।", ta: "OTP பொருந்தவில்லை. மீண்டும் முயலுங்கள்.", od: "OTP ମେଳ ଖାଇଲା ନାହିଁ।" },
  expired: { en: "That OTP has expired. Tap resend.", hi: "ओटीपी पुराना हो गया। दोबारा भेजिए।", ta: "OTP காலாவதியானது. மீண்டும் அனுப்புங்கள்.", od: "OTP ପୁରୁଣା। ପୁଣି ପଠାନ୍ତୁ।" },
  badMobile: { en: "Please enter a 10-digit mobile number.", hi: "10 अंकों का मोबाइल नंबर डालिए।", ta: "10 இலக்க மொபைல் எண்ணை உள்ளிடுங்கள்.", od: "10 ଅଙ୍କର ମୋବାଇଲ ନମ୍ବର ଦିଅନ୍ତୁ।" },
  fetching: { en: "Fetching from DigiLocker…", hi: "डिजिलॉकर से ला रही हूँ…", ta: "DigiLocker இலிருந்து பெறுகிறேன்…", od: "DigiLocker ରୁ ଆଣୁଛି…" },
  filledN: { en: "details filled for you", hi: "जानकारियाँ अपने-आप भर गईं", ta: "விவரங்கள் நிரப்பப்பட்டன", od: "ତଥ୍ୟ ପୂରଣ ହେଲା" },
  demo: { en: "demo source · real DigiLocker API in pilot", hi: "डेमो स्रोत · पायलट में असली डिजिलॉकर", ta: "டெமோ மூலம் · பைலட்டில் உண்மையான DigiLocker", od: "ଡେମୋ ଉତ୍ସ · ପାଇଲଟରେ ପ୍ରକୃତ DigiLocker" },
} as const;
const tr = (k: keyof typeof T, l: Lang) => T[k][l];

export function DigiLockerFlow({ sessionId, lang, fieldLabel, onDone, onSkip }: {
  sessionId: string;
  lang: Lang;
  fieldLabel: (key: string, r: DlResult) => string;
  onDone: (r: DlResult) => void;
  onSkip: () => void;
}) {
  const [step, setStep] = useState<"link" | "consent" | "otp" | "fetching">("link");
  const [docs, setDocs] = useState<Doc[]>([]);
  const [mobile, setMobile] = useState("");
  const [masked, setMasked] = useState("");
  const [otp, setOtp] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DlResult | null>(null);
  const [shake, setShake] = useState(0);
  const otpRef = useRef<HTMLInputElement>(null);

  const call = (body: object) =>
    fetch(`/api/session/${sessionId}/digilocker`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ ok: r.ok, j: await r.json() }));

  useEffect(() => {
    void call({ action: "docs" }).then(({ j }) => setDocs(j.docs ?? []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const sendOtp = async () => {
    if (!/^[6-9]\d{9}$/.test(mobile)) return setErr(tr("badMobile", lang));
    setBusy(true);
    setErr("");
    const { ok, j } = await call({ action: "start", mobile });
    setBusy(false);
    if (!ok) return setErr(tr("badMobile", lang));
    setMasked(j.masked);
    setOtp("");
    setStep("otp");
    setTimeout(() => otpRef.current?.focus(), 250);
  };

  const verify = async () => {
    if (otp.length !== 6) return;
    setBusy(true);
    setErr("");
    const { ok, j } = await call({ action: "verify", mobile, otp });
    setBusy(false);
    if (!ok) {
      setShake((n) => n + 1);
      setOtp("");
      return setErr(tr(String(j.error).includes("expired") || String(j.error).includes("none") ? "expired" : "wrong", lang));
    }
    setResult(j);
    setStep("fetching");
  };

  // auto-submit when 6 digits are in
  useEffect(() => {
    if (step === "otp" && otp.length === 6 && !busy) void verify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp]);

  // the fetching animation runs on the real result, then hands it back
  useEffect(() => {
    if (step !== "fetching" || !result) return;
    const ms = 900 + result.documents.length * 700 + result.filled.length * 180 + 900;
    const t = setTimeout(() => onDone(result), ms);
    return () => clearTimeout(t);
  }, [step, result, onDone]);

  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-ink/30 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div
        className={`relative w-full max-w-lg overflow-hidden rounded-[2rem] p-6 sm:p-8 ${glass}`}
        style={{ background: "rgba(255,255,255,0.94)" }}
        initial={{ y: 40, scale: 0.94, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
      >
        {/* header */}
        <div className="mb-5 flex items-center gap-3">
          <motion.div
            className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#4b5bd7] to-[#2f3a8f] text-2xl text-white shadow-lg"
            animate={step === "fetching" ? { rotate: [0, -8, 8, 0] } : {}}
            transition={{ duration: 0.8, repeat: step === "fetching" ? Infinity : 0 }}
          >
            🔐
          </motion.div>
          <div>
            <div className="text-lg font-extrabold">DigiLocker</div>
            <div className="text-xs text-muted">{tr("demo", lang)}</div>
          </div>
          <div className="ml-auto flex gap-1.5">
            {(["link", "consent", "otp", "fetching"] as const).map((s, i) => (
              <motion.span key={s} className="h-1.5 rounded-full bg-indigo" animate={{ width: s === step ? 22 : 8, opacity: ["link", "consent", "otp", "fetching"].indexOf(step) >= i ? 1 : 0.25 }} />
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {step === "link" && (
            <motion.div key="link" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-5">
              <div className="text-center text-6xl">🪪🔗📱</div>
              <h2 className="text-center text-2xl leading-snug font-extrabold">{tr("linkTitle", lang)}</h2>
              <p className="text-center text-lg text-muted">{tr("linkSub", lang)}</p>
              <div className="grid gap-3">
                <Press sheen onClick={() => setStep("consent")} className="h-16 rounded-2xl bg-gradient-to-br from-[#4b5bd7] to-[#2f3a8f] text-xl font-bold text-white shadow-lg">
                  ✓ {tr("yesLinked", lang)}
                </Press>
                <Press onClick={onSkip} className="h-14 rounded-2xl border-2 border-ink/15 bg-white text-lg font-semibold">
                  {tr("noManual", lang)}
                </Press>
              </div>
            </motion.div>
          )}

          {step === "consent" && (
            <motion.div key="consent" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-4">
              <h2 className="text-2xl leading-snug font-extrabold">{tr("consentTitle", lang)}</h2>
              <ul className="space-y-2.5">
                {docs.map((d, i) => (
                  <motion.li key={d.type} className="flex items-center gap-3 rounded-2xl bg-indigo-soft/60 px-4 py-3" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 * i }}>
                    <span className="text-3xl">{ICON[d.type] ?? "📄"}</span>
                    <span>
                      <span className="block text-lg font-bold">{d.name}</span>
                      <span className="block text-sm text-muted">{d.fields}</span>
                    </span>
                  </motion.li>
                ))}
              </ul>
              <p className="text-sm text-muted">🛡️ {tr("nothingElse", lang)}</p>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-muted">{tr("mobile", lang)}</span>
                <div className="flex items-center rounded-2xl border-2 border-ink/15 bg-white px-4 focus-within:border-indigo">
                  <span className="mr-2 text-xl text-muted">+91</span>
                  <input
                    inputMode="numeric"
                    autoFocus
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    onKeyDown={(e) => e.key === "Enter" && void sendOtp()}
                    className="h-14 w-full bg-transparent font-mono text-2xl tracking-widest outline-none"
                    placeholder="98765 43210"
                  />
                </div>
              </label>
              {err && <p className="text-base font-semibold text-red-600">{err}</p>}
              <div className="grid gap-3">
                <Press sheen onClick={() => void sendOtp()} className="h-16 rounded-2xl bg-gradient-to-br from-[#4b5bd7] to-[#2f3a8f] text-xl font-bold text-white shadow-lg disabled:opacity-60">
                  {busy ? "…" : `📩 ${tr("sendOtp", lang)}`}
                </Press>
                <Press onClick={onSkip} className="h-12 rounded-2xl text-base font-semibold text-muted">
                  {tr("noManual", lang)}
                </Press>
              </div>
            </motion.div>
          )}

          {step === "otp" && (
            <motion.div key="otp" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-5">
              <h2 className="text-center text-2xl font-extrabold">{tr("otpTitle", lang)}</h2>
              <p className="text-center text-lg text-muted">
                {tr("sentTo", lang)} <span className="font-mono font-bold text-ink">+91 {masked}</span>
              </p>
              <motion.div key={shake} className="relative mx-auto flex w-fit gap-2" animate={shake ? { x: [0, -12, 12, -8, 8, 0] } : {}} transition={{ duration: 0.4 }} onClick={() => otpRef.current?.focus()}>
                {Array.from({ length: 6 }).map((_, i) => (
                  <motion.div
                    key={i}
                    className={`grid h-16 w-12 place-items-center rounded-xl border-2 font-mono text-3xl font-extrabold ${otp.length === i ? "border-indigo bg-indigo-soft/50" : "border-ink/15 bg-white"}`}
                    animate={{ scale: otp[i] ? [1.15, 1] : 1 }}
                  >
                    {otp[i] ?? ""}
                  </motion.div>
                ))}
                <input
                  ref={otpRef}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="absolute inset-0 opacity-0"
                  aria-label={tr("otpTitle", lang)}
                />
              </motion.div>
              {err && <p className="text-center text-base font-semibold text-red-600">{err}</p>}
              <div className="grid gap-3">
                <Press sheen onClick={() => void verify()} className="h-16 rounded-2xl bg-gradient-to-br from-[#4b5bd7] to-[#2f3a8f] text-xl font-bold text-white shadow-lg">
                  {busy ? "…" : `🔓 ${tr("verify", lang)}`}
                </Press>
                <Press onClick={() => void sendOtp()} className="h-12 rounded-2xl text-base font-semibold text-indigo">
                  ↻ {tr("resend", lang)}
                </Press>
              </div>
            </motion.div>
          )}

          {step === "fetching" && result && (
            <motion.div key="fetching" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="space-y-4">
              <div className="flex items-center gap-2 text-lg font-bold text-indigo">
                <motion.span className="inline-block h-4 w-4 rounded-full border-[3px] border-indigo border-t-transparent" animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }} />
                {tr("fetching", lang)}
              </div>
              <ul className="space-y-2.5">
                {result.documents.map((d, i) => (
                  <motion.li
                    key={d.type}
                    className="flex items-center gap-3 rounded-2xl border border-indigo/15 bg-white px-4 py-3 shadow-sm"
                    initial={{ opacity: 0, x: -40, rotate: -3 }}
                    animate={{ opacity: 1, x: 0, rotate: 0 }}
                    transition={{ delay: 0.5 + i * 0.7, type: "spring", stiffness: 220, damping: 18 }}
                  >
                    <span className="text-3xl">{ICON[d.type] ?? "📄"}</span>
                    <span className="flex-1 text-lg font-bold">{d.name}</span>
                    <motion.span
                      className="grid h-8 w-8 place-items-center rounded-full bg-leaf text-white"
                      initial={{ scale: 0 }}
                      animate={{ scale: [0, 1.3, 1] }}
                      transition={{ delay: 0.9 + i * 0.7, duration: 0.4 }}
                    >
                      ✓
                    </motion.span>
                  </motion.li>
                ))}
              </ul>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 + result.documents.length * 0.7 }}>
                <div className="mb-2 text-base font-semibold text-muted">
                  ✨ {result.filled.length} {tr("filledN", lang)}
                </div>
                <div className="flex flex-wrap gap-2">
                  {result.filled.map((k, i) => (
                    <motion.span
                      key={k}
                      className="rounded-full bg-leaf-soft px-3 py-1.5 text-base font-semibold text-leaf"
                      initial={{ opacity: 0, y: 18, scale: 0.7 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: 0.8 + result.documents.length * 0.7 + i * 0.18, type: "spring", stiffness: 300, damping: 16 }}
                    >
                      ✓ {fieldLabel(k, result)}
                    </motion.span>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
