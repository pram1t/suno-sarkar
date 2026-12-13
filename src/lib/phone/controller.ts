/**
 * The phone line: the same conversation engine as the app, driven by Twilio call webhooks.
 *
 * Every webhook is stateless — all memory lives in Postgres (Caller + Session), keyed by caller ID —
 * so any server instance can answer any step of any call, and a caller who hangs up and calls back
 * (e.g. after reading an OTP) continues exactly where they were.
 *
 *   call ─▶ /api/voice/incoming ─▶ (language menu) ─▶ engine turns ─▶ docs offer ─▶ OTP SMS + hang up
 *   call back ─▶ recognised by caller ID ─▶ OTP ─▶ fetch only the needed documents ─▶ prefill ─▶ finish
 *   ─▶ confirmation SMS (tracking id, demo application ref, documents to carry, PDF link)
 */
import type { Caller, Prisma } from "@prisma/client";
import { prisma } from "../db";
import { handleTurn, prefillFromDocuments, snapshot, startSession } from "../engine/orchestrator";
import { detectYesNo, parseDigits } from "../engine/parse";
import type { Lang } from "../engine/i18n";
import type { Snapshot, TurnResult } from "../engine/types";
import { sarvamEnabled } from "../sarvam";
import { ttsUrl } from "../security/tts-sign";
import { docList, fetchDocuments, SCHEME_DOCS } from "./documents";
import { docsWithFields } from "../engine/docs-meta";
import { GATHER_LANG, pl, SAY_LANG, SMS } from "./lines";
import { issueOtp, verifyOtp } from "./otp";
import { sendSms, twiml, type Verb } from "./twilio";

type Stage = "new" | "lang" | "engine" | "link_check" | "docs_offer" | "otp_wait" | "otp_entry" | "addr_check";
interface StageData {
  expect?: TurnResult["expect"];
  silences?: number;
  /** session id the DigiLocker offer was made for (per form, not per caller) */
  docsOffered?: string;
  /** session id where the caller chose to fill by questions (no DigiLocker) */
  manualFor?: string;
  /** address from Aadhaar, waiting to be confirmed as still current when the form reaches it */
  addrSuggest?: string;
  confirmSent?: string;
  /** this call came back for the OTP: after the language menu, resume at the OTP */
  resumeOtp?: boolean;
}

const MENTIONS_OTP = /\b(otp|o\.?\s?t\.?\s?p)\b|ओटीपी|ओ टी पी|ஓடிபி/i;
const HINTS = "loan, MUDRA, mudra loan, kisan, PM Kisan, pension, vidhwa pension, haan, nahi, yes, no";

export interface CallEvent {
  phone: string; // E.164 caller id
  callSid: string;
  speech?: string;
  confidence?: number;
  digits?: string;
  origin: string; // public base url, for absolute links in SMS
}

// ---------------------------------------------------------------- speaking

function speak(text: string, lang: Lang): Verb {
  if (sarvamEnabled()) return { play: ttsUrl(text, lang) }; // signed: /api/tts only speaks server-issued lines
  return { say: text, lang: SAY_LANG[lang] };
}

function ask(text: string, lang: Lang, step: string, opts: { numDigits?: number; timeout?: number } = {}): Response {
  return twiml([
    { gather: { action: `/api/voice/turn?step=${step}`, lang: GATHER_LANG[lang], hints: HINTS, ...opts }, inner: [speak(text, lang)] },
    // no answer at all: Twilio falls through to here
    { redirect: `/api/voice/turn?step=${step}&silent=1` },
  ]);
}

function hangup(text: string, lang: Lang): Response {
  return twiml([speak(text, lang), { pause: 1 }, { hangup: true }]);
}

/** what the caller can answer with: a yes/no FORM question takes keypad 1/2 just like a confirmation */
function px(r: { expect: TurnResult["expect"]; snapshot: Snapshot }): TurnResult["expect"] {
  const cur = r.snapshot.fields.find((f) => f.key === r.snapshot.currentFieldKey);
  return r.expect === "value" && cur?.type === "yesno" ? "yesno" : r.expect;
}

const joinSay = (r: { say: { text: string }[] }) => r.say.map((s) => s.text).join(" ");

function withKeypadHint(text: string, expect: TurnResult["expect"], lang: Lang): string {
  if (expect === "yesno") return `${text} ${pl("keypadYesNo", lang)}`;
  if (expect === "digits") return `${text} ${pl("keypadDigits", lang)}`;
  return text;
}

// ---------------------------------------------------------------- state

async function setStage(caller: Caller, stage: Stage, patch: Partial<StageData> = {}, extra: Partial<Pick<Caller, "sessionId" | "lang">> = {}) {
  const data = { ...((caller.stageData as StageData | null) ?? {}), ...patch };
  const c = await prisma.caller.update({
    where: { id: caller.id },
    data: { stage, stageData: data as Prisma.InputJsonValue, ...extra },
  });
  Object.assign(caller, c);
  return c;
}
const sd = (c: Caller) => (c.stageData as StageData | null) ?? {};
const langOf = (c: Caller): Lang => (c.lang as Lang) ?? "hi";

// ---------------------------------------------------------------- entry points

export async function onIncoming(ev: CallEvent): Promise<Response> {
  const caller = await prisma.caller.upsert({
    where: { phone: ev.phone },
    create: { phone: ev.phone },
    update: { callCount: { increment: 1 } },
  });
  await prisma.phoneCall.upsert({
    where: { callSid: ev.callSid },
    create: { callSid: ev.callSid, callerId: caller.id, sessionId: caller.sessionId },
    update: {},
  });
  // every call starts by asking the language; a caller who hung up to read the OTP is resumed right after
  await setStage(caller, "lang", { resumeOtp: caller.stage === "otp_wait" && !!caller.sessionId, silences: 0 });
  return ask(pl("menu", "hi"), "hi", "lang", { numDigits: 1 });
}

/** came back after hanging up to read the OTP: recognise them and pick up the form where it was */
async function resumeForOtp(caller: Caller): Promise<Response> {
  const lang = langOf(caller);
  await prisma.session.update({ where: { id: caller.sessionId! }, data: { lang } });
  const snap = await snapshot(caller.sessionId!);
  await setStage(caller, "otp_entry", { silences: 0, resumeOtp: false });
  return ask(
    pl(snap.progress.done ? "welcomeBackOtp" : "welcomeBackOtpNew", lang, { scheme: snap.scheme?.name ?? "", done: snap.progress.done, total: snap.progress.total }),
    lang,
    "otp",
    { numDigits: 6, timeout: 10 },
  );
}

/** Start or resume the form for a caller whose language we know. */
async function beginEngine(caller: Caller): Promise<Response> {
  const lang = langOf(caller);
  const r0 = await startSession(`tel:${caller.phone}`, lang);
  // the language chosen at the menu is the conversation's language, also for a resumed form
  await prisma.session.update({ where: { id: r0.sessionId }, data: { channel: "phone", lang } });
  const r = r0.snapshot.lang === lang ? r0 : { ...r0, say: r0.say.length ? [{ text: pl("resumeShort", lang, { scheme: r0.snapshot.scheme?.name ?? "" }), kind: "question" as const }] : [] };
  await setStage(caller, "engine", { expect: px(r), silences: 0 }, { sessionId: r.sessionId });
  // an unfinished form → offer to resume it; a finished one → say so; otherwise a fresh hello
  let text = r.say.length ? withKeypadHint(joinSay(r), px(r), lang) : pl("hello", lang);
  if (!r.say.length) {
    const done = await prisma.session.findFirst({
      where: { deviceId: `tel:${caller.phone}`, status: "done", trackingId: { not: null }, updatedAt: { gte: new Date(Date.now() - 30 * 864e5) } },
      orderBy: { updatedAt: "desc" },
    });
    if (done) {
      const s = await snapshot(done.id);
      text = pl("welcomeDone", lang, { scheme: s.scheme?.name ?? "", tracking: (done.trackingId ?? "").split("-").pop()!.split("").join(" ") });
    }
  }
  return ask(text, lang, "engine");
}

export async function onTurn(step: string, ev: CallEvent & { silent?: boolean }): Promise<Response> {
  const caller = await prisma.caller.findUnique({ where: { phone: ev.phone } });
  if (!caller) return onIncoming(ev);
  const lang = langOf(caller);
  const heard = (ev.speech ?? "").trim();
  const digits = (ev.digits ?? "").replace(/[^\d]/g, "");

  // waiting for the OTP and nothing came: they probably need to read the SMS — let them call back
  if (step === "otp" && !heard && !digits) return hangup(pl("otpCallBack", lang), lang);

  // silence handling: repeat, then let them go after three empty turns
  if (!heard && !digits) {
    const silences = (sd(caller).silences ?? 0) + 1;
    await setStage(caller, caller.stage as Stage, { silences });
    if (silences >= 3) return hangup(pl("bye", lang), lang);
  } else if (sd(caller).silences) {
    await setStage(caller, caller.stage as Stage, { silences: 0 });
  }

  switch (step) {
    case "lang": {
      const pick = digits[0] ?? "";
      const l: Lang =
        pick === "2" || /english|इंग्लिश/i.test(heard) ? "en"
          : pick === "3" || /tamil|தமிழ்/i.test(heard) ? "ta"
            : pick === "4" || /odia|oriya|ଓଡ଼ିଆ|ଓଡିଆ|ओड़िया|उड़िया/i.test(heard) ? "od"
              : "hi";
      if (!pick && !heard) return ask(pl("menu", "hi"), "hi", "lang", { numDigits: 1 });
      await prisma.caller.update({ where: { id: caller.id }, data: { lang: l } });
      caller.lang = l;
      if (sd(caller).resumeOtp && caller.sessionId) return resumeForOtp(caller);
      return beginEngine(caller);
    }

    case "link_check": {
      // one question decides the path: Aadhaar linked to the mobile → DigiLocker; otherwise by questions
      const yn = digits === "1" ? "yes" : digits === "2" ? "no" : detectYesNo(heard);
      if (yn === "yes") {
        await setStage(caller, "docs_offer");
        return ask(pl("docsOffer", lang, { docs: await docsFor(caller, lang) }), lang, "docs_offer", { numDigits: 1 });
      }
      if (yn === "no") return manualPath(caller);
      return ask(pl("linkCheck", lang), lang, "link_check", { numDigits: 1 });
    }

    case "docs_offer": {
      // "no, I want to give the OTP" means yes: mentioning the OTP wins over a leading "no"
      const yn = digits === "1" ? "yes" : digits === "2" ? "no" : MENTIONS_OTP.test(heard) ? "yes" : detectYesNo(heard);
      if (yn === "yes") {
        const code = await issueOtp(caller.phone);
        await sendSms(caller.phone, SMS.otp(code, lang), "otp");
        // keep the line open: say/type it now, or hang up and call back (otp_wait makes the call-back resume)
        await setStage(caller, "otp_wait");
        return ask(pl("otpSentStay", lang), lang, "otp", { numDigits: 6, timeout: 15 });
      }
      if (yn === "no") return manualPath(caller);
      return ask(pl("docsOffer", lang, { docs: await docsFor(caller, lang) }), lang, "docs_offer", { numDigits: 1 });
    }

    case "addr_check": {
      // "is the Aadhaar address still where you live?" yes → use it; no → ask the current one + PIN
      const yn = digits === "1" ? "yes" : digits === "2" ? "no" : detectYesNo(heard);
      const addr = sd(caller).addrSuggest;
      if (yn === "yes" && addr && caller.sessionId) {
        const base = { confidence: 1, lang: null, heardLang: lang, noisy: false } as const;
        const r = await handleTurn(caller.sessionId, { ...base, text: addr }); // taken as said → next question
        await setStage(caller, "engine", { addrSuggest: undefined, expect: px(r) });
        return engineReply(caller, r, ev, pl("addrKept", lang));
      }
      if (yn === "no" || !addr) {
        await setStage(caller, "engine", { addrSuggest: undefined, expect: "value" });
        return ask(pl("addrNew", lang), lang, "engine");
      }
      return ask(pl("addrCheck", lang, { addr }), lang, "addr_check", { numDigits: 1 });
    }

    case "otp": {
      const code = digits || parseDigits(heard);
      if (code.length < 6) return ask(pl("otpWrong", lang), lang, "otp", { numDigits: 6, timeout: 10 });
      const res = await verifyOtp(caller.phone, code);
      if (res === "wrong") return ask(pl("otpWrong", lang), lang, "otp", { numDigits: 6, timeout: 10 });
      if (res !== "ok") {
        // expired / too many tries / none open: never skip silently — offer a fresh OTP
        await setStage(caller, "docs_offer");
        return ask(pl("otpExpired", lang), lang, "docs_offer", { numDigits: 1 });
      }
      return afterConsent(caller);
    }

    default:
      return engineTurn(caller, ev, heard, digits);
  }
}

// ---------------------------------------------------------------- engine turn

async function engineTurn(caller: Caller, ev: CallEvent, heard: string, digits: string): Promise<Response> {
  const lang = langOf(caller);
  if (!caller.sessionId) return beginEngine(caller);
  const expect = sd(caller).expect;
  if (heard && MENTIONS_OTP.test(heard)) {
    const fetched = caller.sessionId ? await prisma.fetchedDocument.count({ where: { sessionId: caller.sessionId } }) : 0;
    if (!fetched) {
      await setStage(caller, "docs_offer", { docsOffered: caller.sessionId });
      return ask(pl("docsOffer", lang, { docs: await docsFor(caller, lang) }), lang, "docs_offer", { numDigits: 1 });
    }
  }
  // keypad: 1/2 answer yes/no questions; anything else is a typed number
  const text = heard || (expect === "yesno" ? (digits === "1" ? "yes" : digits === "2" ? "no" : digits) : digits);

  const r = await handleTurn(caller.sessionId, {
    text,
    confidence: heard ? (ev.confidence ?? null) : 1,
    lang: null,
    heardLang: lang, // the caller chose their language at the menu; keep replying in it
    noisy: false,
  });
  await setStage(caller, "engine", { expect: px(r) }, { sessionId: r.sessionId });
  await prisma.phoneCall.updateMany({ where: { callSid: ev.callSid }, data: { sessionId: r.sessionId } });

  // a form just started: one question (is Aadhaar linked to your mobile?) decides DigiLocker vs questions
  const snap = r.snapshot;
  if (snap.scheme && sd(caller).docsOffered !== snap.sessionId && snap.phase === "ask" && snap.progress.done === 0) {
    await setStage(caller, "link_check", { docsOffered: snap.sessionId });
    const lead = r.say.filter((s) => s.kind !== "question").map((s) => s.text).join(" ");
    return ask(`${lead} ${pl("linkCheck", lang)}`.trim(), lang, "link_check", { numDigits: 1 });
  }

  return engineReply(caller, r, ev);
}

/** Speak an engine result — or, when the form reaches the address and Aadhaar gave one, confirm it instead. */
async function engineReply(caller: Caller, r: TurnResult, ev: CallEvent, lead = ""): Promise<Response> {
  const lang = langOf(caller);
  const snap = r.snapshot;
  const addr = sd(caller).addrSuggest;
  if (addr && snap.phase === "ask" && snap.currentFieldKey === "address") {
    await setStage(caller, "addr_check");
    const before = r.say.filter((s) => s.kind !== "question").map((s) => s.text).join(" ");
    return ask([lead, before, pl("addrCheck", lang, { addr })].filter(Boolean).join(" "), lang, "addr_check", { numDigits: 1 });
  }
  let say = withKeypadHint([lead, joinSay(r)].filter(Boolean).join(" "), px(r), lang);
  if (snap.trackingId && sd(caller).confirmSent !== snap.trackingId) {
    await sendConfirmation(caller, snap, ev.origin);
    await setStage(caller, "engine", { confirmSent: snap.trackingId });
    // "SMS sent" goes right after the result, before the closing question ("any other form?")
    const last = r.say[r.say.length - 1];
    const body = last?.kind === "question" ? r.say.slice(0, -1) : r.say;
    say = [lead, ...body.map((s) => s.text), await closingNote(caller, snap), pl("smsSent", lang), last?.kind === "question" ? last.text : ""].filter(Boolean).join(" ");
    if (px(r) !== "none") say = withKeypadHint(say, px(r), lang);
  }
  if (px(r) === "none" || snap.phase === "closed") return hangup(say, lang);
  return ask(say, lang, "engine");
}

/** Re-ask whatever the form is waiting for (after the docs detour), optionally after a lead line. */
async function continueCurrent(caller: Caller, lead = ""): Promise<Response> {
  const lang = langOf(caller);
  const snap = caller.sessionId ? await snapshot(caller.sessionId) : null;
  const expect = sd(caller).expect ?? "value";
  const q = snap?.question ?? pl("hello", lang);
  return ask(withKeypadHint(`${lead} ${q}`.trim(), expect, lang), lang, "engine");
}

/** the consent prompt names each document AND the only details taken from it */
async function docsFor(caller: Caller, lang: Lang) {
  const snap = caller.sessionId ? await snapshot(caller.sessionId) : null;
  return docsWithFields(SCHEME_DOCS[snap?.scheme?.code ?? ""] ?? [], lang);
}

/** OTP verified: fetch ONLY the documents this scheme needs, prefill the form, continue. */
async function afterConsent(caller: Caller): Promise<Response> {
  const lang = langOf(caller);
  const snap = await snapshot(caller.sessionId!);
  const code = snap.scheme?.code ?? "";
  const nameSaid = snap.fields.find((f) => f.key === "name")?.value ?? undefined;
  const { docs, values } = await fetchDocuments(caller.sessionId!, code, caller.phone, nameSaid, lang);
  // people move: the Aadhaar address is read back and confirmed when the form reaches it, not filled silently
  const addrSuggest = values.address;
  delete values.address;
  const r0 = await prefillFromDocuments(caller.sessionId!, values, "");
  // the name isn't taken from documents; ask it as a confirmation, not as if nothing was known
  const r = { ...r0, say: r0.say.map((sg) => (sg.kind === "question" && sg.fieldKey === "name" ? { ...sg, text: pl("confirmName", lang) } : sg)) };
  const intro = pl("docsFetched", lang, { docs: docList(docs, lang), n: r.filled.length });
  await setStage(caller, "engine", { expect: px(r), addrSuggest });
  return engineReply(caller, r, { phone: caller.phone, callSid: "", origin: "" }, intro);
}

/** Aadhaar not linked, or DigiLocker declined: fill by questions; papers are listed at the end. */
async function manualPath(caller: Caller): Promise<Response> {
  await setStage(caller, "engine", { manualFor: caller.sessionId ?? undefined });
  return continueCurrent(caller, pl("manualPath", langOf(caller)));
}

/** schemes whose submission needs an in-person step even when documents were fetched */
const NEEDS_EKYC: Record<string, boolean> = { PM_KISAN: true };

async function docsWereFetched(sessionId: string) {
  return (await prisma.fetchedDocument.count({ where: { sessionId } })) > 0;
}

/** what the caller still has to do to submit: nothing to carry (DigiLocker), eKYC only, or papers to the CSC */
async function closingNote(caller: Caller, snap: Snapshot): Promise<string> {
  const lang = langOf(caller);
  const code = snap.scheme?.code ?? "";
  if (await docsWereFetched(snap.sessionId)) return [pl("endFetched", lang), NEEDS_EKYC[code] ? pl("endEkyc", lang) : ""].filter(Boolean).join(" ");
  return pl("endManual", lang, { docs: docList(SCHEME_DOCS[code] ?? [], lang) });
}

// ---------------------------------------------------------------- confirmation SMS

function appRef(snap: Snapshot): string {
  const year = new Date().getFullYear();
  const n = (snap.trackingId ?? "").replace(/\D/g, "").padStart(6, "0").slice(-6);
  const prefix = { MUDRA: "JS/MUDRA", PM_KISAN: "PMK/REG", WIDOW_PENSION: "NSAP/IGNWPS" }[snap.scheme?.code ?? ""] ?? "APP";
  return `${prefix}/${year}/${n}`;
}

async function sendConfirmation(caller: Caller, snap: Snapshot, origin: string) {
  const lang = langOf(caller);
  const docs = (await docsWereFetched(snap.sessionId))
    ? { en: "nothing, documents attached from DigiLocker (demo)", hi: "कुछ नहीं, कागज़ डिजिलॉकर से जुड़े (डेमो)", ta: "எதுவும் இல்லை, DigiLocker ஆவணங்கள் இணைக்கப்பட்டன (டெமோ)", od: "କିଛି ନାହିଁ, DigiLocker ରୁ ଯୋଡ଼ା (ଡେମୋ)" }[lang]
    : docList(SCHEME_DOCS[snap.scheme?.code ?? ""] ?? [], lang);
  const body = SMS.confirmation(
    { scheme: snap.scheme?.name ?? "", tracking: snap.trackingId ?? "", appRef: appRef(snap), docs, link: `${origin}/api/session/${snap.shareToken}/pdf` },
    lang,
  );
  await sendSms(caller.phone, body, "confirmation");
}

export { appRef };
