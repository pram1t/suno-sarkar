# Suno Sarkar: 3-minute finale pitch

## 0:00–0:50 · The problem (one person)

> "Meet Kamla. She's a widow in Balasore. She has a ₹1,000 keypad phone and no smartphone.
> To claim a pension she's entitled to, she walks to the cyber café. It takes **2 to 3 trips**. She pays the operator **₹40 to 250**.
> She leaves **photocopies of her Aadhaar** on a stranger's computer.
> And weeks later the money still doesn't come, because her name is spelled differently on her Aadhaar and her passbook."

The numbers behind it:
- About **32% of enrolment problems are simply access**: the centre is too far, or the official is absent (Dvara Research).
- Most of the extra cost of claiming a benefit is **wasted trips** (NBER).
- Photocopies left at CSCs and cafés fuelled **1.67 lakh fake KYC documents** in one fraud ring (CloudSEK "PrintSteal").

## 0:50–2:30 · Live demo (the phone line first)

1. **Call +1 920 891 4080 on speaker.** Press 1. Say *"mujhe dukaan ke liye loan chahiye."*
   The agent gives neutral advice and offers the MUDRA form.
2. *"For this form you need Aadhaar and a passbook. Shall I fetch them? Press 1."*
   An **OTP SMS** appears on the big screen (`/demo/inbox`). *"Hang up, read the SMS, call me back."*
3. **Call back.** *"Welcome back, your MUDRA form is open."* Type the OTP.
   *"Aadhaar and passbook fetched, 5 details filled."*
   → It **remembers the caller**, gets **consent by OTP**, and fetches **only the papers this form needs**.
4. Answer the remaining questions; keypad 1/2 works for yes/no. The eligibility verdict comes **from the rules file, not the AI**.
   Then a full read-back and the tracking number.
5. **The confirmation SMS lands:** tracking ID, application reference, papers to carry, PDF link.
   Open the PDF: a checklist, **Aadhaar masked**, and a **QR for the CSC / bank operator**.
6. **(15 s, smartphone)** The same engine in the app: say it in Tamil or Odia and it answers in that language. Same brain, two channels.

## 2:30–3:00 · Why it works in the real world

- **We don't replace the operator; we make them 10× better.** People arrive with a pre-checked form and a QR. The operator submits in minutes, so there are fewer rejections and fewer trips.
- **A real route into government systems:**
  - **MUDRA:** JanSamarth's official *assisted mode* for business correspondents and assisted partners.
  - **Pension and PM-Kisan:** a CSC or panchayat hand-off.
  - **Documents:** DigiLocker requester. **Helplines:** VoicERA on Bhashini.
- **Built to scale:** stateless call handling with memory in Postgres, OTP stored only as a hash, SMS through an outbox, Twilio-signed webhooks.
  It runs on any phone, in 4 languages, with **55 automated tests**.

> **"Ab aap bologe, sarkar sunegi."** *(Now you speak, and the government listens.)*

## Honest labels (say them before the judges ask)

These are **demos**: the document source (DigiLocker comes next) and the application reference (the operator enters the real portal number).
Real: the phone line, OTP, memory, eligibility rules, PDF, SMS, and the speech in 4 languages.

## Backup plan

- **If the call drops or the hall is noisy:**
  - Use the keypad. Every answer except names works with keys.
  - Or switch to the web app (`sunosarkar.vercel.app`).
- **If SMS is slow:** `/demo/inbox` shows every message instantly.
- **If the network fails:** `docker compose up --build` runs everything locally. The phone line needs internet.
- **Trial limit:** only verified phones can call.
