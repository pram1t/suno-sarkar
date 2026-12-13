import { onIncoming } from "@/lib/phone/controller";
import { readCall } from "@/lib/phone/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Twilio "A call comes in" webhook. */
export async function POST(req: Request) {
  const ev = await readCall(req);
  if (!ev || !ev.phone) return new Response("forbidden", { status: 403 });
  return onIncoming(ev);
}
