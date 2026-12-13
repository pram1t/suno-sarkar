/**
 * Phone-line acceptance: drives the real call handlers (the same code Twilio's webhooks hit) against the
 * database, end to end — menu, advice, document consent, OTP SMS + hang-up, call-back with memory,
 * OTP, document prefill, keypad answers, eligibility, tracking id and the confirmation SMS.
 *
 *   npx tsx scripts/phone-acceptance.ts
 */
import { prisma } from "../src/lib/db";
import { onIncoming, onTurn, type CallEvent } from "../src/lib/phone/controller";

const phone = "+9199" + String(Date.now()).slice(-8);
let sid = "";
let next = "";
let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) passed++;
  else failed++;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${ok ? "" : `  ← ${detail}`}`);
}

/** what the caller hears: decode <Play> TTS urls and <Say> text */
function heard(xml: string): string {
  const out: string[] = [];
  for (const m of xml.matchAll(/<Play>([^<]+)<\/Play>|<Say[^>]*>([^<]+)<\/Say>/g)) {
    if (m[1]) out.push(Buffer.from(new URL(m[1].replace(/&amp;/g, "&"), "http://x").searchParams.get("t") ?? "", "base64url").toString());
    else out.push(m[2]);
  }
  return out.join(" ");
}

async function respond(r: Response) {
  const xml = await r.text();
  const m = xml.match(/<Gather[^>]*action="([^"]+)"/);
  next = m ? new URL(m[1].replace(/&amp;/g, "&"), "http://x").searchParams.get("step") ?? "engine" : "";
  return { xml, said: heard(xml), hungUp: xml.includes("<Hangup/>") };
}

const ev = (extra: Partial<CallEvent> = {}): CallEvent => ({ phone, callSid: sid, origin: "https://sunosarkar.example", ...extra });
const call = async () => {
  sid = "CA" + Math.random().toString(16).slice(2);
  return respond(await onIncoming(ev()));
};
const say = async (speech: string) => respond(await onTurn(next, ev({ speech, confidence: 0.92 })));
const press = async (digits: string) => respond(await onTurn(next, ev({ digits })));

async function lastSms(kind: string) {
  return prisma.smsOutbox.findFirst({ where: { to: phone, kind }, orderBy: { createdAt: "desc" } });
}

async function main() {
  console.log("Phone line — first call");
  let r = await call();
  check("language menu on first call", /English/.test(r.said) && next === "lang", r.said);
  r = await press("1");
  check("Hindi greeting after pressing 1", /सुनो सरकार/.test(r.said), r.said);

  r = await say("mujhe apni dukaan ke liye loan chahiye");
  check("shop loan → MUDRA offered", /मुद्रा/.test(r.said), r.said);
  r = await say("haan");
  check("form start → documents offer (Aadhaar + passbook)", next === "docs_offer" && /आधार/.test(r.said) && /पासबुक/.test(r.said), r.said);

  r = await press("1");
  const otpSms = await lastSms("otp");
  const code = otpSms?.body.match(/\b\d{6}\b/)?.[0] ?? "";
  check("consent → OTP SMS written to outbox", code.length === 6, String(otpSms?.body));
  check("caller told to hang up and call back", r.hungUp && /वापस कॉल/.test(r.said), r.said);
  const otpRow = await prisma.otp.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
  check("OTP stored only as a hash", !!otpRow && !otpRow.codeHash.includes(code), "");

  console.log("Phone line — call back");
  r = await call();
  check("recognised by caller id, asked for OTP (no menu)", next === "otp" && /स्वागत/.test(r.said), r.said);
  r = await press("000000");
  check("wrong OTP → asked again", next === "otp" && /मेल नहीं/.test(r.said), r.said);
  r = await press(code);
  check("right OTP → documents fetched, fields filled", /5 जानकारियाँ/.test(r.said), r.said);
  check("…and the form continues at the first unanswered question (name)", /नाम/.test(r.said), r.said);
  const docs = await prisma.fetchedDocument.findMany({ where: { session: { deviceId: `tel:${phone}` } } });
  check("only the scheme's documents fetched (aadhaar + bank passbook)", docs.map((d) => d.docType).sort().join() === "aadhaar,bank_passbook", docs.map((d) => d.docType).join());
  check("aadhaar document keeps only the last 4 digits", docs.every((d) => !JSON.stringify(d.data).match(/\d{12}/)), JSON.stringify(docs.map((d) => d.data)));

  r = await say("Ramesh Kumar");
  check("name read back with keypad hint", /Ramesh Kumar/.test(r.said) && /एक/.test(r.said), r.said);
  await press("1");
  await say("kirana ki dukaan");
  await press("1");
  r = await press("5");
  check("typed digits accepted for years", /5 साल/.test(r.said), r.said);
  await press("1");
  await say("do lakh rupaye");
  await press("1");
  await say("pachas hazaar");
  await press("1");
  await say("dukaan ka saamaan kharidna");
  r = await press("1");
  check("yes/no form question offers keypad 1/2", /बकाया/.test(r.said) && /दो/.test(r.said), r.said);
  r = await press("2");
  check("keypad 2 answers 'no'", /नहीं — सही है/.test(r.said), r.said);
  r = await press("1");
  check("eligible verdict + full read-back", /योग्य/.test(r.said) && /पढ़कर/.test(r.said), r.said.slice(0, 120));
  r = await say("sab sahi hai");
  const conf = await lastSms("confirmation");
  check("form done: tracking number spoken", /ट्रैकिंग/.test(r.said), r.said);
  check("confirmation SMS: tracking + demo application ref + documents + PDF link",
    !!conf && /SS-MUD-/.test(conf.body) && /JS\/MUDRA\/\d{4}\/\d{6}/.test(conf.body) && /आधार/.test(conf.body) && /\/pdf/.test(conf.body), String(conf?.body));
  r = await press("2");
  check("no other form → goodbye + hang up", r.hungUp, r.said);

  console.log(`\n${failed ? "FAILED" : "ALL PASSED"} (${passed} passed, ${failed} failed)`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
