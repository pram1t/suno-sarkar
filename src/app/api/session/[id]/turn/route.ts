import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { handleTurn, TurnConflict, type TurnInput } from "@/lib/engine/orchestrator";
import { LANGS, type Lang } from "@/lib/engine/i18n";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { withAudio } from "@/lib/security/tts-sign";

export const runtime = "nodejs";

const asLang = (v: unknown): Lang | null => (LANGS.includes(v as Lang) ? (v as Lang) : null);

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // a person speaks ~1 turn every few seconds; 60/min per IP leaves room for a whole family on one wifi
  if (!(await rateLimit(`turn:${clientIp(req)}`, 60, 60))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const input: TurnInput = {
    text: String(body.text ?? "").slice(0, 500),
    confidence: typeof body.confidence === "number" ? body.confidence : null,
    lang: asLang(body.lang), // on-screen picker: only a hint for the very first utterance
    heardLang: asLang(body.heardLang), // what the recogniser detected for this utterance
    noisy: !!body.noisy,
    editKey: typeof body.editKey === "string" ? body.editKey.slice(0, 64) : undefined,
    setLang: asLang(body.setLang) ?? undefined,
    clientTurnId: typeof body.clientTurnId === "string" ? body.clientTurnId.slice(0, 64) : undefined,
  };
  const started = Date.now();
  // optimistic concurrency: if another request committed first, re-run on the fresh state (a retry of
  // the SAME turn then hits the idempotency check and replays the stored reply instead of re-applying)
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await handleTurn(id, input);
      return NextResponse.json(withAudio(result), { headers: { "server-timing": `engine;dur=${Date.now() - started}` } });
    } catch (e) {
      if (e instanceof TurnConflict && attempt < 2) continue;
      if (e instanceof TurnConflict) return NextResponse.json({ error: "conflict" }, { status: 409 });
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
        return NextResponse.json({ error: "session_gone" }, { status: 410 });
      }
      console.error(JSON.stringify({ evt: "turn_failed", session: id, err: String(e) }));
      return NextResponse.json({ error: "turn_failed" }, { status: 500 });
    }
  }
}
