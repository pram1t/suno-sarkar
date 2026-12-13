/**
 * Load test of the conversation engine + Postgres (no speech APIs involved: rule-parsable answers).
 * Each virtual user starts a session and fills the opening of a MUDRA form (8 turns).
 *
 *   RATE_LIMIT=off npx tsx scripts/loadtest.ts [users=50] [rounds=3]
 */
import { prisma } from "../src/lib/db";
import { handleTurn, startSession } from "../src/lib/engine/orchestrator";

const USERS = Number(process.argv[2] ?? 50);
const ROUNDS = Number(process.argv[3] ?? 3);
const SCRIPT = ["mudra loan form bharna hai", "yes", "Ramesh Kumar", "yes", "45", "yes", "9876543210", "yes"];

const lat: number[] = [];
let errors = 0;

async function user(n: number) {
  for (let r = 0; r < ROUNDS; r++) {
    const s = await startSession(`load-${n}-${r}-${Date.now()}`, "en", true);
    let sid = s.sessionId;
    for (const text of SCRIPT) {
      const t = performance.now();
      try {
        sid = (await handleTurn(sid, { text, confidence: 0.95, clientTurnId: crypto.randomUUID() })).sessionId;
        lat.push(performance.now() - t);
      } catch {
        errors++;
      }
    }
  }
}

async function main() {
  await startSession("warmup-" + Date.now(), "en", true); // load scheme cache + open the pool
  const t0 = performance.now();
  await Promise.all(Array.from({ length: USERS }, (_, i) => user(i)));
  const secs = (performance.now() - t0) / 1000;
  lat.sort((a, b) => a - b);
  const q = (p: number) => lat[Math.min(lat.length - 1, Math.floor(lat.length * p))].toFixed(0);
  console.log(`users=${USERS} rounds=${ROUNDS} turns=${lat.length} errors=${errors} wall=${secs.toFixed(1)}s`);
  console.log(`throughput: ${(lat.length / secs).toFixed(0)} turns/s (one Node process)`);
  console.log(`latency ms: p50=${q(0.5)} p95=${q(0.95)} p99=${q(0.99)} max=${q(1)}`);
  await prisma.$disconnect();
}
main();
