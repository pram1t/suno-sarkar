/**
 * Twilio plumbing without the SDK: webhook signature check, TwiML building, and SMS through a
 * transactional outbox (every message is written to SmsOutbox first, then handed to Twilio).
 * With no Twilio credentials the app still runs: SMS are recorded as "skipped" and visible on the
 * demo inbox (/demo/inbox), and signature checks are off.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "../db";

const SID = () => process.env.TWILIO_ACCOUNT_SID ?? "";
const TOKEN = () => process.env.TWILIO_AUTH_TOKEN ?? "";
const FROM = () => process.env.TWILIO_NUMBER ?? "";
const KEY_SID = () => process.env.TWILIO_API_KEY_SID ?? "";
const KEY_SECRET = () => process.env.TWILIO_API_KEY_SECRET ?? "";
/** REST auth: an API key (SK… + secret) or the account's Auth Token */
const restAuth = () => "Basic " + Buffer.from(KEY_SID() && KEY_SECRET() ? `${KEY_SID()}:${KEY_SECRET()}` : `${SID()}:${TOKEN()}`).toString("base64");
export const twilioEnabled = () => !!(SID() && (TOKEN() || (KEY_SID() && KEY_SECRET())));

/** Public URL Twilio called (needed for the signature). Behind Vercel/tunnels use forwarded headers. */
export function publicUrl(req: Request): string {
  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host;
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  return `${process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") || `${proto}://${host}`}${u.pathname}${u.search}`;
}

/** https://www.twilio.com/docs/usage/security#validating-requests — needs the Auth Token (API keys can't sign) */
export function validSignature(req: Request, params: Record<string, string>): boolean {
  if (!TOKEN() || process.env.TWILIO_SKIP_SIGNATURE === "1") return true;
  const sig = req.headers.get("x-twilio-signature") ?? "";
  const data = publicUrl(req) + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const expected = createHmac("sha1", TOKEN()).update(data).digest("base64");
  const a = Buffer.from(sig), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function formParams(req: Request): Promise<Record<string, string>> {
  const fd = await req.formData();
  const out: Record<string, string> = {};
  fd.forEach((v, k) => (out[k] = String(v)));
  return out;
}

// ---------------------------------------------------------------- TwiML

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type Verb =
  | { play: string }
  | { say: string; lang: string }
  | { pause: number }
  | { gather: { action: string; lang: string; hints?: string; numDigits?: number; timeout?: number; speech?: boolean }; inner: Verb[] }
  | { redirect: string }
  | { hangup: true };

function verb(v: Verb): string {
  if ("play" in v) return `<Play>${esc(v.play)}</Play>`;
  if ("say" in v) return `<Say language="${v.lang}">${esc(v.say)}</Say>`;
  if ("pause" in v) return `<Pause length="${v.pause}"/>`;
  if ("redirect" in v) return `<Redirect method="POST">${esc(v.redirect)}</Redirect>`;
  if ("hangup" in v) return `<Hangup/>`;
  const g = v.gather;
  const attrs = [
    `input="${g.speech === false ? "dtmf" : "dtmf speech"}"`,
    `action="${esc(g.action)}"`,
    `method="POST"`,
    `language="${g.lang}"`,
    `speechTimeout="auto"`,
    `timeout="${g.timeout ?? 6}"`,
    `finishOnKey="#"`,
    `actionOnEmptyResult="true"`,
    g.numDigits ? `numDigits="${g.numDigits}"` : "",
    g.hints ? `hints="${esc(g.hints)}"` : "",
  ].filter(Boolean);
  return `<Gather ${attrs.join(" ")}>${v.inner.map(verb).join("")}</Gather>`;
}

export function twiml(verbs: Verb[]): Response {
  const body = `<?xml version="1.0" encoding="UTF-8"?><Response>${verbs.map(verb).join("")}</Response>`;
  return new Response(body, { headers: { "content-type": "text/xml; charset=utf-8" } });
}

// ---------------------------------------------------------------- SMS (outbox)

export async function sendSms(to: string, body: string, kind: "otp" | "confirmation" | "info") {
  const row = await prisma.smsOutbox.create({ data: { to, body, kind } });
  if (!twilioEnabled() || !FROM()) {
    await prisma.smsOutbox.update({ where: { id: row.id }, data: { status: "skipped", error: "twilio not configured (demo inbox only)" } });
    return row.id;
  }
  try {
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID()}/Messages.json`, {
      method: "POST",
      headers: { authorization: restAuth(), "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: to, From: FROM(), Body: body }),
      signal: AbortSignal.timeout(6000),
    });
    const j = (await r.json().catch(() => ({}))) as { sid?: string; message?: string };
    await prisma.smsOutbox.update({
      where: { id: row.id },
      data: r.ok ? { status: "sent", providerSid: j.sid, sentAt: new Date() } : { status: "failed", error: j.message ?? `HTTP ${r.status}` },
    });
  } catch (e) {
    await prisma.smsOutbox.update({ where: { id: row.id }, data: { status: "failed", error: String(e).slice(0, 300) } });
  }
  return row.id;
}
