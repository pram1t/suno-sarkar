# सुनो सरकार · Suno Sarkar

**Ab aap bologe, sarkar sunega.** A voice-first assistant that turns speech into completed government and financial paperwork. You speak in your own dialect, it asks one plain question at a time, checks eligibility against verified rules files, reads everything back, and hands you a filled PDF with a tracking ID.

Seeded schemes: **PM MUDRA loan**, **PM-KISAN**, **Widow pension (IGNWPS)**. Each has question maps in **English, Hindi (Bhojpuri-friendly), Tamil and Odia**.

**Speak any of them, on any turn.** The mic auto-detects the language you are speaking and the assistant answers in that language. The top-right picker only sets the on-screen text before you speak. Mid-form, a full sentence in another language switches the conversation, but a short answer like a name or "haan" never does.

**Not just form-filling.** Describe your situation ("kheti ke liye paisa chahiye, kya karein?") and it answers like a neutral advisor, using only the verified scheme facts. It mentions every relevant option and offers to fill a form only when one fits. Questions asked mid-form ("ye kyun pooch rahe ho?") get an answer, and then the form question is asked again.

**No smartphone? Just call.** A phone helpline runs the same engine for people with a basic keypad phone: speak or press keys, hang up to read an OTP, call back and it remembers you, fetches only the documents your form needs, and texts you the tracking number and what to carry.

Live demo: **https://sunosarkar.vercel.app** · Helpline (trial, verified callers only): **+1 920 891 4080** · SMS shown live at **/demo/inbox**

## The phone helpline (for feature phones)

```
call ─► language menu (1 Hindi · 2 English · 3 Tamil) ─► "what do you need?" ─► same engine as the app
     ─► form starts ─► "this form needs Aadhaar + passbook — fetch them? press 1"
     ─► OTP by SMS ─► "hang up, read the SMS, call me back"                       [call ends]
call back ─► recognised by caller ID ─► "say or type the OTP" ─► only the scheme's documents
     fetched ─► 5 fields filled ─► remaining questions (speech, or keypad: 1 = yes, 2 = no, digits + #)
     ─► eligibility ─► read-back ─► tracking id ─► SMS: tracking, application ref, papers to carry, PDF link
```

- **Stateless webhooks, memory in Postgres.** Twilio calls `/api/voice/incoming` and `/api/voice/turn`; every step reads and writes `Caller` / `Session` rows keyed by caller ID, so any server instance can answer any step, and a caller who hangs up continues exactly where they were.
- **Consent by OTP.** 6 digits, 10 minutes, 3 attempts, single use, stored only as a keyed hash (`src/lib/phone/otp.ts`).
- **Data minimisation.** Each scheme declares the documents it needs (`src/lib/engine/docs-meta.ts`); only those are fetched and only the needed fields taken. Aadhaar is kept as the last 4 digits in the document record and printed masked on the PDF.
- **Document source is a DEMO** (synthetic, deterministic per caller, stored with `demo = true`). The production path is a DigiLocker requester integration (consent flow on DigiLocker, documents from the issuing department).
- **SMS through a transactional outbox** (`SmsOutbox`): written first, then sent via Twilio, so nothing is lost if the provider is down. `/demo/inbox` shows them on screen, which matters in India where SMS routes need DLT registration.
- **Twilio signature validation** on every webhook; unsigned requests get 403.
- **The application reference in the SMS is a demo** (`JS/MUDRA/2026/123456` style). Filing on the portal is done by the CSC / bank operator, who scans the QR on the PDF; for MUDRA, JanSamarth supports this "assisted mode" for business correspondents and assisted partners.

## Run it: one command, no keys needed

```bash
docker compose up --build      # http://localhost:3000
```

- **It starts with no `.env` and no API keys.** Compose runs its own Postgres; the schema and scheme rules are applied and seeded when the app container starts.
- **Without Twilio keys** the phone line is simply off (the SMS still appear on `/demo/inbox`). With `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_NUMBER`, point the number's voice webhook at `https://<your-host>/api/voice/incoming`.
- **Without `SARVAM_API_KEY`:** the app shows a "key not set" note and uses the browser's built-in voice (Chrome desktop or Android). Form-filling, eligibility checks and the PDF all still work.
- **With the key:** you get Sarvam Indic speech-to-text and text-to-speech, automatic language detection, and the consult and transliteration features. Run `SARVAM_API_KEY=sk_... docker compose up --build`, or put the key in a `.env` file next to `docker-compose.yml`. See `.env.example`.

### Local development (without Docker)

```bash
npm install
cp .env.example .env          # set DATABASE_URL/DIRECT_URL to any Postgres; optional: SARVAM_API_KEY, TWILIO_*
npm run setup                 # prisma db push + seed
npm run dev                   # http://localhost:3100
```

- **Typing instead of speaking:** open `http://localhost:3100/?debug=1` to get a text box that sends utterances as if they were spoken.
- **Tests:** `npm test` runs both headless suites: `scripts/acceptance.ts` (34 checks: spec §10, corrections, barge-in, ineligible→nearest scheme, resume, consult, language switching) and `scripts/phone-acceptance.ts` (21 checks: a whole phone call including hang-up, call-back memory, OTP, document prefill, keypad answers and the confirmation SMS).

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

- **HTTP + SSE instead of WebSocket.** Next.js route handlers can't host a WebSocket without a custom server. Add a `ws` server if you move to Sarvam's streaming STT.
- **Tailwind + Motion components instead of the shadcn CLI.**
- **The PDF is drawn by us, not filled into the official PDF.** When you have the official fillable PDF, use `form.getTextField(...)` instead.
- **Browser STT has no reliable confidence score.** Chrome often reports 0, which we treat as unknown. The 0.85 repair loop only fully applies once Sarvam is in. Every value is still confirmed by voice.

### Before a real pilot

- Have native speakers review the **Tamil and Odia** wording.
- Re-check every rule against the current circulars. Each scheme file has a `source` note.
- Aadhaar and account numbers in the form state are stored in plain text in Postgres in this prototype. Encrypt them at rest (or tokenise), and register SMS templates on DLT for Indian delivery.
- Replace the demo document source with a DigiLocker requester integration, and the demo application ref with the operator entering the real portal reference.

## Demo script (about 3 minutes)

**Phone (feature-phone user):** call the helpline from a verified phone, keep `/demo/inbox` on the big screen.
1. Press 1 (Hindi). Say *"mujhe dukaan ke liye loan chahiye."* It explains MUDRA neutrally and offers the form; say *"haan."*
2. It names the papers the form needs and offers to fetch them; press 1. The OTP SMS appears; it asks you to hang up and call back.
3. Call back. It greets you, says where your form is, and asks for the OTP. Type it. *"Aadhaar and passbook fetched, 5 details filled."*
4. Answer the rest by voice; press 1/2 for yes/no. Hear the eligibility verdict, the read-back and the tracking number; the confirmation SMS lands on screen.
5. Open the PDF from the SMS link: checklist of papers to carry, Aadhaar masked, QR for the CSC operator.

**Smartphone (web app):**

1. Tap the mic and say *"Mudra loan ka form bharna hai."*
2. Mix languages on purpose: *"saal ka teen lakh ka bikri hota hai."*
3. When it asks *"3 लाख रुपये — सही है?"*, say *"nahi, paanch lakh."* The value updates and gets a बदला गया flag.
4. Say *"peeche wala badlo"* to fix the previous answer.
5. Open the family link on a second screen. It fills live with green checks.
6. Watch the eligibility card (MUDRA · Kishor), listen to the read-back, then say *"haan, sahi hai."* You get the PDF and tracking ID.
7. Say *"PM-Kisan bhi"*, then *"nahi"* to the land question. You get an honest no and the nearest scheme. Your shared details are not asked again.
