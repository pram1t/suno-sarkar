# सुनो सरकार · Suno Sarkar

**Ab aap bologe, sarkar sunega.** A voice-first assistant that turns speech into completed government and financial paperwork. You speak in your own dialect, it asks one plain question at a time, checks eligibility against verified rules files, reads everything back, and hands you a filled PDF with a tracking ID.

Seeded schemes: **PM MUDRA loan**, **PM-KISAN**, **Widow pension (IGNWPS)**. Each has question maps in **English, Hindi (Bhojpuri-friendly), Tamil and Odia**.

**Speak any of them, on any turn.** The mic auto-detects the language you are speaking and the assistant answers in that language. The top-right picker only sets the on-screen text before you speak. Mid-form, a full sentence in another language switches the conversation, but a short answer like a name or "haan" never does.

**Not just form-filling.** Describe your situation ("kheti ke liye paisa chahiye, kya karein?") and it answers like a neutral advisor, using only the verified scheme facts. It mentions every relevant option and offers to fill a form only when one fits. Questions asked mid-form ("ye kyun pooch rahe ho?") get an answer, and then the form question is asked again.

Live demo: **https://sunosarkar.vercel.app**

## Run it: one command, no keys needed

```bash
docker compose up --build      # http://localhost:3000
```

- **It starts with no `.env` and no API keys.** The SQLite database (schemes and rules) is created and seeded inside the image.
- **Without `SARVAM_API_KEY`:** the app shows a "key not set" note and uses the browser's built-in voice (Chrome desktop or Android). Form-filling, eligibility checks and the PDF all still work.
- **With the key:** you get Sarvam Indic speech-to-text and text-to-speech, automatic language detection, and the consult and transliteration features. Run `SARVAM_API_KEY=sk_... docker compose up --build`, or put the key in a `.env` file next to `docker-compose.yml`. See `.env.example`.

### Local development (without Docker)

```bash
npm install
cp .env.example .env          # optional: add SARVAM_API_KEY
npm run setup                 # prisma db push + seed (SQLite file prisma/suno.db)
npm run dev                   # http://localhost:3100
```

- **Typing instead of speaking:** open `http://localhost:3100/?debug=1` to get a text box that sends utterances as if they were spoken.
- **Headless acceptance test:** `npx tsx scripts/acceptance.ts` runs spec §10 and the edge cases (34 checks): corrections, barge-in, ineligible→nearest scheme, resume, consult, and language switching.

### Adding the Sarvam key

Put the key in `.env` as `SARVAM_API_KEY=...` and restart `npm run dev`. That one key turns on:

| What | Sarvam endpoint | Code |
|---|---|---|
| STT with language auto-detect | `POST /speech-to-text` (`saarika:v2.5`, `language_code: "unknown"`) | `src/lib/sarvam.ts` → `/api/stt` |
| Indic TTS, next segment prefetched while the current one plays | `POST /text-to-speech` (`bulbul:v3`, speaker `priya`) | `/api/tts` (cached) |
| LLM fallback for values the rule parser can't read, plus intent | `POST /v1/chat/completions` (`sarvam-105b`, reasoning off) | `src/lib/engine/llm.ts` |
| Romanising names for the PDF | `POST /transliterate` | `src/lib/pdf.ts` |

Model names come from env variables (`SARVAM_*_MODEL`). If Sarvam has changed a version, update them there.

## How it works

```
mic ─► STT (Sarvam | Web Speech) ─► POST /api/session/:id/turn ─► Orchestrator (state machine)
                                                                    ├─ classify_scheme   (keywords → Sarvam-M fallback)
                                                                    ├─ ask_next_field    (fields table, one question per turn)
                                                                    ├─ check_eligibility (data/schemes/*.json rules ONLY)
                                                                    └─ generate_form     (pdf-lib, from CONFIRMED turns only)
speaker ◄─ TTS segments (field-by-field) ◄─ { say[], expect, snapshot }
family view ◄─ SSE /api/family/:token (live Form Mirror, sensitive values masked)
```

**The orchestrator is deterministic.** It is not an LLM agent. The LLM only pulls a value out of an utterance the rule parser couldn't read, and that value is re-validated and always read back for a spoken yes/no. Eligibility is never the model's opinion. Engine turns take about 15 ms, which leaves almost the whole 1.5 s budget for STT and TTS.

### Spec coverage

| Spec | Implementation |
|---|---|
| 2.1 One pulsing mic, language from first utterance | Home screen; `detectLang()` by script, or Sarvam's `language_code` |
| 2.2 Intent + one clarifying question, one plain question at a time | `classifyScheme()`, `askNextField()`, a confirm step for every field |
| 2.3 Digit-by-digit capture, grouped read-back | `parseDigits()` ("double", Hindi/Tamil/Odia digit words), `speakDigits()`, masked in the mirror and family view |
| 2.4 Eligibility from rules file + nearest scheme | `eligibility.ts`, checked after **every** confirmation so a doomed form stops early |
| 2.5 Read-back per field, replay, voice edit | one TTS segment per field; ▶ / बदलें; "लोन की रकम बदलो", "peeche wala badlo" |
| 2.6 PDF + tracking ID + WhatsApp | `/api/session/:id/pdf`; Web Share of a TTS audio file (Sarvam) or a `wa.me` fallback |
| 6.1 Confidence < 0.85 → yes/no repair | `lowConf` phrase; `STT_CONFIDENCE_THRESHOLD` |
| 6.2 Noise nudge + waveform lights on clear speech | noise floor from the first 400 ms of mic input |
| 6.3 Code-mixed speech | parsers accept Devanagari, Tamil, Odia, romanised Hindi/Bhojpuri and English in any session |
| 6.4 Corrections override, flagged | "nahi, paanch lakh" → re-confirm → "ध्यान दीजिए, यह बदला गया था" + `*` on the PDF |
| 6.5 / 6.6 Unknown scheme admitted; repeated failures → helper, never trapped | `unknownScheme`; after 3 failures the field goes to a 🤝 helper and the session moves on |
| 7.1–7.5 | nearest scheme in the same sitting; tap-to-barge-in; shared-field reuse on the second form; resume line; `/family/:token` live mirror |
| 8.2 Data model | `prisma/schema.prisma`: Scheme, Field, Session, Turn |

### Where it differs from the build spec (on purpose, for the hackathon)

- **SQLite instead of Postgres.** One file, zero setup; on Vercel it lives in per-instance /tmp (sessions can reset). Swap the Prisma provider back to `postgresql` for a real pilot.
- **HTTP + SSE instead of WebSocket.** Next.js route handlers can't host a WebSocket without a custom server. Add a `ws` server if you move to Sarvam's streaming STT.
- **Tailwind + Motion components instead of the shadcn CLI.**
- **The PDF is drawn by us, not filled into the official PDF.** When you have the official fillable PDF, use `form.getTextField(...)` instead.
- **Browser STT has no reliable confidence score.** Chrome often reports 0, which we treat as unknown. The 0.85 repair loop only fully applies once Sarvam is in. Every value is still confirmed by voice.

### Before a real pilot

- Have native speakers review the **Tamil and Odia** wording.
- Re-check every rule against the current circulars. Each scheme file has a `source` note.
- Aadhaar and account numbers are stored in plain text in the SQLite file in this prototype. Encrypt them at rest, or keep them on the device.

## Demo script (about 3 minutes)

1. Tap the mic and say *"Mudra loan ka form bharna hai."*
2. Mix languages on purpose: *"saal ka teen lakh ka bikri hota hai."*
3. When it asks *"3 लाख रुपये — सही है?"*, say *"nahi, paanch lakh."* The value updates and gets a बदला गया flag.
4. Say *"peeche wala badlo"* to fix the previous answer.
5. Open the family link on a second screen. It fills live with green checks.
6. Watch the eligibility card (MUDRA · Kishor), listen to the read-back, then say *"haan, sahi hai."* You get the PDF and tracking ID.
7. Say *"PM-Kisan bhi"*, then *"nahi"* to the land question. You get an honest no and the nearest scheme. Your shared details are not asked again.
