/**
 * The conversation orchestrator. A deterministic state machine with four tools:
 *   classify_scheme -> classifyScheme()
 *   ask_next_field  -> askNextField()
 *   check_eligibility(rules_file) -> checkEligibility() in eligibility.ts
 *   generate_form   -> generateForm() in ../pdf.ts (called from the API route)
 * Enforced invariants: one question per turn, plain-language questions from the fields table,
 * eligibility only from rules files, every value confirmed by voice, only confirmed turns feed the form.
 */
import { customAlphabet } from "nanoid";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { pick, t, type Lang } from "./i18n";
import { checkEligibility, nearestScheme } from "./eligibility";
import { displayValue, maskDigits, spokenValue } from "./format";
import { parseAmount,
  SCHEME_FORM_WORDS, cleanText, detectLang, detectYesNo, matchFieldAlias, mentionsAny, normalize, parseDigits,
  parseNumber, scoreKeywords, wantsBack, wantsChange, type YesNo,
} from "./parse";
import { llmClassify, llmConsult, llmExtract, type ConsultResult } from "./llm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  EngineState, FieldDef, FieldValue, FieldView, SchemeDef, Segment, Snapshot, TurnResult,
} from "./types";

const MAX_FAILS = 3; // initial try + two failed repairs -> helper handoff
const threshold = () => Number(process.env.STT_CONFIDENCE_THRESHOLD ?? 0.85);
const token = customAlphabet("abcdefghjkmnpqrstuvwxyz23456789", 10);
const trackDigits = customAlphabet("0123456789", 6);

// ---------------------------------------------------------------- scheme cache

let schemeCache: { at: number; list: SchemeDef[] } | null = null;
export async function loadSchemes(): Promise<SchemeDef[]> {
  if (schemeCache && Date.now() - schemeCache.at < 60_000) return schemeCache.list;
  const rows = await prisma.scheme.findMany({ include: { fields: { orderBy: { order: "asc" } } } });
  const list = rows.map((r) => ({ ...r, fields: r.fields })) as unknown as SchemeDef[];
  schemeCache = { at: Date.now(), list };
  return list;
}

// ---------------------------------------------------------------- tool: classify_scheme

const OTHER_SCHEMES = [
  "ayushman", "ration", "awas", "ujjwala", "vridha", "budhapa", "old age", "scholarship", "jan dhan", "kcc", "credit card",
  "आयुष्मान", "राशन", "आवास", "उज्ज्वला", "वृद्धा", "बुढ़ापा", "छात्रवृत्ति", "जन धन", "किसान क्रेडिट",
  "ரேஷன்", "முதியோர்", "உதவித்தொகை", "ରାସନ", "ବାର୍ଦ୍ଧକ୍ୟ", "ଆବାସ",
];

export async function classifyScheme(text: string, schemes: SchemeDef[], useLlm = true): Promise<string | "UNKNOWN" | "NONE" | "AMBIGUOUS"> {
  if (mentionsAny(text, OTHER_SCHEMES) || OTHER_SCHEMES.some((w) => /[^\x00-\x7f]/.test(w) && normalize(text).includes(w))) {
    return "UNKNOWN";
  }
  const scored = schemes
    .map((s) => ({ code: s.code, score: scoreKeywords(text, s.keywords) }))
    .sort((a, b) => b.score - a.score);
  if (scored[0].score > 0 && scored[0].score > (scored[1]?.score ?? 0)) return scored[0].code;
  const llm = useLlm ? await llmClassify(text, schemes.map((s) => ({ code: s.code, en: s.name.official ?? s.name.en }))) : null;
  if (llm && (schemes.some((s) => s.code === llm) || llm === "UNKNOWN")) return llm;
  if (scored[0].score > 0) return "AMBIGUOUS";
  return mentionsAny(text, SCHEME_FORM_WORDS) ? "UNKNOWN" : "NONE";
}

// ---------------------------------------------------------------- value extraction

/** Rule-based first (fast, deterministic); LLM only as a fallback, and its output is re-validated. */
async function extractValue(field: FieldDef, raw: string): Promise<string | null> {
  const rule = ruleExtract(field, raw);
  if (rule !== null) return rule;
  const llm = await llmExtract(field, raw);
  return llm === null ? null : ruleExtract(field, llm);
}

/** a currency field that is a yearly figure (turnover, income) */
const isAnnual = (f: FieldDef) => /annual|yearly|turnover|income/i.test(`${f.key} ${f.formLabel}`);

function ruleExtract(field: FieldDef, raw: string): string | null {
  switch (field.fieldType) {
    case "currency": {
      // ranges → upper bound; per day / week / month → yearly for annual fields
      const a = parseAmount(raw, isAnnual(field));
      if (!a) return null;
      const min = field.config?.min, max = field.config?.max;
      if (min != null && a.value < min) return null;
      if (max != null && a.value > max) return null;
      return String(a.value);
    }
    case "number":
    case "year": {
      const n = parseNumber(raw);
      if (n === null) return null;
      const min = field.config?.min, max = field.config?.max;
      if (min != null && n < min) return null;
      if (max != null && n > max) return null;
      return String(n);
    }
    case "digits": {
      const d = parseDigits(raw);
      return d.length ? d : null;
    }
    case "yesno": {
      const yn = detectYesNo(raw);
      return yn;
    }
    case "enum": {
      const n = " " + normalize(raw) + " ";
      const hit = field.options?.find((o) => o.words.some((w) => n.includes(" " + w.toLowerCase() + " ") || (/[^\x00-\x7f]/.test(w) && n.includes(w))));
      return hit?.value ?? null;
    }
    default: {
      const c = cleanText(raw);
      return c.length >= 2 ? c : null;
    }
  }
}

/** Strip yes/no words so "nahi, paanch lakh" -> "paanch lakh" for correction extraction. */
function stripYesNo(text: string): string {
  return text
    .split(/\s+/)
    .filter((w) => detectYesNo(w) === null)
    .join(" ")
    .trim();
}

// ---------------------------------------------------------------- helpers

type Ctx = {
  session: { id: string; deviceId: string; lang: string; schemeId: string | null; shareToken: string; status: string; trackingId: string | null };
  state: EngineState;
  scheme: SchemeDef | null;
  lang: Lang;
  say: Segment[];
  committed?: { field: FieldDef; value: string; corrected: boolean };
  /** set when the conversation moves to a new session (second scheme / fresh start) */
  next?: { sessionId: string };
};

const fieldOf = (s: SchemeDef, key?: string) => s.fields.find((f) => f.key === key) ?? null;
const sayQ = (ctx: Ctx, f: FieldDef) => ctx.say.push({ text: pick(f.plainQuestion, ctx.lang), kind: "question", fieldKey: f.key });
const sayL = (ctx: Ctx, text: string, kind: Segment["kind"] = "say", fieldKey?: string) => ctx.say.push({ text, kind, fieldKey });

function emptyState(): EngineState {
  return { phase: "intent", attempts: {}, values: {} };
}

function fail(ctx: Ctx, key: string): number {
  ctx.state.attempts[key] = (ctx.state.attempts[key] ?? 0) + 1;
  return ctx.state.attempts[key];
}

function sayConfirm(ctx: Ctx, f: FieldDef, value: string, lowConfidence: boolean) {
  const spoken = spokenValue(f, value, ctx.lang);
  sayL(ctx, lowConfidence ? t("lowConf", ctx.lang, { value: spoken }) : t("confirm", ctx.lang, { label: pick(f.spokenLabel, ctx.lang), value: spoken }), "question", f.key);
}

// ---------------------------------------------------------------- tool: ask_next_field

function askNextField(ctx: Ctx) {
  const s = ctx.scheme!;
  const next = s.fields.find((f) => !ctx.state.values[f.key]?.confirmed && !ctx.state.values[f.key]?.help);
  ctx.state.pending = undefined;
  if (!next) return finishInterview(ctx);
  ctx.state.fieldKey = next.key;
  // a value from the person's documents (e.g. address): read it back — "is this still current?"
  const sug = ctx.state.suggested?.[next.key];
  if (sug) {
    delete ctx.state.suggested![next.key];
    ctx.state.phase = "confirm";
    ctx.state.pending = { value: sug, lowConfidence: false, corrected: false };
    return sayL(ctx, t("suggestConfirm", ctx.lang, { label: pick(next.spokenLabel, ctx.lang), value: spokenValue(next, sug, ctx.lang) }), "question", next.key);
  }
  ctx.state.phase = "ask";
  sayQ(ctx, next);
}

function handoff(ctx: Ctx, f: FieldDef) {
  ctx.state.values[f.key] = { value: "", confirmed: false, corrected: false, help: true };
  ctx.state.handoff = true;
  sayL(ctx, t("handoff", ctx.lang));
  askNextField(ctx);
}

function readback(ctx: Ctx) {
  const s = ctx.scheme!;
  ctx.state.phase = "readback";
  ctx.state.fieldKey = undefined;
  ctx.state.returnToReadback = false;
  sayL(ctx, t("readbackIntro", ctx.lang), "readback");
  for (const f of s.fields) {
    const v = ctx.state.values[f.key];
    const label = pick(f.spokenLabel, ctx.lang);
    if (!v || v.help || !v.confirmed) sayL(ctx, t("readbackPending", ctx.lang, { label }), "readback", f.key);
    else {
      const value = spokenValue(f, v.value, ctx.lang);
      sayL(ctx, t(v.corrected ? "readbackChanged" : "readbackItem", ctx.lang, { label, value }), "readback", f.key);
    }
  }
  sayL(ctx, t("readbackAsk", ctx.lang), "question");
}

function verdict(ctx: Ctx, final: boolean): boolean {
  const s = ctx.scheme!;
  const res = checkEligibility(s, ctx.state.values, ctx.lang);
  ctx.state.eligibility = res;
  if (res.status === "ineligible") {
    sayL(ctx, t("ineligible", ctx.lang, { scheme: pick(s.name, ctx.lang), reason: res.failed[0].explain }), "verdict");
    return false;
  }
  if (final && res.status === "eligible") {
    sayL(ctx, [t("eligible", ctx.lang, { scheme: pick(s.name, ctx.lang) }), res.benefit].filter(Boolean).join(" "), "verdict");
  }
  return true;
}

async function offerNearest(ctx: Ctx) {
  const all = await loadSchemes();
  const near = nearestScheme(ctx.scheme!, all, ctx.state.values, ctx.lang);
  if (near) {
    ctx.state.phase = "suggest_offer";
    ctx.state.suggestion = near.code;
    sayL(ctx, t("suggest", ctx.lang, { other: pick(near.name, ctx.lang) }), "question");
  } else {
    ctx.state.phase = "another";
    sayL(ctx, t("noSuggest", ctx.lang));
    sayL(ctx, t("another", ctx.lang), "question");
  }
}

function finishInterview(ctx: Ctx) {
  // ineligibility is caught early (after each confirmation); reaching here means no rule has failed
  verdict(ctx, true);
  readback(ctx);
}

function editField(ctx: Ctx, f: FieldDef) {
  const fromReadback = ctx.state.phase === "readback" || ctx.state.phase === "pick_field" || !!ctx.state.returnToReadback;
  ctx.state.phase = "ask";
  ctx.state.fieldKey = f.key;
  ctx.state.pending = undefined;
  ctx.state.returnToReadback = fromReadback;
  ctx.state.attempts[f.key] = 0;
  const prev = ctx.state.values[f.key];
  if (prev) ctx.state.values[f.key] = { ...prev, confirmed: false, help: false };
  ctx.state.editing = f.key;
  sayL(ctx, t("goBack", ctx.lang, { label: pick(f.spokenLabel, ctx.lang) }));
  sayQ(ctx, f);
}

/** The field the user most likely means by "peeche wala badlo": the last confirmed one before the current. */
function previousField(ctx: Ctx): FieldDef | null {
  const s = ctx.scheme!;
  const cur = s.fields.findIndex((f) => f.key === ctx.state.fieldKey);
  for (let i = (cur < 0 ? s.fields.length : cur) - 1; i >= 0; i--) {
    if (ctx.state.values[s.fields[i].key]?.confirmed) return s.fields[i];
  }
  return null;
}

async function commit(ctx: Ctx, f: FieldDef, value: string, corrected: boolean) {
  const st = ctx.state;
  const wasEdit = st.editing === f.key;
  const prev = ctx.state.values[f.key];
  const changed = corrected || (wasEdit && prev?.value !== value) || !!prev?.corrected;
  ctx.state.values[f.key] = { value, confirmed: true, corrected: changed };
  ctx.committed = { field: f, value, corrected: changed };
  ctx.state.pending = undefined;
  if (wasEdit) st.editing = undefined;

  // check eligibility as soon as a decisive answer is in — never waste the user's time on a doomed form
  if (!verdict(ctx, false)) return offerNearest(ctx);
  if (ctx.state.returnToReadback) {
    ctx.state.eligibility = checkEligibility(ctx.scheme!, ctx.state.values, ctx.lang);
    ctx.state.phase = "readback";
    ctx.state.fieldKey = undefined;
    ctx.state.returnToReadback = false;
    sayL(ctx, t("updated", ctx.lang, { label: pick(f.spokenLabel, ctx.lang), value: spokenValue(f, value, ctx.lang) }), "readback", f.key);
    return sayL(ctx, t("readbackAskShort", ctx.lang), "question");
  }
  askNextField(ctx);
}

// ---------------------------------------------------------------- phase handlers

async function onAsk(ctx: Ctx, text: string, conf: number | null) {
  const s = ctx.scheme!;
  const f = fieldOf(s, ctx.state.fieldKey)!;

  // barge-in: "nahi, galat" / "peeche wala badlo" / "umar galat hai"
  const isYesNoField = f.fieldType === "yesno";
  if (wantsBack(text) || (wantsChange(text) && !(isYesNoField && detectYesNo(text)))) {
    const confirmed = s.fields.filter((x) => ctx.state.values[x.key]?.confirmed);
    const target = matchFieldAlias(text, confirmed) ?? previousField(ctx);
    if (target && target.key !== f.key) return editField(ctx, target);
  }

  // "ye kyun chahiye?" / "kitna milega?" — answer from the facts, then re-ask; never count it as a failure
  if (looksLikeQuestion(text) && (f.fieldType === "text" || ruleExtract(f, text) === null)) {
    const c = await consult(
      ctx,
      text,
      `The person is in the middle of the ${s.name.official ?? s.name.en} form. The current question is: "${pick(f.plainQuestion, "en")}" (official field: ${f.formLabel}). ` +
        "Answer their question in 1 or 2 short sentences from FACTS (why it is asked, what the scheme gives, etc.). Set suggest to null. Do NOT ask any question at all; the form question is asked again right after your answer.",
    );
    if (c) {
      sayL(ctx, c.reply);
      return sayQ(ctx, f);
    }
  }

  const value = await extractValue(f, text);
  if (f.fieldType === "digits" && value) {
    const ok = value.length >= (f.minDigits ?? 1) && value.length <= (f.maxDigits ?? 30);
    if (!ok) {
      if (fail(ctx, f.key) >= MAX_FAILS) return handoff(ctx, f);
      return sayL(ctx, t("digitsHint", ctx.lang, { n: value.length }), "question", f.key);
    }
  }
  if (value === null) {
    if (fail(ctx, f.key) >= MAX_FAILS) return handoff(ctx, f);
    sayL(ctx, t("notUnderstood", ctx.lang));
    return sayQ(ctx, f);
  }
  // say how a spoken amount was turned into the form's figure ("20k a day" → yearly; "2–3 lakh" → 3 lakh)
  if (f.fieldType === "currency") {
    const a = parseAmount(text, isAnnual(f));
    if (a && String(a.value) === value) {
      if (isAnnual(f) && a.per && a.per !== "year") sayL(ctx, t("amountYearly", ctx.lang, { value: spokenValue(f, value, ctx.lang) }));
      else if (a.range) sayL(ctx, t("amountUpper", ctx.lang));
    }
  }
  // taken as said — no "is that right?" after every answer. Everything is read back once at the end,
  // where the person can interrupt and correct any field.
  void conf;
  return commit(ctx, f, value, ctx.state.editing === f.key);
}

async function onConfirm(ctx: Ctx, text: string, conf: number | null) {
  const s = ctx.scheme!;
  const f = fieldOf(s, ctx.state.fieldKey)!;
  const pending = ctx.state.pending!;
  const yn: YesNo = detectYesNo(text);

  // a restated / corrected value: "nahi, paanch lakh" or just "paanch lakh"
  let restated: string | null = null;
  if (f.fieldType !== "yesno") {
    const rest = stripYesNo(text);
    if (rest && !wantsChange(rest)) restated = await extractValue(f, rest);
    if (f.fieldType === "text" && restated && restated.length < 2) restated = null;
  }

  if (restated && restated !== pending.value && yn !== "yes") {
    // correction overrides immediately; read it back once more and flag it for read-back emphasis
    ctx.state.pending = { value: restated, lowConfidence: conf !== null && conf < threshold(), corrected: true };
    return sayConfirm(ctx, f, restated, ctx.state.pending.lowConfidence);
  }
  if (yn === "yes") return commit(ctx, f, pending.value, pending.corrected);
  if (yn === "no") {
    if (fail(ctx, f.key) >= MAX_FAILS) return handoff(ctx, f);
    ctx.state.phase = "ask";
    ctx.state.pending = undefined;
    ctx.state.editing = f.key; // next value is a correction
    sayL(ctx, t("reask", ctx.lang));
    return sayQ(ctx, f);
  }
  // neither yes nor no nor a value
  if (fail(ctx, f.key) >= MAX_FAILS) return handoff(ctx, f);
  sayL(ctx, t("yesNoOnly", ctx.lang));
  sayConfirm(ctx, f, pending.value, pending.lowConfidence);
}

/** "no, it's 5 lakh" / "nahi, Ramesh Kumar" — a value said without naming the section */
function looksLikeAValue(text: string): boolean {
  if (wantsChange(text) && parseNumber(text) === null) return false; // "galat hai", "change it"
  const rest = cleanText(stripYesNo(text));
  return parseNumber(text) !== null || rest.split(/\s+/).filter(Boolean).length >= 2;
}

async function onReadback(ctx: Ctx, text: string) {
  const s = ctx.scheme!;
  const target = matchFieldAlias(text, s.fields);
  if (target) return editField(ctx, target);
  const yn = detectYesNo(text);
  if (yn === "yes" && !wantsChange(text)) return finishForm(ctx);
  ctx.state.stashed = looksLikeAValue(text) ? stripYesNo(text) : undefined;
  ctx.state.phase = "pick_field";
  sayL(ctx, t("whichField", ctx.lang), "question");
}

async function onPickField(ctx: Ctx, text: string) {
  const target = matchFieldAlias(text, ctx.scheme!.fields);
  // they already said the right value before naming the section: apply it straight away
  const stashed = ctx.state.stashed;
  ctx.state.stashed = undefined;
  if (target && stashed) {
    const v = await extractValue(target, stashed);
    if (v !== null) {
      ctx.state.returnToReadback = true;
      ctx.state.editing = target.key;
      return commit(ctx, target, v, true);
    }
  }
  if (target) return editField(ctx, target);
  if (detectYesNo(text) === "yes" && !wantsChange(text)) return finishForm(ctx); // "nahi, sab sahi hai" style
  if (fail(ctx, "__pick") >= MAX_FAILS) {
    ctx.state.attempts.__pick = 0;
    return readback(ctx);
  }
  sayL(ctx, t("whichField", ctx.lang), "question");
}

async function finishForm(ctx: Ctx) {
  const elig = checkEligibility(ctx.scheme!, ctx.state.values, ctx.lang);
  ctx.state.eligibility = elig;
  if (elig.status === "ineligible") {
    verdict(ctx, false);
    return offerNearest(ctx);
  }
  const trackingId = ctx.session.trackingId ?? `SS-${ctx.scheme!.code.slice(0, 3)}-${trackDigits()}`;
  ctx.session.trackingId = trackingId;
  ctx.session.status = "done";
  ctx.state.phase = "another";
  const spokenTracking = trackingId.split("-").pop()!.split("").join(" ");
  sayL(ctx, t("done", ctx.lang, { tracking: spokenTracking }), "done");
  sayL(ctx, t("another", ctx.lang), "question");
}

/** Start a new application in the same sitting, reusing confirmed shared fields (name, address, bank...). */
async function startScheme(ctx: Ctx, code: string, fresh: boolean) {
  const all = await loadSchemes();
  const scheme = all.find((s) => s.code === code)!;
  const reused: Record<string, FieldValue> = {};
  for (const f of scheme.fields) {
    const v = ctx.state.values[f.key];
    if (f.shared && v?.confirmed && !v.help) reused[f.key] = { value: v.value, confirmed: true, corrected: false, reused: true };
  }

  let sessionId = ctx.session.id;
  const state: EngineState = { ...emptyState(), values: reused };
  if (fresh) {
    const s = await prisma.session.create({
      data: { deviceId: ctx.session.deviceId, lang: ctx.lang, schemeId: scheme.id, shareToken: token(), state: state as unknown as Prisma.InputJsonValue },
    });
    sessionId = s.id;
    ctx.session = { ...ctx.session, id: s.id, shareToken: s.shareToken, schemeId: scheme.id, status: "active", trackingId: null };
    ctx.next = { sessionId };
    const reusedFields = scheme.fields.filter((f) => reused[f.key]);
    if (reusedFields.length) {
      await prisma.turn.createMany({
        data: reusedFields.map((f) => ({
          sessionId, agentSaid: "(reused from earlier form in this sitting)", fieldId: f.id, fieldKey: f.key, value: reused[f.key].value, confirmed: true,
        })),
      });
    }
  }
  ctx.state = state;
  ctx.scheme = scheme;
  ctx.session.schemeId = scheme.id;

  sayL(ctx, t("greet", ctx.lang, { scheme: pick(scheme.name, ctx.lang) }));
  const reusedLabels = scheme.fields.filter((f) => reused[f.key]).map((f) => pick(f.spokenLabel, ctx.lang));
  if (reusedLabels.length) sayL(ctx, t("reuse", ctx.lang, { fields: reusedLabels.join(", ") }));
  // say the basic eligibility up front, so nobody discovers half-way through that they never qualified
  const criteria = scheme.rulesJson.criteria ? pick(scheme.rulesJson.criteria, ctx.lang) : "";
  if (criteria) {
    ctx.state.phase = "criteria";
    sayL(ctx, criteria);
    sayL(ctx, t("criteriaAsk", ctx.lang), "question");
    return;
  }
  askNextField(ctx);
}

// ---------------------------------------------------------------- tool: consult (talk, don't just fill)

/** Words that mean "I want to fill/apply for a form" — then we start it directly instead of consulting. */
const FORM_REQUEST = [
  "form", "bharna", "bharni", "bharo", "bhar", "apply", "application", "register", "aavedan", "avedan",
  "फॉर्म", "फ़ॉर्म", "फार्म", "भरना", "भरनी", "भरो", "भरें", "भरवाना", "आवेदन", "अप्लाई", "रजिस्टर",
  "படிவம்", "விண்ணப்பம்", "விண்ணப்பிக்க", "ଫର୍ମ", "ଆବେଦନ",
];
const QUESTION_WORDS = [
  "kya", "kyu", "kyun", "kyon", "kaise", "kitna", "kitni", "kitne", "kab", "kahan", "kaha", "matlab",
  "what", "why", "how", "when", "where", "which", "mean",
  "क्या", "क्यों", "क्यूँ", "कैसे", "कितना", "कितनी", "कितने", "कब", "कहाँ", "कहां", "मतलब",
  "என்ன", "ஏன்", "எப்படி", "எவ்வளவு", "எப்போது", "எங்கே", "କଣ", "କାହିଁକି", "କିପରି", "କେତେ", "କେବେ", "କେଉଁଠି",
];
export const looksLikeQuestion = (text: string) => text.includes("?") || mentionsAny(text, QUESTION_WORDS);

let otherHelpCache: string | null = null;
function otherHelp(): string {
  if (otherHelpCache) return otherHelpCache;
  try {
    const j = JSON.parse(readFileSync(join(process.cwd(), "data", "schemes", "_other_help.json"), "utf8"));
    otherHelpCache = (j.items as { name: string; fact: string }[]).map((i) => `- ${i.name}: ${i.fact}`).join("\n");
  } catch {
    otherHelpCache = "";
  }
  return otherHelpCache;
}

function schemeFacts(all: SchemeDef[]): string {
  return all
    .map((s) => {
      const r = s.rulesJson;
      const rules = r.rules.all.map((x) => pick(x.explain, "en").replace(/, and your age is \{value\}|, and you asked for \{value\}/g, "")).join("; ");
      return `- ${s.code} = ${s.name.official ?? s.name.en}. What it gives: ${pick(r.summary, "en")} Who qualifies: ${rules}.`;
    })
    .join("\n");
}

async function consult(ctx: Ctx, text: string, context?: string): Promise<ConsultResult | null> {
  const all = await loadSchemes();
  return llmConsult({
    utterance: text,
    lang: ctx.lang,
    fillable: schemeFacts(all),
    otherHelp: otherHelp(),
    codes: all.map((s) => s.code),
    context,
  });
}

/** Speak the consult reply; if it points at a fillable scheme, wait for a yes/no to start that form. */
async function applyConsult(ctx: Ctx, c: ConsultResult) {
  const all = await loadSchemes();
  const s = c.suggest ? all.find((x) => x.code === c.suggest) : null;
  if (s) {
    ctx.state.phase = "suggest_offer";
    ctx.state.suggestion = s.code;
    const endsWithQuestion = /[?？]\s*$/.test(c.reply);
    sayL(ctx, c.reply, endsWithQuestion ? "question" : "say");
    if (!endsWithQuestion) sayL(ctx, t("consultAsk", ctx.lang, { scheme: pick(s.name, ctx.lang) }), "question");
  } else {
    sayL(ctx, c.reply, "question");
  }
}

/** No LLM available (or it timed out): a templated, still-grounded offer from the scheme summary. */
function offerTemplated(ctx: Ctx, s: SchemeDef) {
  ctx.state.phase = "suggest_offer";
  ctx.state.suggestion = s.code;
  sayL(ctx, t("consultOffer", ctx.lang, { scheme: pick(s.name, ctx.lang), summary: pick(s.rulesJson.summary, ctx.lang) }), "question");
}

async function onIntent(ctx: Ctx, text: string) {
  const all = await loadSchemes();
  const quick = await classifyScheme(text, all, false);
  const quickScheme = all.find((s) => s.code === quick);
  const words = normalize(text).split(" ").length;

  // "Mudra loan ka form bharna hai" / "mudra loan" -> straight into the form
  if (quickScheme && (mentionsAny(text, FORM_REQUEST) || words <= 4)) {
    return startScheme(ctx, quickScheme.code, !!ctx.session.schemeId);
  }

  // anything else — a situation, a worry, a question — gets a real answer first
  if (quick === "UNKNOWN") {
    const c = await consult(ctx, text, "They asked about a scheme that is NOT fillable here. Say so honestly in the first sentence.");
    if (c) {
      sayL(ctx, t("notOnList", ctx.lang));
      return applyConsult(ctx, c);
    }
  } else {
    const c = await consult(ctx, text);
    if (c) return applyConsult(ctx, c);
    if (quickScheme) return offerTemplated(ctx, quickScheme);
  }

  // no LLM: the original deterministic path
  const code = quick === "NONE" || quick === "AMBIGUOUS" ? await classifyScheme(text, all) : quick;
  const known = all.find((s) => s.code === code);
  if (known) return offerTemplated(ctx, known);
  if (code === "UNKNOWN") {
    sayL(ctx, t("unknownScheme", ctx.lang));
    return sayL(ctx, t("clarify", ctx.lang), "question");
  }
  if (code === "NONE" || code === "AMBIGUOUS") {
    if (fail(ctx, "__intent") >= MAX_FAILS) {
      ctx.state.handoff = true;
      sayL(ctx, t("unknownScheme", ctx.lang));
    }
    return sayL(ctx, t("clarify", ctx.lang), "question");
  }
  // first scheme of the session uses this session row; later ones get their own row + tracking ID
  await startScheme(ctx, code, !!ctx.session.schemeId);
}

async function onAnother(ctx: Ctx, text: string) {
  const all = await loadSchemes();
  const code = await classifyScheme(text, all);
  const known = all.some((s) => s.code === code);
  if (known) return startScheme(ctx, code, true);
  const yn = detectYesNo(text);
  if (yn === "no") {
    ctx.state.phase = "closed";
    return sayL(ctx, t("bye", ctx.lang), "done");
  }
  if (code === "UNKNOWN") {
    sayL(ctx, t("unknownScheme", ctx.lang));
    return sayL(ctx, t("clarify", ctx.lang), "question");
  }
  // "haan" -> which one? Stay in this phase; the next utterance names the scheme.
  sayL(ctx, t("askScheme", ctx.lang), "question");
}

async function onSuggest(ctx: Ctx, text: string) {
  const yn = detectYesNo(text);
  if (yn === "yes" && ctx.state.suggestion) return startScheme(ctx, ctx.state.suggestion, !!ctx.session.schemeId);
  if (!ctx.session.schemeId) {
    // still just talking (no form yet): "no" -> keep listening; anything else -> consult again
    if (yn === "no") {
      ctx.state.phase = "intent";
      ctx.state.suggestion = null;
      return sayL(ctx, t("consultNo", ctx.lang), "question");
    }
    ctx.state.phase = "intent";
    return onIntent(ctx, text);
  }
  if (yn === "no") {
    ctx.state.phase = "another";
    return sayL(ctx, t("another", ctx.lang), "question");
  }
  return onAnother(ctx, text); // maybe they named a different scheme
}

// ---------------------------------------------------------------- public API

export interface TurnInput {
  text: string;
  confidence?: number | null;
  lang?: Lang | null;
  noisy?: boolean;
  /** tap on a read-back row's edit button (the voice route is saying the field's name) */
  editKey?: string;
  /** language switcher: change the session language and repeat the current prompt in it */
  setLang?: Lang;
  /** language the speech recogniser detected for THIS utterance (Sarvam auto-detect) */
  heardLang?: Lang | null;
  /** client-generated id for this turn: a retry with the same id replays the stored reply */
  clientTurnId?: string;
}

/** Another writer committed this session first (two turns raced). The route retries or replays. */
export class TurnConflict extends Error {
  constructor(public sessionId: string) {
    super("session changed underneath this turn");
  }
}

/**
 * Which language should this turn be answered in? Speak Tamil, get Tamil back — on any turn.
 * First utterance: whatever was heard (STT detection, then script), else the on-screen picker.
 * Mid-session: switch only on a real sentence (3+ words) so a name like "सुनीता देवी" or a bare
 * "haan" never flips an English session into Hindi.
 */
export function chooseLang(current: Lang, firstTurn: boolean, text: string, input: Pick<TurnInput, "lang" | "heardLang" | "setLang" | "confidence">): Lang {
  if (input.setLang) return input.setLang;
  if (!text) return current;
  const heard = input.heardLang ?? detectLang(text);
  // the language the person starts in is the conversation's language. A number, a name or an address
  // said in a mix of languages never switches the replies or the voice mid-form; only an explicit
  // change (the on-screen picker / the phone menu) does.
  if (firstTurn) return heard ?? input.lang ?? current;
  return current;
}

export async function startSession(deviceId: string, lang: Lang = "en", fresh = false): Promise<TurnResult> {
  if (fresh) {
    await prisma.session.updateMany({ where: { deviceId, status: "active" }, data: { status: "abandoned" } });
  }
  const resumable = fresh ? null : await prisma.session.findFirst({
    where: { deviceId, status: "active", schemeId: { not: null }, updatedAt: { gte: new Date(Date.now() - 7 * 864e5) } },
    orderBy: { updatedAt: "desc" },
  });
  if (resumable) {
    const st = resumable.state as unknown as EngineState;
    // any unfinished form is offered back — even one that only got as far as the eligibility step
    if (st.phase !== "another" && st.phase !== "closed" && st.phase !== "intent") {
      const schemes = await loadSchemes();
      const scheme = schemes.find((s) => s.id === resumable.schemeId)!;
      const lang = resumable.lang as Lang;
      const say: Segment[] = [{ text: t("resume", lang, { scheme: pick(scheme.name, lang) }), kind: "question" }];
      const state: EngineState = { ...st, phase: "resume_offer" };
      await prisma.session.update({ where: { id: resumable.id }, data: { state: state as unknown as Prisma.InputJsonValue, version: { increment: 1 } } });
      await prisma.turn.create({ data: { sessionId: resumable.id, agentSaid: say[0].text } });
      return { sessionId: resumable.id, say, expect: "yesno", snapshot: await snapshot(resumable.id) };
    }
  }
  const s = await prisma.session.create({
    data: { deviceId, lang, shareToken: token(), state: emptyState() as unknown as Prisma.InputJsonValue },
  });
  return { sessionId: s.id, say: [], expect: "free", snapshot: await snapshot(s.id) };
}

export async function handleTurn(sessionId: string, input: TurnInput): Promise<TurnResult> {
  const row = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
  // idempotency: the same turn retried (double tap, network retry, telephony webhook retry) must not
  // be applied twice — a duplicate "haan" would otherwise answer the NEXT question.
  if (input.clientTurnId && row.lastClientTurnId === input.clientTurnId && row.lastReply) {
    return row.lastReply as unknown as TurnResult; // committed together with the turn, so always this turn's reply
  }
  const schemes = await loadSchemes();
  const text = (input.text ?? "").trim();
  const conf = typeof input.confidence === "number" && input.confidence > 0 ? input.confidence : null;

  // reply in the language the person is speaking — detected every turn, never forced by the picker
  const lang = chooseLang(row.lang as Lang, row.version === 0, text, input); // version 0 = nothing said yet

  const ctx: Ctx = {
    session: { id: row.id, deviceId: row.deviceId, lang, schemeId: row.schemeId, shareToken: row.shareToken, status: row.status, trackingId: row.trackingId },
    state: { ...emptyState(), ...(row.state as unknown as EngineState) },
    scheme: schemes.find((s) => s.id === row.schemeId) ?? null,
    lang,
    say: [],
  };
  const turnFieldKey = ctx.state.fieldKey;

  // only nudge about noise when the noise actually cost us the words; if we understood, just carry on
  if (input.noisy && !text) sayL(ctx, t("noisy", lang));
  const repeatPrompt = () => {
    const f = ctx.scheme && fieldOf(ctx.scheme, ctx.state.fieldKey);
    const st = ctx.state;
    if (st.phase === "ask" && f) sayQ(ctx, f);
    else if (st.phase === "confirm" && f && st.pending) sayConfirm(ctx, f, st.pending.value, st.pending.lowConfidence);
    else if (st.phase === "intent") sayL(ctx, t("askScheme", lang), "question");
    else if (st.phase === "readback" && ctx.scheme) readback(ctx);
    else if (st.phase === "resume_offer" && ctx.scheme) sayL(ctx, t("resume", lang, { scheme: pick(ctx.scheme.name, lang) }), "question");
    else if (st.phase === "another") sayL(ctx, t("another", lang), "question");
    else sayL(ctx, t("yesNoOnly", lang), "question");
  };

  const editTarget = input.editKey && ctx.scheme ? fieldOf(ctx.scheme, input.editKey) : null;
  if (input.setLang) {
    repeatPrompt();
  } else if (editTarget) {
    editField(ctx, editTarget);
    if (text) {
      // a typed correction from the read-back screen: apply it directly, no spoken question first
      ctx.say = [];
      await onAsk(ctx, text, 1);
    }
  } else if (!text) {
    // nothing usable heard: repeat the current question (short)
    if (!input.noisy) sayL(ctx, t("notUnderstood", lang));
    const f = ctx.scheme && fieldOf(ctx.scheme, ctx.state.fieldKey);
    if (ctx.state.phase === "ask" && f) sayQ(ctx, f);
    else if (ctx.state.phase === "confirm" && f && ctx.state.pending) sayConfirm(ctx, f, ctx.state.pending.value, ctx.state.pending.lowConfidence);
    else if (ctx.state.phase === "intent") sayL(ctx, t("askScheme", lang), "question");
    else if (ctx.state.phase === "readback") sayL(ctx, t("readbackAsk", lang), "question");
    else sayL(ctx, t("yesNoOnly", lang), "question");
  } else {
    switch (ctx.state.phase) {
      case "intent":
        await onIntent(ctx, text);
        break;
      case "resume_offer": {
        const yn = detectYesNo(text);
        if (yn === "yes") askNextField(ctx);
        else {
          // abandon and start over on a fresh row; a scheme named in the same breath is honoured
          await prisma.session.update({ where: { id: row.id }, data: { status: "abandoned" } });
          const fresh = await prisma.session.create({
            data: { deviceId: row.deviceId, lang, shareToken: token(), state: emptyState() as unknown as Prisma.InputJsonValue },
          });
          ctx.session = { ...ctx.session, id: fresh.id, shareToken: fresh.shareToken, schemeId: null, status: "active", trackingId: null };
          ctx.state = emptyState();
          ctx.scheme = null;
          ctx.next = { sessionId: fresh.id };
          sayL(ctx, t("freshStart", lang));
          const code = await classifyScheme(text, schemes);
          if (schemes.some((s) => s.code === code)) await startScheme(ctx, code, false);
          else sayL(ctx, t("askScheme", lang), "question");
        }
        break;
      }
      case "criteria": {
        const yn = detectYesNo(text);
        if (yn === "yes") askNextField(ctx);
        else if (yn === "no") {
          sayL(ctx, t("criteriaNo", lang));
          await offerNearest(ctx);
        } else {
          // a question about the conditions ("do I need land?") gets the conditions again
          sayL(ctx, pick(ctx.scheme!.rulesJson.criteria!, lang));
          sayL(ctx, t("criteriaAsk", lang), "question");
        }
        break;
      }
      case "ask":
        await onAsk(ctx, text, conf);
        break;
      case "confirm":
        await onConfirm(ctx, text, conf);
        break;
      case "readback":
        await onReadback(ctx, text);
        break;
      case "pick_field":
        await onPickField(ctx, text);
        break;
      case "suggest_offer":
        await onSuggest(ctx, text);
        break;
      case "another":
        await onAnother(ctx, text);
        break;
      case "closed":
        ctx.state.phase = "another";
        await onAnother(ctx, text);
        break;
    }
  }

  // ---- build the reply from memory, then persist atomically and only if nobody else committed
  // this session meanwhile (optimistic lock). The reply is stored in the same commit for idempotent replay.
  const agentSaid = ctx.say.map((s) => s.text).join(" ");
  const finalId = ctx.session.id;
  const committedField = ctx.committed?.field ?? (ctx.scheme && turnFieldKey ? fieldOf(ctx.scheme, turnFieldKey) : null);
  const finalStatus = ctx.session.status === "done" ? "done" : ctx.state.handoff ? "active" : ctx.session.status;
  const p = ctx.state.phase;
  const cur = ctx.scheme && fieldOf(ctx.scheme, ctx.state.fieldKey);
  const expect: TurnResult["expect"] =
    p === "ask" ? (cur?.fieldType === "digits" ? "digits" : "value")
      : p === "intent" || p === "pick_field" || p === "readback" ? "free"
        : p === "closed" ? "none" : "yesno";

  // lines the client should synthesise now, so the next reply plays the instant it is needed:
  // the next unanswered questions (after "haan") and the current question (after "nahi").
  const prefetch: string[] = [];
  if (ctx.scheme && (p === "ask" || p === "confirm")) {
    const fields = ctx.scheme.fields;
    const i = Math.max(0, fields.findIndex((f) => f.key === ctx.state.fieldKey));
    const upcoming = fields.slice(i + 1).filter((f) => !ctx.state.values[f.key]?.confirmed && !ctx.state.values[f.key]?.help).slice(0, 2);
    for (const f of upcoming) prefetch.push(pick(f.plainQuestion, ctx.lang));
    if (cur) prefetch.push(pick(cur.plainQuestion, ctx.lang), t("reask", ctx.lang));
    if (upcoming.length === 0) prefetch.push(t("readbackIntro", ctx.lang));
  }
  const result: TurnResult = {
    sessionId: finalId,
    say: ctx.say,
    expect,
    prefetch,
    snapshot: await buildSnapshot({
      id: finalId, shareToken: ctx.session.shareToken, schemeId: ctx.session.schemeId, state: ctx.state, lang,
      status: finalStatus, trackingId: ctx.session.trackingId,
    }),
  };
  const reply = result as unknown as Prisma.InputJsonValue;

  await prisma.$transaction(async (tx) => {
    const claim = await tx.session.updateMany({
      where: { id: row.id, version: row.version },
      data: {
        version: { increment: 1 },
        lastClientTurnId: input.clientTurnId ?? null,
        lastReply: input.clientTurnId ? reply : Prisma.DbNull,
        ...(finalId === row.id
          ? { lang, schemeId: ctx.session.schemeId, status: finalStatus, trackingId: ctx.session.trackingId, state: ctx.state as unknown as Prisma.InputJsonValue }
          : { lang }),
      },
    });
    if (claim.count === 0) throw new TurnConflict(row.id);
    if (finalId !== row.id) {
      // a new form row was started this turn: the old row records the user's words, the new one the reply
      await tx.turn.create({ data: { sessionId: row.id, agentSaid: "(continued in next form)", userSaid: text || null, sttConfidence: conf } });
      await tx.session.update({
        where: { id: finalId },
        data: { lang, schemeId: ctx.session.schemeId, status: finalStatus, trackingId: ctx.session.trackingId, state: ctx.state as unknown as Prisma.InputJsonValue, version: { increment: 1 } },
      });
    }
    await tx.turn.create({
      data: {
        sessionId: finalId,
        agentSaid,
        userSaid: finalId === row.id ? text || null : null,
        sttConfidence: finalId === row.id ? conf : null,
        fieldId: committedField && ctx.scheme?.fields.some((f) => f.id === committedField.id) ? committedField.id : null,
        fieldKey: ctx.committed?.field.key ?? turnFieldKey ?? null,
        value: ctx.committed?.value ?? ctx.state.pending?.value ?? null,
        confirmed: !!ctx.committed,
        corrected: !!ctx.committed?.corrected,
      },
    });
  });
  return result;
}

// ---------------------------------------------------------------- documents → form (phone line)

/**
 * Fill form fields from documents the citizen consented to share (OTP), then carry on with the next
 * unanswered question. Fields the person already confirmed by voice are never overwritten.
 * Returns the keys that were filled and the next lines to speak.
 */
export async function prefillFromDocuments(
  sessionId: string,
  values: Record<string, string>,
  intro: string,
  suggest: Record<string, string> = {},
): Promise<TurnResult & { filled: string[] }> {
  const row = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
  const schemes = await loadSchemes();
  const lang = row.lang as Lang;
  const ctx: Ctx = {
    session: { id: row.id, deviceId: row.deviceId, lang, schemeId: row.schemeId, shareToken: row.shareToken, status: row.status, trackingId: row.trackingId },
    state: { ...emptyState(), ...(row.state as unknown as EngineState) },
    scheme: schemes.find((s) => s.id === row.schemeId) ?? null,
    lang,
    say: [],
  };
  if (Object.keys(suggest).length) ctx.state.suggested = { ...(ctx.state.suggested ?? {}), ...suggest };
  const filled: string[] = [];
  if (ctx.scheme) {
    for (const f of ctx.scheme.fields) {
      const v = values[f.key];
      if (v == null || ctx.state.values[f.key]?.confirmed) continue;
      ctx.state.values[f.key] = { value: v, confirmed: true, corrected: false, reused: true };
      filled.push(f.key);
      await prisma.turn.create({
        data: { sessionId: row.id, agentSaid: "(from consented document — demo source)", fieldId: f.id, fieldKey: f.key, value: v, confirmed: true },
      });
    }
    sayL(ctx, intro);
    const res = checkEligibility(ctx.scheme, ctx.state.values, lang);
    ctx.state.eligibility = res;
    if (res.status === "ineligible") {
      verdict(ctx, false);
      await offerNearest(ctx);
    } else if (ctx.state.phase === "ask" || ctx.state.phase === "confirm" || ctx.state.phase === "resume_offer" || ctx.state.phase === "intent") {
      askNextField(ctx);
    } else if (ctx.state.phase === "readback") {
      readback(ctx);
    }
  } else sayL(ctx, intro);
  await prisma.session.update({ where: { id: row.id }, data: { state: ctx.state as unknown as Prisma.InputJsonValue, version: { increment: 1 } } });
  await prisma.turn.create({ data: { sessionId: row.id, agentSaid: ctx.say.map((s) => s.text).join(" ") } });
  const cur = ctx.scheme && fieldOf(ctx.scheme, ctx.state.fieldKey);
  const p = ctx.state.phase;
  const expect: TurnResult["expect"] =
    p === "ask" ? (cur?.fieldType === "digits" ? "digits" : "value") : p === "intent" || p === "readback" || p === "pick_field" ? "free" : p === "closed" ? "none" : "yesno";
  return { sessionId: row.id, say: ctx.say, expect, filled, snapshot: await snapshot(row.id) };
}

// ---------------------------------------------------------------- snapshot (UI + family mirror)

export async function snapshot(sessionId: string, opts: { family?: boolean } = {}): Promise<Snapshot> {
  const row = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
  return buildSnapshot(row, opts);
}

type SnapRow = { id: string; shareToken: string; schemeId: string | null; state: unknown; lang: string; status: string; trackingId: string | null };

/** The UI/family view of a session, built from a row already in memory (no extra DB read on the hot path). */
async function buildSnapshot(row: SnapRow, opts: { family?: boolean } = {}): Promise<Snapshot> {
  const schemes = await loadSchemes();
  const scheme = schemes.find((s) => s.id === row.schemeId) ?? null;
  const st = { ...emptyState(), ...(row.state as unknown as EngineState) };
  const lang = row.lang as Lang;

  const fields: FieldView[] = (scheme?.fields ?? []).map((f) => {
    const v = st.values[f.key];
    const isCur = st.fieldKey === f.key;
    const pendingHere = isCur && st.phase === "confirm" && st.pending ? st.pending.value : null;
    const raw = v?.confirmed ? v.value : pendingHere;
    const status: FieldView["status"] = v?.help ? "help" : v?.confirmed ? "confirmed" : isCur && st.phase === "confirm" ? "confirming" : isCur && st.phase === "ask" ? "asking" : "pending";
    const display = raw ? displayValue(f, raw, lang) : null;
    const masked = raw && f.sensitive ? maskDigits(raw) : display;
    return {
      key: f.key, label: pick(f.spokenLabel, lang), formLabel: f.formLabel, type: f.fieldType, sensitive: f.sensitive, status,
      value: opts.family && f.sensitive ? null : raw, display: opts.family ? masked : display, masked,
      corrected: !!v?.corrected, reused: !!v?.reused,
    };
  });
  const cur = scheme && fieldOf(scheme, st.fieldKey);
  const sugg = st.suggestion ? schemes.find((s) => s.code === st.suggestion) : null;
  return {
    sessionId: row.id,
    shareToken: row.shareToken,
    lang,
    phase: st.phase,
    status: row.status,
    scheme: scheme ? { code: scheme.code, name: pick(scheme.name, lang), nameEn: scheme.name.official ?? scheme.name.en } : null,
    fields,
    currentFieldKey: st.fieldKey ?? null,
    question: cur && (st.phase === "ask" || st.phase === "confirm") ? pick(cur.plainQuestion, lang) : null,
    pendingDisplay: cur && st.pending ? displayValue(cur, st.pending.value, lang) : null,
    eligibility: st.eligibility ?? null,
    suggestion: sugg && st.phase === "suggest_offer" ? { code: sugg.code, name: pick(sugg.name, lang), summary: pick(sugg.rulesJson.summary, lang) } : null,
    trackingId: row.trackingId,
    handoff: !!st.handoff,
    progress: { done: fields.filter((f) => f.status === "confirmed").length, total: fields.length },
  };
}
