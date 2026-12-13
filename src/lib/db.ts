import { PrismaClient } from "@prisma/client";

/**
 * Postgres everywhere: local docker in dev, docker-compose's own db service, Supabase in production.
 * One client per process (serverless instances reuse it across requests). Pooling is done by
 * Supabase's pooler (DATABASE_URL on port 6543 with ?pgbouncer=true&connection_limit=1).
 */
const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient();
g.prisma = prisma;
