import { prisma } from "@/lib/db";
import { snapshot } from "@/lib/engine/orchestrator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Family-assisted mode: Server-Sent Events stream of the live Form Mirror (sensitive values masked).
 * Follows the device to its newest session, so a second form in the same sitting keeps streaming.
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const first = await prisma.session.findUnique({ where: { shareToken: token } });
  if (!first) return new Response("not found", { status: 404 });

  const enc = new TextEncoder();
  let last = "";
  let timer: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream({
    start(controller) {
      const tick = async () => {
        try {
          const latest = await prisma.session.findFirst({
            where: { deviceId: first.deviceId, createdAt: { gte: first.createdAt } },
            orderBy: { createdAt: "desc" },
          });
          const snap = await snapshot(latest?.id ?? first.id, { family: true });
          const body = JSON.stringify(snap);
          if (body !== last) {
            last = body;
            controller.enqueue(enc.encode(`data: ${body}\n\n`));
          } else controller.enqueue(enc.encode(`: ping\n\n`));
        } catch {
          /* transient DB error: try again next tick */
        }
      };
      tick();
      timer = setInterval(tick, 1000);
      req.signal.addEventListener("abort", () => {
        clearInterval(timer);
        try { controller.close(); } catch {}
      });
    },
    cancel() {
      clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" },
  });
}
