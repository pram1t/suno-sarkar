import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { handleTurn } from "@/lib/engine/orchestrator";
import { LANGS, type Lang } from "@/lib/engine/i18n";

export const runtime = "nodejs";

const asLang = (v: unknown): Lang | null => (LANGS.includes(v as Lang) ? (v as Lang) : null);

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const started = Date.now();
  try {
    const result = await handleTurn(id, {
      text: String(body.text ?? "").slice(0, 500),
      confidence: typeof body.confidence === "number" ? body.confidence : null,
      lang: asLang(body.lang), // on-screen picker: only a hint for the very first utterance
      heardLang: asLang(body.heardLang), // what the recogniser detected for this utterance
      noisy: !!body.noisy,
      editKey: typeof body.editKey === "string" ? body.editKey.slice(0, 64) : undefined,
      setLang: asLang(body.setLang) ?? undefined,
    });
    return NextResponse.json(result, { headers: { "server-timing": `engine;dur=${Date.now() - started}` } });
  } catch (e) {
    // session row missing (e.g. a fresh serverless instance with its own temp DB): tell the client to
    // start a new session and replay the utterance, instead of a 500 that leaves the UI stuck
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
      return NextResponse.json({ error: "session_gone" }, { status: 410 });
    }
    console.error("turn failed", e);
    return NextResponse.json({ error: "turn_failed" }, { status: 500 });
  }
}
