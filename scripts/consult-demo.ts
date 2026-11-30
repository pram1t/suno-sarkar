/** Try free-form consult turns against the live engine: npx tsx scripts/consult-demo.ts */
import { readFileSync } from "node:fs";
for (const line of readFileSync(".env", "utf8").split("\n")) {
  const m = line.match(/^(\w+)="?([^"]*)"?$/);
  if (m) process.env[m[1]] = m[2];
}
async function main() {
  const { startSession, handleTurn } = await import("../src/lib/engine/orchestrator");
  const { prisma } = await import("../src/lib/db");
  const run = async (lang: "en" | "hi", lines: string[]) => {
    let { sessionId } = await startSession("consult-" + Date.now(), lang);
    for (const text of lines) {
      const t0 = Date.now();
      const r = await handleTurn(sessionId, { text });
      sessionId = r.sessionId;
      console.log(`\nUSER: ${text}\nAGENT (${Date.now() - t0}ms, ${r.snapshot.phase}${r.snapshot.suggestion ? " → " + r.snapshot.suggestion.code : ""}): ${r.say.map((s) => s.text).join(" | ")}`);
    }
  };
  await run("hi", ["hello bhai, mere pass paisa nahi hai, bank mai bs 20 hazar hai, lakin humare kheti ke liye ek paisa chahiye tha, kya kare?", "haan", "Ramesh Yadav", "haan", "ye zameen wala sawal kyun puch rahe ho?"]);
  await run("en", ["my husband passed away last year and I have no income, what can I do?"]);
  await run("hi", ["ayushman card kaise banega?"]);
  await prisma.$disconnect();
}
main();
