import { PrismaClient } from "@prisma/client";
import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * SQLite everywhere. On Vercel the deployed filesystem is read-only, so the seeded database built
 * during `vercel-build` (prisma/suno.db) is copied to /tmp on the first request of each instance.
 * /tmp is per-instance and temporary: fine for a demo, not for real applications (use Postgres there).
 */
function databaseUrl(): string | undefined {
  // no .env at all is fine: default to the bundled SQLite file
  if (!process.env.VERCEL) return process.env.DATABASE_URL ? undefined : "file:./suno.db";
  const target = "/tmp/suno.db";
  if (!existsSync(target)) {
    const bundled = [join(process.cwd(), "prisma", "suno.db"), join(__dirname, "..", "..", "prisma", "suno.db")].find(existsSync);
    if (!bundled) throw new Error("bundled prisma/suno.db not found — did vercel-build run?");
    copyFileSync(bundled, target);
  }
  return `file:${target}`;
}

const g = globalThis as unknown as { prisma?: PrismaClient };
const url = databaseUrl();
export const prisma = g.prisma ?? new PrismaClient(url ? { datasources: { db: { url } } } : undefined);
g.prisma = prisma;
