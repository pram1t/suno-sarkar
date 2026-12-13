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
import { GATHER_LANG, pl, SAY_LANG, SMS } from "./lines";
import { issueOtp, verifyOtp } from "./otp";
import { sendSms, twiml, type Verb } from "./twilio";

type Stage = "new" | "lang" | "engine" | "docs_offer" | "otp_wait" | "otp_entry";
interface StageData {
  expect?: TurnResult["expect"];
  silences?: number;
  docsOffered?: boolean;
  confirmSent?: string;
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
  const lang = langOf(caller);

  // came back after hanging up to read the OTP: recognise them and pick up the form where it was
  if (caller.stage === "otp_wait" && caller.sessionId) {
    const snap = await snapshot(caller.sessionId);
    await setStage(caller, "otp_entry", { silences: 0 });
    return ask(
      pl(snap.progress.done ? "welcomeBackOtp" : "welcomeBackOtpNew", lang, { scheme: snap.scheme?.name ?? "", done: snap.progress.done, total: snap.progress.total }),
      lang,
      "otp",
      { numDigits: 6, timeout: 10 },
    );
  }

  if (!caller.lang) {
    await setStage(caller, "lang");
    return ask(pl("menu", "hi"), "hi", "lang", { numDigits: 1 });
  }
  return beginEngine(caller);
}

/** Start or resume the form for a caller whose language we know. */
async function beginEngine(caller: Caller): Promise<Response> {
  const lang = langOf(caller);
  const r = await startSession(`tel:${caller.phone}`, lang);
  await prisma.session.update({ where: { id: r.sessionId }, data: { channel: "phone" } });
  await setStage(caller, "engine", { expect: px(r), silences: 0 }, { sessionId: r.sessionId });
  // an unfinished form → the engine offers to resume it; otherwise a fresh hello
  const text = r.say.length ? withKeypadHint(joinSay(r), px(r), lang) : pl("hello", lang);
  return ask(text, lang, "engine");
}

export async function onTurn(step: string, ev: CallEvent & { silent?: boolean }): Promise<Response> {
  const caller = await prisma.caller.findUnique({ where: { phone: ev.phone } });
  if (!caller) return onIncoming(ev);
  const lang = langOf(caller);
  const heard = (ev.speech ?? "").trim();
  const digits = (ev.digits ?? "").replace(/[^\d]/g, "");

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
      const l: Lang = pick === "2" || /english|इंग्लिश/i.test(heard) ? "en" : pick === "3" || /tamil|தமிழ்/i.test(heard) ? "ta" : "hi";
      if (!pick && !heard) return ask(pl("menu", "hi"), "hi", "lang", { numDigits: 1 });
      await prisma.caller.update({ where: { id: caller.id }, data: { lang: l } });
      caller.lang = l;
      return beginEngine(caller);
    }

    case "docs_offer": {
      // "no, I want to give the OTP" means yes: mentioning the OTP wins over a leading "no"
      const yn = digits === "1" ? "yes" : digits === "2" ? "no" : MENTIONS_OTP.test(heard) ? "yes" : detectYesNo(heard);
      if (yn === "yes") {
        const code = await issueOtp(caller.phone);
        await sendSms(caller.phone, SMS.otp(code, lang), "otp");
        await setStage(caller, "otp_wait");
        return hangup(pl("otpSent", lang), lang);
      }
      if (yn === "no") {
        await setStage(caller, "engine");
        return continueCurrent(caller);
      }
      return ask(pl("docsOffer", lang, { docs: await docsFor(caller, lang) }), lang, "docs_offer", { numDigits: 1 });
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
      await setStage(caller, "docs_offer", { docsOffered: true });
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

  // a form just started: offer to fetch the papers it needs (once), before the first question
  const snap = r.snapshot;
  if (snap.scheme && !sd(caller).docsOffered && snap.phase === "ask" && snap.progress.done === 0) {
    await setStage(caller, "docs_offer", { docsOffered: true });
    const lead = r.say.filter((s) => s.kind !== "question").map((s) => s.text).join(" ");
    return ask(`${lead} ${pl("docsOffer", lang, { docs: docList(SCHEME_DOCS[snap.scheme.code] ?? [], lang) })}`.trim(), lang, "docs_offer", { numDigits: 1 });
  }

  let say = withKeypadHint(joinSay(r), px(r), lang);
  if (snap.trackingId && sd(caller).confirmSent !== snap.trackingId) {
    await sendConfirmation(caller, snap, ev.origin);
    await setStage(caller, "engine", { confirmSent: snap.trackingId });
    // "SMS sent" goes right after the result, before the closing question ("any other form?")
    const last = r.say[r.say.length - 1];
    const body = last?.kind === "question" ? r.say.slice(0, -1) : r.say;
    say = [...body.map((s) => s.text), pl("smsSent", lang), last?.kind === "question" ? last.text : ""].filter(Boolean).join(" ");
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

async function docsFor(caller: Caller, lang: Lang) {
  const snap = caller.sessionId ? await snapshot(caller.sessionId) : null;
  return docList(SCHEME_DOCS[snap?.scheme?.code ?? ""] ?? [], lang);
}

/** OTP verified: fetch ONLY the documents this scheme needs, prefill the form, continue. */
async function afterConsent(caller: Caller): Promise<Response> {
  const lang = langOf(caller);
  const snap = await snapshot(caller.sessionId!);
  const code = snap.scheme?.code ?? "";
  const nameSaid = snap.fields.find((f) => f.key === "name")?.value ?? undefined;
  const { docs, values } = await fetchDocuments(caller.sessionId!, code, caller.phone, nameSaid, lang);
  const r = await prefillFromDocuments(caller.sessionId!, values, "");
  const intro = pl("docsFetched", lang, { docs: docList(docs, lang), n: r.filled.length });
  await setStage(caller, "engine", { expect: px(r) });
  return ask(withKeypadHint(`${intro} ${joinSay(r)}`.trim(), px(r), lang), lang, "engine");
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
  const docs = docList(SCHEME_DOCS[snap.scheme?.code ?? ""] ?? [], lang);
  const body = SMS.confirmation(
    { scheme: snap.scheme?.name ?? "", tracking: snap.trackingId ?? "", appRef: appRef(snap), docs, link: `${origin}/api/session/${snap.shareToken}/pdf` },
    lang,
  );
  await sendSms(caller.phone, body, "confirmation");
}

export { appRef };
