/**
 * Optional LLM help (Sarvam). Pulls a value out of an utterance the rule parser could not handle,
 * classifies intent when keywords miss, and consults (answers questions from the scheme facts).
 * It never decides eligibility and never invents values: extracted values are re-validated by the
 * same parsers and always read back for a spoken yes/no.
 */
import { sarvamChat, sarvamEnabled } from "../sarvam";
import type { FieldDef } from "./types";

/** Models sometimes write a sentence before the JSON; try every "{" until one parses. */
function firstJson(s: string | null): Record<string, unknown> | null {
  if (!s) return null;
  const cleaned = s.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
  const end = cleaned.lastIndexOf("}");
  if (end < 0) return null;
  for (let i = cleaned.indexOf("{"); i >= 0 && i < end; i = cleaned.indexOf("{", i + 1)) {
    try {
      const j = JSON.parse(cleaned.slice(i, end + 1));
      if (j && typeof j === "object") return j;
    } catch {
      /* try the next brace */
    }
  }
  return null;
}

export async function llmExtract(field: FieldDef, utterance: string): Promise<string | null> {
  if (!sarvamEnabled()) return null;
  const typeHint: Record<string, string> = {
    text: "the answer text only, without filler like 'mera naam ... hai'. Keep the original script.",
    number: "a plain number in digits, e.g. 52",
    currency: "amount in rupees as plain digits, e.g. 'do lakh pachas hazaar' -> 250000",
    yesno: "exactly yes or no",
    digits: "only the digits spoken, in order, as one string",
    enum: `one of: ${(field.options ?? []).map((o) => o.value).join(", ")}`,
    year: "a 4-digit year",
  };
  const sys =
    "You extract one form-field value from a short, possibly code-mixed Indian-language utterance " +
    "(Hindi, Bhojpuri, Tamil, Odia, English mixed). Reply ONLY with JSON {\"value\": string|null}. " +
    "Use null if the utterance does not contain the value. Never guess.";
  const user = `Field: ${field.formLabel}\nQuestion asked: ${field.plainQuestion.hi}\nExpected: ${typeHint[field.fieldType]}\nUtterance: ${utterance}`;
  const j = firstJson(await sarvamChat(sys, user));
  const v = j?.value;
  return typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null;
}

export async function llmClassify(utterance: string, schemes: { code: string; en: string }[]): Promise<string | null> {
  if (!sarvamEnabled()) return null;
  const sys =
    "Classify which government scheme an Indian citizen is asking about. Reply ONLY with JSON " +
    `{"code": one of ${JSON.stringify(schemes.map((s) => s.code))} or "UNKNOWN" (a real scheme not in the list) or "NONE" (no scheme mentioned)}.`;
  const user = `Schemes: ${schemes.map((s) => `${s.code} = ${s.en}`).join("; ")}\nUtterance: ${utterance}`;
  const j = firstJson(await sarvamChat(sys, user));
  return typeof j?.code === "string" ? j.code : null;
}

const LANG_INSTRUCTION: Record<string, string> = {
  en: "simple spoken Indian English",
  hi: "simple spoken Hindi written in Devanagari script (the user may speak Bhojpuri or Hinglish; reply in plain Hindi they will understand)",
  ta: "simple spoken Tamil written in Tamil script",
  od: "simple spoken Odia written in Odia script",
};

export interface ConsultResult {
  reply: string;
  suggest: string | null;
}

/**
 * consult: a short, kind, spoken answer to whatever the person said, grounded ONLY in the scheme
 * facts we pass in (rules files + a curated other-help list). It may point to one fillable scheme;
 * the orchestrator then asks "shall we start that form?" and a plain yes/no decides.
 */
export async function llmConsult(args: {
  utterance: string;
  lang: string;
  fillable: string;
  otherHelp: string;
  codes: string[];
  context?: string;
}): Promise<ConsultResult | null> {
  if (!sarvamEnabled()) return null;
  const sys = [
    "You are Suno Sarkar, a warm, patient voice assistant that helps low-literacy Indians (farmers, kirana owners, daily-wage workers, widows) get government help. Your words are spoken aloud by text-to-speech.",
    `Reply in ${LANG_INSTRUCTION[args.lang] ?? LANG_INSTRUCTION.en}.`,
    "Use 2 or 3 short sentences, under 60 words in total. Plain spoken words only: no lists, no markdown, no emojis.",
    args.lang === "hi"
      ? "You speak with a woman's voice: use feminine first-person verbs for yourself (समझ गई, बताती हूँ, कर सकती हूँ). Address the person with respectful आप and masculine-plural (gender-neutral honorific) verbs only: आप चाहते हैं, चाहेंगे, पूछ रहे हैं — never चाहती, चाहेंगी, पूछ रही for the person."
      : `Write the whole reply in that one language only; do not switch languages.`,
    "Start with one short, kind line that shows you understood their situation.",
    "Use ONLY the FACTS given. Never invent schemes, amounts, dates or eligibility. Never promise approval or money.",
    "Be a neutral, honest guide, not a salesperson: recommend whatever genuinely fits their actual need best, whether it is a FILLABLE scheme or an OTHER HELP option. Do not push any scheme. If more than one option is relevant, mention them briefly and fairly.",
    "FILLABLE schemes can be applied for right here by voice. If a fillable scheme is one of the options that genuinely fits (even alongside others), set suggest to its code and END with a short, no-pressure question asking whether they would like to fill that form here now. Never say one option is better just because it is fillable here.",
    "Never assume the person's gender.",
    "If nothing fillable fits, give one practical next step from OTHER HELP, or say to visit the nearest bank or CSC centre, set suggest to null, and do NOT end with a yes/no question; end by inviting them to ask about anything else.",
    args.context ?? "",
    `Output ONLY JSON: {"reply": string, "suggest": ${args.codes.map((c) => `"${c}"`).join(" | ")} | null}`,
  ]
    .filter(Boolean)
    .join("\n");
  const user = `FILLABLE SCHEMES:\n${args.fillable}\n\nOTHER HELP (cannot be filled in this app):\n${args.otherHelp}\n\nThe person said: "${args.utterance}"`;
  const j = firstJson(await sarvamChat(sys, user, 7000));
  let reply = typeof j?.reply === "string" ? j.reply.replace(/[*#_`]/g, "").trim() : "";
  // never assume the person's gender: the honorific "आप" takes masculine-plural verbs (…ते हैं, …ेंगे).
  // Only "हैं"/"?"-ending second-person forms change; the assistant's own "मैं … सकती हूँ" is untouched.
  if (args.lang === "hi") {
    reply = reply
      .replace(/ती हैं/g, "ते हैं")
      .replace(/रही हैं/g, "रहे हैं")
      .replace(/गई हैं/g, "गए हैं")
      .replace(/ेंगी(\s*[?।]|\s+क्या)/g, "ेंगे$1")
      .replace(/ेंगी$/g, "ेंगे");
  }
  if (!reply) return null;
  const suggest = typeof j?.suggest === "string" && args.codes.includes(j.suggest) ? j.suggest : null;
  return { reply, suggest };
}
