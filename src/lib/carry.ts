/**
 * Session "carry": a signed copy of a session (row + turns) that travels with the client.
 *
 * On serverless hosting every instance has its own temporary SQLite file, so a turn can land on an
 * instance that has never seen the session (or holds an older copy of it). The server returns a carry
 * with every reply; the client sends it back with the next turn; whichever instance receives it
 * restores the session first. With a single long-running server (Docker) it is a cheap no-op.
 *
 * Signed with HMAC so a client cannot hand the server a forged "already filled" form.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

const SECRET = process.env.SESSION_SECRET || process.env.SARVAM_API_KEY || "suno-sarkar-local-dev";
const MAX_CARRY = 200_000;

interface CarryData {
  v: 1;
  session: {
    id: string; deviceId: string; schemeId: string | null; lang: string; status: string; state: unknown;
    trackingId: string | null; shareToken: string; createdAt: string; updatedAt: string;
  };
  turns: {
    id: string; agentSaid: string; userSaid: string | null; sttConfidence: number | null; fieldId: string | null;
    fieldKey: string | null; value: string | null; confirmed: boolean; corrected: boolean; createdAt: string;
  }[];
}

const sign = (payload: string) => createHmac("sha256", SECRET).update(payload).digest("base64url");

export async function exportCarry(sessionId: string): Promise<string | null> {
  const s = await prisma.session.findUnique({ where: { id: sessionId }, include: { turns: { orderBy: { createdAt: "asc" } } } });
  if (!s) return null;
  const data: CarryData = {
    v: 1,
    session: {
      id: s.id, deviceId: s.deviceId, schemeId: s.schemeId, lang: s.lang, status: s.status, state: s.state,
      trackingId: s.trackingId, shareToken: s.shareToken, createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(),
    },
    turns: s.turns.map((t) => ({
      id: t.id, agentSaid: t.agentSaid, userSaid: t.userSaid, sttConfidence: t.sttConfidence, fieldId: t.fieldId, fieldKey: t.fieldKey,
      value: t.value, confirmed: t.confirmed, corrected: t.corrected, createdAt: t.createdAt.toISOString(),
    })),
  };
  const payload = gzipSync(JSON.stringify(data)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function verify(carry: unknown): CarryData | null {
  if (typeof carry !== "string" || carry.length > MAX_CARRY) return null;
  const dot = carry.lastIndexOf(".");
  if (dot < 1) return null;
  const payload = carry.slice(0, dot);
  const a = Buffer.from(carry.slice(dot + 1));
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(gunzipSync(Buffer.from(payload, "base64url")).toString("utf8")) as CarryData;
    return d?.v === 1 && d.session?.id ? d : null;
  } catch {
    return null;
  }
}

/**
 * Make this instance's copy of the session match the carry, if the carry is newer (or the session is
 * missing here). Returns the session id it restored / confirmed, or null if the carry was unusable.
 */
export async function restoreCarry(carry: unknown, expectId?: string): Promise<string | null> {
  const d = verify(carry);
  if (!d || (expectId && d.session.id !== expectId && d.session.shareToken !== expectId)) return null;
  const s = d.session;
  const local = await prisma.session.findUnique({ where: { id: s.id }, select: { updatedAt: true, _count: { select: { turns: true } } } });
  const carryTime = new Date(s.updatedAt).getTime();
  if (local && (local.updatedAt.getTime() >= carryTime && local._count.turns >= d.turns.length)) return s.id; // already current

  await prisma.$transaction(async (tx) => {
    if (local) await tx.session.delete({ where: { id: s.id } }); // stale copy (turns cascade)
    // a unique trackingId / shareToken held by some other stale row on this instance must not block us
    await tx.session.deleteMany({ where: { id: { not: s.id }, OR: [{ shareToken: s.shareToken }, ...(s.trackingId ? [{ trackingId: s.trackingId }] : [])] } });
    await tx.session.create({
      data: {
        id: s.id, deviceId: s.deviceId, schemeId: s.schemeId, lang: s.lang, status: s.status,
        state: s.state as Prisma.InputJsonValue, trackingId: s.trackingId, shareToken: s.shareToken,
        createdAt: new Date(s.createdAt), updatedAt: new Date(s.updatedAt),
      },
    });
    if (d.turns.length) {
      await tx.turn.createMany({
        data: d.turns.map((t) => ({ ...t, sessionId: s.id, createdAt: new Date(t.createdAt) })),
      });
    }
  });
  return s.id;
}
