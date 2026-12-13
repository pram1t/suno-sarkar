/**
 * One-time codes for document-fetch consent. 6 digits, 15-minute expiry, 3 attempts, single use.
 * Only a keyed hash is stored, never the code.
 */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "../db";

const SECRET = () => process.env.SESSION_SECRET || process.env.TWILIO_AUTH_TOKEN || process.env.SARVAM_API_KEY || "suno-sarkar-local-dev";
const TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const hash = (phone: string, code: string) => createHmac("sha256", SECRET()).update(`${phone}|${code}`).digest("hex");

export async function issueOtp(phone: string, purpose = "doc_consent"): Promise<string> {
  // a new code replaces any open one for this number
  await prisma.otp.updateMany({ where: { phone, purpose, consumedAt: null }, data: { consumedAt: new Date() } });
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.otp.create({ data: { phone, purpose, codeHash: hash(phone, code), expiresAt: new Date(Date.now() + TTL_MS) } });
  return code;
}

export type OtpCheck = "ok" | "wrong" | "expired" | "locked" | "none";

export async function verifyOtp(phone: string, code: string, purpose = "doc_consent"): Promise<OtpCheck> {
  const otp = await prisma.otp.findFirst({ where: { phone, purpose, consumedAt: null }, orderBy: { createdAt: "desc" } });
  if (!otp) return "none";
  if (otp.expiresAt < new Date()) return "expired";
  if (otp.attempts >= MAX_ATTEMPTS) return "locked";
  const a = Buffer.from(otp.codeHash), b = Buffer.from(hash(phone, code.replace(/\D/g, "")));
  if (a.length === b.length && timingSafeEqual(a, b)) {
    await prisma.otp.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
    return "ok";
  }
  const attempts = otp.attempts + 1;
  await prisma.otp.update({ where: { id: otp.id }, data: { attempts } });
  return attempts >= MAX_ATTEMPTS ? "locked" : "wrong";
}
