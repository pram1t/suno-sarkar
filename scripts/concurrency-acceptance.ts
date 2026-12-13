/**
 * Concurrency + idempotency: the failure modes of real networks and telephony retries.
 *   npx tsx scripts/concurrency-acceptance.ts
 */
import { prisma } from "../src/lib/db";
import { handleTurn, startSession, TurnConflict } from "../src/lib/engine/orchestrator";

let passed = 0, failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  ok ? passed++ : failed++;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${ok ? "" : `  ← ${detail}`}`);
};
const id = () => crypto.randomUUID();

async function toNameConfirm() {
  const s = await startSession("conc-" + id(), "en", true);
  let sid = s.sessionId;
  for (const text of ["mudra loan form bharna hai", "yes", "Ramesh Kumar"]) sid = (await handleTurn(sid, { text, confidence: 0.95, clientTurnId: id() })).sessionId;
  return sid;
}
const turns = (sessionId: string) => prisma.turn.count({ where: { sessionId } });
const state = async (sessionId: string) => (await prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).state as { phase: string; fieldKey?: string };

async function main() {
  console.log("Idempotency");
  {
    const sid = await toNameConfirm();
    const before = await turns(sid);
    const tid = id();
    // the same "yes" twice at once (double tap / webhook retry)
    const res = await Promise.allSettled([0, 1].map(() => handleTurn(sid, { text: "yes", confidence: 0.95, clientTurnId: tid })));
    const ok = res.filter((r) => r.status === "fulfilled");
    const conflicts = res.filter((r) => r.status === "rejected" && r.reason instanceof TurnConflict);
    check("concurrent duplicate: applied exactly once", (await turns(sid)) === before + 1, `turns +${(await turns(sid)) - before}`);
    check("concurrent duplicate: loser is a clean conflict or a replay", ok.length + conflicts.length === 2, JSON.stringify(res.map((r) => r.status)));
    // a late retry of that same turn must replay, not answer the next question ("how old are you?")
    const replay = await handleTurn(sid, { text: "yes", confidence: 0.95, clientTurnId: tid });
    const st = await state(sid);
    check("late retry replays the stored reply", (await turns(sid)) === before + 1 && st.fieldKey === "age" && /old/i.test(replay.say.at(-1)?.text ?? ""), `${st.phase}/${st.fieldKey}`);
  }

  console.log("Optimistic locking");
  {
    const sid = await toNameConfirm();
    // two DIFFERENT answers race: exactly one commits, the other is told the state moved
    const res = await Promise.allSettled([
      handleTurn(sid, { text: "yes", confidence: 0.95, clientTurnId: id() }),
      handleTurn(sid, { text: "no", confidence: 0.95, clientTurnId: id() }),
    ]);
    const wins = res.filter((r) => r.status === "fulfilled").length;
    const losses = res.filter((r) => r.status === "rejected" && r.reason instanceof TurnConflict).length;
    check("racing answers: one wins, one gets TurnConflict (no lost update)", wins === 1 && losses === 1, `wins=${wins} conflicts=${losses}`);
    const v = (await prisma.session.findUniqueOrThrow({ where: { id: sid } })).version;
    check("version bumped once per committed turn", v === 4, `version=${v}`);
  }

  console.log(`\n${failed ? "FAILED" : "ALL PASSED"} (${passed} passed, ${failed} failed)`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}
main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
