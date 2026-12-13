import { onTurn } from "@/lib/phone/controller";
import { readCall } from "@/lib/phone/route-helpers";
import { twiml } from "@/lib/phone/twilio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Twilio <Gather> action: one caller utterance / keypad entry per request. */
export async function POST(req: Request) {
  const ev = await readCall(req);
  if (!ev || !ev.phone) return new Response("forbidden", { status: 403 });
  const step = new URL(req.url).searchParams.get("step") ?? "engine";
  try {
    return await onTurn(step, ev);
  } catch (e) {
    console.error("voice turn failed", e);
    // never leave a caller in dead air: apologise and keep the line open on the same step
    return twiml([
      { say: "Maaf kijiye, ek pal. Kripya phir se boliye.", lang: "hi-IN" },
      { gather: { action: `/api/voice/turn?step=${step}`, lang: "hi-IN" }, inner: [] },
    ]);
  }
}
