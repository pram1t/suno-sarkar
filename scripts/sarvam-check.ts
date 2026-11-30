/** Smoke-test the Sarvam key and model names: npx tsx scripts/sarvam-check.ts */
import { readFileSync } from "node:fs";
for (const line of readFileSync(".env", "utf8").split("\n")) {
  const m = line.match(/^(\w+)="?([^"]*)"?$/);
  if (m) process.env[m[1]] = m[2];
}
import("../src/lib/sarvam").then(async (s) => {
  for (const lang of ["en", "hi", "ta", "od"] as const) {
    const t0 = Date.now();
    try {
      const wav = await s.sarvamTts(lang === "en" ? "What is your full name?" : lang === "hi" ? "आपका पूरा नाम क्या है?" : lang === "ta" ? "உங்கள் பெயர் என்ன?" : "ଆପଣଙ୍କ ନାମ କଣ?", lang);
      console.log(`TTS ${lang}: ${wav?.length ?? 0} bytes in ${Date.now() - t0}ms`);
    } catch (e) { console.log(`TTS ${lang} FAILED: ${String(e).slice(0, 300)}`); }
  }
  const t1 = Date.now();
  const chat = await s.sarvamChat("Reply ONLY with JSON {\"value\": string|null}.", "Field: Annual turnover in rupees as digits. Utterance: saal ka teen lakh pachas hazaar ka bikri", 8000);
  console.log(`CHAT (${Date.now() - t1}ms): ${chat?.slice(0, 200)}`);
  console.log(`TRANSLIT: ${await s.sarvamTransliterate("सुनीता देवी", "hi")}`);
});

// STT round-trip: synthesize Hindi speech, then transcribe it back
import("../src/lib/sarvam").then(async (s) => {
  const wav = await s.sarvamTts("मेरा नाम सुनीता देवी है, और मुझे तीन लाख का लोन चाहिए", "hi");
  if (!wav) return console.log("STT: no audio to test with");
  const t0 = Date.now();
  try {
    const r = await s.sarvamStt(new Blob([new Uint8Array(wav)], { type: "audio/wav" }), null);
    console.log(`STT (${Date.now() - t0}ms):`, JSON.stringify(r));
  } catch (e) { console.log("STT FAILED:", String(e).slice(0, 300)); }
});
