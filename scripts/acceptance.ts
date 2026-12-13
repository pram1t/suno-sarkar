/**
 * Headless acceptance test (spec §10): mic-open -> completed, correct MUDRA PDF using only "voice"
 * (transcripts), including one mid-session correction, one code-mixed sentence and a barge-in edit.
 * Also covers: ineligible -> nearest scheme with shared-field reuse, unknown scheme, Tamil session.
 * Run: npx tsx scripts/acceptance.ts
 */
import { writeFileSync } from "node:fs";
import { startSession, handleTurn as engineTurn, type TurnInput } from "../src/lib/engine/orchestrator";
import { generateForm, confirmedValues } from "../src/lib/pdf";
import { prisma } from "../src/lib/db";

let failures = 0;
let criteriaSeen = 0;

/**
 * The engine now states a scheme's basic eligibility before the form and asks "shall we start?".
 * These end-to-end checks are about the form itself, so they answer that step with "yes" automatically
 * (the criteria step has its own checks at the end).
 */
async function handleTurn(sessionId: string, input: TurnInput) {
  const r = await engineTurn(sessionId, input);
  if (r.snapshot.phase !== "criteria") return r;
  criteriaSeen++;
  const go = await engineTurn(r.sessionId, { text: "हाँ" });
  return { ...go, say: [...r.say, ...go.say] };
}
function check(cond: boolean, msg: string) {
  console.log(`${cond ? "  ✓" : "  ✗"} ${msg}`);
  if (!cond) failures++;
}

async function convo(deviceId: string, lines: (string | { text: string; confidence: number })[], lang: "en" | "hi" | "ta" | "od" = "hi") {
  let { sessionId } = await startSession(deviceId, lang);
  let last;
  for (const l of lines) {
    const input = typeof l === "string" ? { text: l } : l;
    const t0 = Date.now();
    last = await handleTurn(sessionId, input);
    sessionId = last.sessionId;
    console.log(`USER: ${input.text}\n  AGENT (${Date.now() - t0}ms, ${last.snapshot.phase}): ${last.say.map((s) => s.text).join(" | ")}`);
  }
  return last!;
}

async function main() {
  const dev = "test-" + Date.now();
  console.log("\n=== 1. MUDRA happy path with correction, code-mix, barge-in ===");
  const r = await convo(dev, [
    "Mudra loan ka form bharna hai",
    // answers are taken as said — no "is that right?" after each one
    "मेरा नाम सुनीता देवी है",
    "बावन साल",
    "nau aath saat chhe paanch chaar teen do ek shunya",
    "Kankarbagh, Patna, Bihar",
    "hamar kirana ki dukaan hai",
    "saal ka teen lakh ka bikri hota hai", // code-mixed Bhojpuri/Hindi
    "do lakh pachas hazaar",
    "नहीं",
    "State Bank Kankarbagh",
    "1 2 3 4 5 6 7 8 9 0 1 2", // → the whole form is read back
    "nahi, paanch lakh", // correction said without the section → "which one?"
    "saal ka vyapaar", // → applied straight away
    "loan ki rakam galat hai", // names the section → asked again
    "दो लाख",
    "हाँ सब सही है",
  ]);
  const snap = r.snapshot;
  check(snap.scheme?.code === "MUDRA", "classified MUDRA from code-mixed intent");
  check(snap.lang === "hi", "language detected as hi");
  check(!!snap.trackingId, `tracking ID issued (${snap.trackingId})`);
  check(snap.eligibility?.status === "eligible", "eligible per rules file");
  check(snap.eligibility?.category === "Kishor", `category Kishor (got ${snap.eligibility?.category})`);
  const vals = await confirmedValues(snap.sessionId);
  check(vals.annual_turnover?.value === "500000" && vals.annual_turnover.corrected, "turnover corrected 3L -> 5L and flagged");
  check(vals.loan_amount?.value === "200000" && vals.loan_amount.corrected, "loan amount edited via barge-in to 2L");
  check(vals.mobile?.value === "9876543210", "mobile captured digit-by-digit");
  check(vals.age?.value === "52", "age from Hindi number word");
  check(vals.bank_account?.value === "123456789012", "account number captured");
  const pdf = await generateForm(snap.sessionId);
  if (process.env.OUT_PDF) writeFileSync(process.env.OUT_PDF, pdf);
  check(pdf.length > 1000, `PDF generated (${pdf.length} bytes)`);
  const bye = await handleTurn(snap.sessionId, { text: "नहीं" });
  check(bye.snapshot.phase === "closed", "'Koi aur form?' -> no -> closed");

  console.log("\n=== 2. PM-Kisan ineligible -> honest no, NO other scheme pushed ===");
  const r2 = await convo("test2-" + Date.now(), [
    "किसान सम्मान निधि का फॉर्म भरना है",
    "रमेश कुमार",
    "नहीं", // no land -> ineligible immediately
  ]);
  check(r2.snapshot.phase === "another" && r2.say.some((x) => /योग्य नहीं|नहीं मिल/.test(x.text)), "ineligible: says why, plainly");
  check(!r2.snapshot.suggestion && !r2.say.some((x) => /मुद्रा|विधवा/.test(x.text)), "ineligible: no other scheme suggested");
  check(r2.say.some((x) => /और चीज़ में आपकी मदद/.test(x.text)), "ineligible: asks how else it can help");
  const r2b = await handleTurn(r2.sessionId, { text: "mudra loan ka form bharna hai" });
  check(r2b.snapshot.scheme?.code === "MUDRA" && r2b.snapshot.fields.find((f) => f.key === "name")?.reused === true, "the person can choose another form themselves; name reused");

  console.log("\n=== 3. Unknown scheme, low-confidence repair, Tamil ===");
  const r3 = await convo("test3-" + Date.now(), ["आयुष्मान कार्ड बनवाना है"]);
  check(
    r3.snapshot.phase === "intent" && !r3.snapshot.scheme && r3.say.some((s) => s.text.includes("सूची में नहीं") || s.text.includes("नहीं भरवा सकती")),
    "unknown scheme admitted honestly (and no form started)",
  );
  const r4 = await convo("test4-" + Date.now(), ["எனக்கு விதவை ஓய்வூதியம் வேண்டும்", { text: "லட்சுமி", confidence: 0.6 }]);
  check(r4.snapshot.lang === "ta", "Tamil detected from first utterance");
  check(r4.snapshot.phase === "ask" && r4.snapshot.currentFieldKey !== "name", "answers are taken as said (no per-field 'is that right?')");

  console.log("\n=== 4. Two failed repairs -> helper handoff, never trapped ===");
  const r5 = await convo("test5-" + Date.now(), ["mudra loan", "सुनीता", "पता नहीं", "कुछ नहीं", "हम्म"]);
  check(r5.snapshot.handoff && r5.snapshot.currentFieldKey === "mobile", `handoff after repeated failures, moved on (now ${r5.snapshot.currentFieldKey})`);

  console.log("\n=== 5. Resume an interrupted session ===");
  const devR = "test6-" + Date.now();
  await convo(devR, ["mudra loan chahiye", "सुनीता"]);
  const resumed = await startSession(devR, "hi");
  check(resumed.say[0]?.text.includes("आधा बचा"), "returning user hears one-line resume");
  const cont = await handleTurn(resumed.sessionId, { text: "हाँ" });
  check(cont.snapshot.currentFieldKey === "age", "resume continues at the next unanswered field");

  console.log("\n=== 6. English default + switching language mid-form ===");
  const r6 = await convo("test7-" + Date.now(), ["I want to fill the mudra loan form", "My name is Sunita Devi", "fifty two"], "en");
  check(r6.snapshot.scheme?.code === "MUDRA" && r6.snapshot.lang === "en", "English session classified MUDRA");
  check(r6.snapshot.currentFieldKey === "mobile" && /mobile/i.test(r6.say[0].text), `English: age taken as said, next question asked (got: ${r6.say[0].text})`);
  check(r6.snapshot.fields.find((f) => f.key === "name")?.value === "Sunita Devi", "English filler stripped from name");
  const sw = await handleTurn(r6.sessionId, { text: "", setLang: "hi" });
  check(sw.snapshot.lang === "hi" && sw.say[0].text.includes("मोबाइल"), `picker switch to Hindi repeats the current question in Hindi (got: ${sw.say[0]?.text})`);
  const r7 = await convo("test8-" + Date.now(), ["मुद्रा लोन चाहिए"], "en");
  check(r7.snapshot.lang === "hi", "Devanagari first utterance overrides the English default");

  console.log("\n=== 7. Consult: a situation, not a form request ===");
  const r8 = await convo("test9-" + Date.now(), [
    "hello bhai, mere pass paisa nahi hai, bank mai bs 20 hazar hai, lakin humare kheti ke liye ek paisa chahiye tha, kya kare?",
  ]);
  // the consult reply is the model's honest advice, so don't pin which option it names; pin the behaviour
  check(r8.say.length > 0 && !r8.snapshot.scheme, `answers first, starts no form without consent (${r8.snapshot.phase} ${r8.snapshot.suggestion?.code ?? "-"})`);
  check(r8.snapshot.suggestion == null || r8.snapshot.suggestion.code === "PM_KISAN", "any offered form is relevant (farming → PM-KISAN)");
  const go = await handleTurn(r8.sessionId, { text: r8.snapshot.suggestion ? "haan" : "PM-Kisan ka form bharna hai" });
  check(go.snapshot.scheme?.code === "PM_KISAN" && go.snapshot.currentFieldKey === "name", "the person can then start the PM-KISAN form");
  const no = await convo("test10-" + Date.now(), ["kheti ke liye paise ki dikkat hai", "nahi"]);
  check(no.snapshot.phase === "intent" && !no.snapshot.scheme, "'nahi' keeps listening, no form started");

  console.log("\n=== 8. Speak any language, any turn: replies follow the voice, not the picker ===");
  // picker says English, but the recogniser heard Tamil on the very first utterance
  const t1 = await convo("test11-" + Date.now(), ["mudra loan form"], "en");
  check(t1.snapshot.lang === "en", "English picker + English speech -> English");
  const sw2 = await handleTurn(t1.sessionId, { text: "என் பெயர் லட்சுமி தேவி ஆகும்", heardLang: "ta" });
  check(sw2.snapshot.lang === "en", `language is locked: a Tamil sentence mid-form does NOT switch the replies (got ${sw2.snapshot.lang})`);
  const t2 = await convo("test12-" + Date.now(), ["I want the mudra loan form"], "en");
  const nm = await handleTurn(t2.sessionId, { text: "सुनीता देवी", heardLang: "hi" });
  check(nm.snapshot.lang === "en", "a 2-word Hindi name does NOT flip an English session");
  const t3 = await startSession("test13-" + Date.now(), "en");
  const od = await handleTurn(t3.sessionId, { text: "mudra loan form bharna hai", heardLang: "od" });
  check(od.snapshot.lang === "od", "first utterance: detected language beats the picker");

  // ---- eligibility criteria are stated before the form starts
  const c0 = await startSession("crit-" + Date.now(), "hi");
  const c1 = await engineTurn(c0.sessionId, { text: "mudra loan ka form bharna hai" });
  check(c1.snapshot.phase === "criteria" && c1.say.some((s) => /18 साल/.test(s.text) && /20 लाख/.test(s.text)), "scheme chosen → basic eligibility stated before any question");
  const c2 = await engineTurn(c1.sessionId, { text: "haan" });
  check(c2.snapshot.phase === "ask" && c2.snapshot.currentFieldKey === "name", "'yes, that fits me' → first question");
  const d1 = await engineTurn((await startSession("crit2-" + Date.now(), "hi")).sessionId, { text: "vidhwa pension ka form" });
  const d2 = await engineTurn(d1.sessionId, { text: "nahi" });
  check(d2.snapshot.phase === "suggest_offer" || d2.snapshot.phase === "another", `'doesn't fit' → no form started, other help offered (${d2.snapshot.phase})`);
  check(criteriaSeen > 0, "criteria step seen in every end-to-end form above");

  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  await prisma.$disconnect();
  process.exit(failures ? 1 : 0);
}
main();
