/**
 * Fixed-window rate limiting, shared by every server instance (state in Postgres, one atomic upsert
 * per request). Good to a few thousand req/s; past that, swap the store for Redis (same interface).
 * Fails OPEN: if the limiter's store is down we serve the citizen rather than block them.
 */
import { prisma } from "../db";

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "local";
}

/** true = allowed. `limit` requests per `windowSec` for this key. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  if (process.env.RATE_LIMIT === "off") return true;
  const windowStart = Math.floor(Date.now() / 1000 / windowSec) * windowSec;
  const id = `${key}:${windowStart}`;
  try {
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "RateLimit" ("key", "count", "expiresAt")
      VALUES (${id}, 1, ${new Date((windowStart + windowSec * 2) * 1000)})
      ON CONFLICT ("key") DO UPDATE SET "count" = "RateLimit"."count" + 1
      RETURNING "count"`;
    // opportunistic cleanup of expired windows (~1% of calls), so the table stays tiny without a cron
    if (Math.random() < 0.01) void prisma.rateLimit.deleteMany({ where: { expiresAt: { lt: new Date() } } }).catch(() => {});
    return Number(rows[0]?.count ?? 0) <= limit;
  } catch {
    return true;
  }
}
