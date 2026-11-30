/**
 * check_eligibility(rules_file): the ONLY place eligibility is decided.
 * Reads the scheme's rules JSON (seeded from data/schemes/*.json). The LLM never decides eligibility.
 * Rules whose field is not yet confirmed are "unknown" — they never fail, so we can check early and
 * stop a doomed application as soon as one decisive answer is in.
 */
import { pick, type Lang } from "./i18n";
import { displayValue } from "./format";
import type { EligibilityResult, FieldValue, Rule, SchemeDef } from "./types";
import { normalize } from "./parse";

type Outcome = "pass" | "fail" | "unknown";

function evalRule(rule: Rule, values: Record<string, FieldValue>): Outcome {
  const v = values[rule.field];
  if (!v || !v.confirmed || v.help) return "unknown";
  const raw = v.value;
  const num = Number(raw);
  switch (rule.op) {
    case "eq":
      return raw === String(rule.value) ? "pass" : "fail";
    case "neq":
      return raw !== String(rule.value) ? "pass" : "fail";
    case "gte":
      return num >= Number(rule.value) ? "pass" : "fail";
    case "lte":
      return num <= Number(rule.value) ? "pass" : "fail";
    case "between": {
      const [lo, hi] = rule.value as [number, number];
      return num >= lo && num <= hi ? "pass" : "fail";
    }
    case "in":
      return (rule.value as string[]).includes(raw) ? "pass" : "fail";
    case "not_contains_any": {
      const n = normalize(raw);
      return (rule.value as string[]).some((w) => n.includes(w.toLowerCase())) ? "fail" : "pass";
    }
  }
}

export function checkEligibility(scheme: SchemeDef, values: Record<string, FieldValue>, lang: Lang): EligibilityResult {
  const failed: EligibilityResult["failed"] = [];
  const passed: string[] = [];
  let unknown = 0;
  for (const rule of scheme.rulesJson.rules.all) {
    const o = evalRule(rule, values);
    if (o === "pass") passed.push(rule.id);
    else if (o === "unknown") unknown++;
    else {
      const field = scheme.fields.find((f) => f.key === rule.field);
      const shown = field ? displayValue(field, values[rule.field].value, lang) : values[rule.field].value;
      failed.push({ ruleId: rule.id, field: rule.field, explain: pick(rule.explain, lang).replace("{value}", shown), suggest: rule.suggest });
    }
  }

  let category: string | null = null;
  const cat = scheme.rulesJson.categories;
  if (cat && values[cat.field]?.confirmed) {
    const amt = Number(values[cat.field].value);
    category = cat.bands.find((b) => amt <= b.max)?.name ?? null;
  }
  const benefit = scheme.rulesJson.benefit ? pick(scheme.rulesJson.benefit, lang).replace("{category}", category ?? "") : null;

  return {
    status: failed.length ? "ineligible" : unknown ? "pending" : "eligible",
    failed,
    passed,
    category,
    benefit,
  };
}

/**
 * Nearest eligible scheme given what we already know. Prefers the failing rule's explicit "suggest",
 * then any other scheme with zero failing rules on the known answers.
 */
export function nearestScheme(
  current: SchemeDef,
  all: SchemeDef[],
  values: Record<string, FieldValue>,
  lang: Lang,
  exclude: string[] = [],
): SchemeDef | null {
  const result = checkEligibility(current, values, lang);
  const candidates = all.filter((s) => s.code !== current.code && !exclude.includes(s.code));
  const ok = (s: SchemeDef) => checkEligibility(s, values, lang).failed.length === 0;
  for (const f of result.failed) {
    const s = candidates.find((c) => c.code === f.suggest);
    if (s && ok(s)) return s;
  }
  return candidates.find(ok) ?? null;
}
