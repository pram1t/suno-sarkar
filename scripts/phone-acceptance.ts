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
let phone2 = "";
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
  check("before the form: basic eligibility, 'does this fit you?'", /शर्तें/.test(r.said) && /18 साल/.test(r.said), r.said);
  r = await press("1");
  check("form start → one question: is Aadhaar linked to the mobile?", next === "link_check" && /आधार/.test(r.said) && /मोबाइल/.test(r.said), r.said);
  r = await press("1");
  check("linked → DigiLocker offer naming the documents", next === "docs_offer" && /डिजिलॉकर/.test(r.said) && /पासबुक/.test(r.said), r.said);

  r = await press("1");
  const otpSms = await lastSms("otp");
  const code = otpSms?.body.match(/\b\d{6}\b/)?.[0] ?? "";
  check("consent → OTP SMS written to outbox", code.length === 6, String(otpSms?.body));
  check("line stays open: say the OTP now or call back", !r.hungUp && next === "otp" && /अभी/.test(r.said), r.said);
  r = await respond(await onTurn("otp", ev({})));
  check("silence while waiting for the OTP → 'call me back' + hang up", r.hungUp && /वापस कॉल/.test(r.said), r.said);
  const otpRow = await prisma.otp.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
  check("OTP stored only as a hash", !!otpRow && !otpRow.codeHash.includes(code), "");

  console.log("Phone line — call back");
  r = await call();
  check("every call asks the language first, call-backs too", next === "lang" && /English/.test(r.said), r.said);
  r = await press("1");
  check("…then recognised by caller id and asked for the OTP", next === "otp" && /स्वागत/.test(r.said), r.said);
  r = await press("000000");
  check("wrong OTP → asked again", next === "otp" && /मेल नहीं/.test(r.said), r.said);
  r = await press(code);
  check("right OTP → documents fetched from DigiLocker, fields filled", /डिजिलॉकर/.test(r.said) && /4 जानकारियाँ/.test(r.said), r.said);
  check("…and says it will check the address is still current", /पता/.test(r.said), r.said);
  check("…and the form continues at the first unanswered question (name)", /नाम/.test(r.said), r.said);
  const docs = await prisma.fetchedDocument.findMany({ where: { session: { deviceId: `tel:${phone}` } } });
  check("only the scheme's documents fetched (aadhaar + bank passbook)", docs.map((d) => d.docType).sort().join() === "aadhaar,bank_passbook", docs.map((d) => d.docType).join());
  check("aadhaar document keeps only the last 4 digits", docs.every((d) => !JSON.stringify(d.data).match(/\d{12}/)), JSON.stringify(docs.map((d) => d.data)));

  r = await say("Ramesh Kumar");
  check("name taken as said — no 'is that right?', straight to the Aadhaar address check", next === "addr_check" && /आधार में आपका पता/.test(r.said) && !/सही है\?/.test(r.said.split("आधार")[0]), r.said);
  r = await press("1");
  check("yes → address kept, form moves on", next === "engine" && /यही पता/.test(r.said) && /काम/.test(r.said), r.said);
  await say("kirana ki dukaan");
  r = await say("bees hazaar roz");
  check("'20 thousand a day' → yearly (×365 = 73 lakh), said out loud", /73 लाख/.test(r.said) && /पूरे साल/.test(r.said), r.said);
  r = await say("das se pachas hazaar");
  check("a range → its upper bound (50 thousand), next question", /ऊपर वाली/.test(r.said) && /बकाया/.test(r.said), r.said);
  check("yes/no form question invites a spoken yes/no", /बकाया/.test(r.said) && /हाँ या ना/.test(r.said), r.said);
  r = await press("2");
  check("keypad 2 answers 'no' → eligible verdict + full read-back", /योग्य/.test(r.said) && /पढ़कर/.test(r.said) && /50 हज़ार/.test(r.said) && /73 लाख/.test(r.said), r.said.slice(0, 160));
  r = await say("nahi, ek lakh");
  check("read-back: a value without the section → 'which one?'", /कौन सी/.test(r.said), r.said);
  r = await say("loan ki rakam");
  check("…then applied directly: 'Updated … anything else?'", /बदल दिया/.test(r.said) && /1 लाख/.test(r.said) && /और कुछ/.test(r.said), r.said);
  r = await say("sab sahi hai");
  const conf = await lastSms("confirmation");
  check("form done: tracking number spoken", /ट्रैकिंग/.test(r.said), r.said);
  check("documents came from DigiLocker → 'nothing to carry'", /साथ ले जाने की ज़रूरत नहीं/.test(r.said), r.said);
  check("confirmation SMS: tracking + demo application ref + documents + PDF link",
    !!conf && /SS-MUD-/.test(conf.body) && /JS\/MUDRA\/\d{4}\/\d{6}/.test(conf.body) && /डिजिलॉकर/.test(conf.body) && /\/pdf/.test(conf.body), String(conf?.body));
  r = await press("2");
  check("no other form → goodbye + hang up", r.hungUp, r.said);
  r = await call();
  r = await press("1");
  check("next call after finishing: 'your application is complete, tracking …'", /पूरा हो चुका/.test(r.said) && /ट्रैकिंग/.test(r.said), r.said);

  console.log("Phone line — Aadhaar not linked (manual path)");
  phone2 = phone.replace(/\d{3}$/, "777");
  const p1 = phone;
  (globalThis as { __phone?: string }).__phone = phone2;
  sid = "CA" + Math.random().toString(16).slice(2);
  r = await respond(await onIncoming({ ...ev(), phone: phone2 }));
  const t2 = async (extra: Partial<CallEvent>) => respond(await onTurn(next, { ...ev(extra), phone: phone2 }));
  await t2({ digits: "1" });
  await t2({ speech: "mujhe pension chahiye, mere pati nahi rahe" });
  r = await t2({ speech: "haan" });
  check("widow pension → criteria (widow, 40–79, BPL) first", /40 से 79/.test(r.said), r.said);
  r = await t2({ digits: "1" });
  check("widow pension → Aadhaar-link question", next === "link_check", r.said);
  r = await t2({ digits: "2" });
  check("not linked → fill by questions, papers listed at the end", next === "engine" && /सवालों से/.test(r.said) && !/डिजिलॉकर/.test(r.said), r.said);
  void p1;

  console.log(`\n${failed ? "FAILED" : "ALL PASSED"} (${passed} passed, ${failed} failed)`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
