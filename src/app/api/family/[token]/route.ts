import { prisma } from "@/lib/db";
import { snapshot } from "@/lib/engine/orchestrator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Family-assisted mode: the live Form Mirror (sensitive values masked), as a cheap pollable snapshot.
 *
 * Scaling: viewers poll every ~1.5 s, and the response is CDN-cacheable for 1 s (s-maxage=1 +
 * stale-while-revalidate), so N relatives watching one form cost ~1 origin query per second in total,
 * instead of one long-lived connection + one DB query per viewer per second (the old SSE design).
 * Follows the device to its newest session, so a second form in the same sitting keeps showing.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const first = await prisma.session.findUnique({ where: { shareToken: token }, select: { id: true, deviceId: true, createdAt: true } });
  if (!first) return new Response("not found", { status: 404 });
  const latest = await prisma.session.findFirst({
    where: { deviceId: first.deviceId, createdAt: { gte: first.createdAt } },
    orderBy: { createdAt: "desc" },
    select: { id: true, version: true },
  });
  const snap = await snapshot(latest?.id ?? first.id, { family: true });
  return Response.json(snap, {
    headers: {
      etag: `"${latest?.id ?? first.id}-${latest?.version ?? 0}"`,
      "cache-control": "public, max-age=0, s-maxage=1, stale-while-revalidate=2",
    },
  });
}
