# Suno Sarkar: system design and scaling

## 1. Architecture today

```
            smartphone (web app)                       keypad phone (helpline)
                   │ HTTPS                                   │ PSTN
                   ▼                                         ▼
        ┌─────────────────────┐                  Twilio (webhooks) / Exotel (WebSocket bridge)
        │  CDN (Vercel edge)   │◄── signed TTS audio, family snapshots (1 s), static assets
        └─────────┬───────────┘                              │
                  ▼                                          ▼
        ┌──────────────────────────────────────────────────────────────┐
        │  Stateless app servers (Next.js functions, region bom1)       │
        │  conversation engine = deterministic state machine            │
        │  ─ rules-file eligibility  ─ optimistic locking + idempotency │
        └───────┬─────────────────────────┬─────────────────────┬──────┘
                ▼                         ▼                     ▼
      Postgres (Supabase, Mumbai)    Sarvam AI               Twilio SMS
      sessions · turns · callers     STT · TTS · LLM         via SmsOutbox
      OTPs · documents · outbox      (rate-limited, cached)  (written first)
      rate limits (pooled, 6543)
```

**Design principles in the code:**

| Principle | Where |
|---|---|
| **Stateless compute.** Any instance serves any request, and all memory is in Postgres. | `Session`, `Caller` rows. The phone line resumes by caller ID across calls. |
| **Optimistic concurrency.** Every committed turn bumps `Session.version`, and a stale writer gets `TurnConflict`. | `handleTurn`, `scripts/concurrency-acceptance.ts` |
| **Idempotent writes.** A retried turn (same `clientTurnId`) replays the stored reply; the reply is committed atomically with the turn. | `Session.lastClientTurnId` / `lastReply` |
| **One transaction per turn.** Claim, state, turn log and reply are committed together or not at all. | `prisma.$transaction` in `handleTurn` |
| **Transactional outbox for SMS.** Write first, deliver second; nothing is lost if the provider is down. | `SmsOutbox`, `src/lib/phone/twilio.ts` |
| **Cache what is shared.** Questions are identical for everyone, so their audio is too. TTS is a signed, immutable GET, served from the CDN after the first request. | `src/lib/security/tts-sign.ts`, `/api/tts` |
| **Read fan-out through the CDN.** The family view polls a 1-second cached snapshot: N viewers ≈ 1 DB query/s per form. | `/api/family/[token]` |
| **Abuse limits shared across instances.** Fixed-window counters in Postgres. Fail open, so a citizen is never blocked by the limiter's own outage. | `src/lib/security/rate-limit.ts` |
| **Least data.** Only the documents a scheme needs are fetched. Aadhaar is kept as the last 4 digits in documents and masked on the PDF; OTPs are stored as keyed hashes. | `src/lib/engine/docs-meta.ts`, `src/lib/phone/otp.ts` |
| **Deterministic core, AI at the edges.** The LLM only extracts values and gives neutral advice; it never decides eligibility. Rules files do. | `src/lib/engine/eligibility.ts` |

## 2. Measured capacity (not estimates)

`scripts/loadtest.ts`: virtual users each filling the opening 8 turns of a MUDRA form against Postgres. Rule-parsable answers, so no speech APIs are involved. Run on one developer PC, one Node process, local Docker Postgres:

| Concurrent users | Throughput | p50 | p95 | Errors |
|---|---|---|---|---|
| 10 | ~200 turns/s | 36–41 ms | 52–95 ms | 0 |
| 50 | 176–301 turns/s | 140–204 ms | 190–669 ms | 0 |
| 150 | 206–275 turns/s | 482–557 ms | 697–1429 ms | 0 |

What changed on the hot path: the reply is now built from memory and written in the same commit, with no extra read-back. That took the 150-user run from **130 → 206–275 turns/s** and p50 from **1,100 → ~500 ms**.

Production (Vercel bom1 + Supabase Mumbai, light load): **44 ms engine time, ~160 ms round trip** per turn.

## 3. How big is "big"? (back-of-envelope, with the measured numbers above)

| Scale | Applications/day | Turns/day (×25) | Avg turns/s | Peak (×10) | App capacity needed |
|---|---|---|---|---|---|
| 1 block pilot | 500 | 12.5k | 0.15 | 1.5 | 1 instance |
| 1 district | 10k | 250k | 3 | 30 | 1 instance |
| 1 state | 300k | 7.5M | 87 | 870 | ~4–5 instances |
| India (pilot programme) | 3M | 75M | 870 | 8,700 | ~40 instances + DB sharding |

**The binding constraints are not our servers.** In order:

1. **Speech APIs (cost and quota).** Every turn has one STT call (2–3 s of audio). TTS for fixed lines is ~free after caching, because the questions repeat for every user. LLM calls happen only on hard utterances (a minority of turns).
2. **Telephony channels.** One call = one concurrent channel. A state rollout needs a channel plan with the provider (Exotel / Twilio), and at scale DLT-registered SMS templates.
3. **Postgres writes.** ~3 statements per turn (claim + turn log + occasionally a new row). One well-sized Postgres handles thousands of writes/s. Past a state, shard.

## 4. Scaling roadmap

**Stage 1: district (now → 10k applications/day).** Already supported by the current design.
- Twilio webhook idempotency: give every `<Gather>` action URL a per-ask sequence (`&n=<seq>`), and pass `clientTurnId = CallSid:n` into `handleTurn`. A retried webhook then replays its reply, while a genuine identical answer to the *next* question has a new `n`. (Web turns already do this. The Exotel bridge uses one WebSocket per call, so it has no webhook retries.)
- Pre-generate audio for every fixed line (questions × 4 languages) at deploy time, so the first caller of the day also gets instant speech.
- Turn on Supabase connection-pool monitoring, and put `/api/health` on an uptime monitor.
- A nightly retention job: purge abandoned sessions after 30 days and completed ones after the hand-off period (DPDP).

**Stage 2: state (300k/day).**
- **Redis** for the hot path: rate limits, and the TTS URL → audio cache in front of the CDN. Postgres stays the source of truth.
- **Partition `Turn` by month** (it's append-only and the largest table). Archive cold months to object storage.
- **Read replica** for analytics, operator dashboards and family snapshots. Writes stay on the primary.
- **Queue workers** (e.g. SQS, or Postgres `SKIP LOCKED`) for slow or external work: PDF rendering, SMS delivery from the outbox, transliteration, DigiLocker fetches. A turn never waits on them.
- **Speech:** move from request/response STT to **streaming STT** over the telephony WebSocket (the Exotel bridge already streams audio). That cuts end-of-speech latency, and lets the bridge cut the agent off cleanly when the caller talks over it.
- **Encrypt sensitive values at rest** (app-level AES-GCM with a KMS-held key, or tokenisation), not just mask them on output.

**Stage 3: national.**
- **Shard by state:** each state's sessions live in an in-region database. This matches data-residency expectations and keeps any outage local. The engine is unchanged; routing picks the shard from the caller's circle or the user's state.
- **Multi-provider telephony and speech** behind the existing adapters (`src/lib/sarvam.ts`, `src/lib/phone/twilio.ts`): fail over to Bhashini / VoicERA or a second telephony provider when one degrades. The engine never calls a vendor directly.
- **Operator network integration:** CSC / bank-mitra queues read submitted applications (QR on the PDF today), and the operator records the real portal reference (JanSamarth assisted mode for MUDRA).

## 5. Failure modes and what happens

| Failure | Behaviour |
|---|---|
| Duplicate / retried request (double tap, flaky data, webhook retry) | Replayed from the stored reply; never applied twice |
| Two answers race for one session | One commits; the other gets `TurnConflict` and is re-run on the fresh state |
| Sarvam slow or down | LLM: rules-only path (timeouts 4–7 s). TTS: device voice (web) or Twilio `<Say>` (phone). STT: browser recogniser (web) or keypad (phone). |
| SMS provider down | Message stays in `SmsOutbox` with its status; visible on the key-protected demo inbox |
| Database down | `/api/health` returns 503; webhooks answer with an apology and keep the line open |
| Rate-limit store down | Fails open (serve citizens) |
| Abuse of the speech endpoint | Unsigned text → 403; the per-IP STT cap is 40/min |

## 6. Tests

`npm test` runs the web conversation suite (34) and the phone call suite (21). `npx tsx scripts/concurrency-acceptance.ts` runs the concurrency/idempotency suite (5). `RATE_LIMIT=off npx tsx scripts/loadtest.ts 150 2` reproduces the capacity numbers above.
