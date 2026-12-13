import type { L10n, Lang } from "./i18n";

export type FieldType = "text" | "number" | "currency" | "yesno" | "digits" | "enum" | "year";

export interface EnumOption {
  value: string;
  pdf?: string;
  words: string[];
  label: L10n;
}

export interface FieldDef {
  id: string;
  key: string;
  order: number;
  formLabel: string;
  plainQuestion: L10n;
  spokenLabel: L10n;
  fieldType: FieldType;
  options: EnumOption[] | null;
  config: { min: number | null; max: number | null; unit: L10n | null } | null;
  aliases: string[];
  sensitive: boolean;
  shared: boolean;
  minDigits: number | null;
  maxDigits: number | null;
}

export interface Rule {
  id: string;
  field: string;
  op: "eq" | "neq" | "gte" | "lte" | "between" | "in" | "not_contains_any";
  value: unknown;
  explain: L10n;
  suggest?: string;
}

export interface RulesJson {
  rules: { all: Rule[] };
  categories: { field: string; bands: { name: string; max: number }[] } | null;
  benefit: L10n | null;
  summary: L10n | null;
  /** plain-language eligibility, spoken BEFORE the form starts */
  criteria?: L10n | null;
  source: string;
}

export interface SchemeDef {
  id: string;
  code: string;
  name: L10n & { official?: string };
  keywords: string[];
  rulesJson: RulesJson;
  formTemplateUrl: string;
  requiredFields: string[];
  fields: FieldDef[];
}

export interface FieldValue {
  value: string; // canonical: numbers as plain digits, yesno as "yes"/"no", enum as option value
  confirmed: boolean;
  corrected: boolean;
  help?: boolean; // handed off to a human helper after repeated failures
  reused?: boolean; // carried over from an earlier form in the same sitting
}

export type Phase =
  | "intent" // waiting for "which form?"
  | "criteria" // told the basic eligibility; waiting for "yes, that's me — start"
  | "resume_offer" // "aage chalein?"
  | "ask" // asked a field question, waiting for value
  | "confirm" // read value back, waiting for yes/no (or a corrected value)
  | "suggest_offer" // ineligible; offered nearest scheme
  | "readback" // whole form read; waiting for "sab sahi" or a field name
  | "pick_field" // "kaunsa badalna hai?"
  | "another" // done; "koi aur form?"
  | "closed";

export interface EngineState {
  phase: Phase;
  fieldKey?: string;
  pending?: { value: string; lowConfidence: boolean; corrected: boolean };
  attempts: Record<string, number>;
  values: Record<string, FieldValue>;
  /** after editing a field from the read-back, go back to the read-back */
  returnToReadback?: boolean;
  suggestion?: string | null;
  eligibility?: EligibilityResult | null;
  handoff?: boolean;
  /** field being re-asked after a correction/edit; its next confirmed value is flagged for read-back emphasis */
  editing?: string;
  /** values from consented documents that must be confirmed as still current (e.g. address) when reached */
  suggested?: Record<string, string>;
  /** a corrected value said during the read-back before naming the section ("no, it's 5 lakh") */
  stashed?: string;
}

export interface EligibilityResult {
  status: "eligible" | "ineligible" | "pending";
  failed: { ruleId: string; field: string; explain: string; suggest?: string }[];
  passed: string[];
  category?: string | null;
  benefit?: string | null;
}

export type SegmentKind = "say" | "question" | "verdict" | "readback" | "done";

export interface Segment {
  text: string;
  kind: SegmentKind;
  fieldKey?: string;
}

export interface FieldView {
  key: string;
  label: string; // spoken label in session language
  formLabel: string;
  type: FieldType;
  sensitive: boolean;
  status: "pending" | "asking" | "confirming" | "confirmed" | "help";
  value: string | null;
  display: string | null; // human-readable in session language
  masked: string | null; // for family view / mirror when sensitive
  corrected: boolean;
  reused: boolean;
}

export interface Snapshot {
  sessionId: string;
  shareToken: string;
  lang: Lang;
  phase: Phase;
  status: string;
  scheme: { code: string; name: string; nameEn: string } | null;
  fields: FieldView[];
  currentFieldKey: string | null;
  question: string | null;
  pendingDisplay: string | null;
  eligibility: EligibilityResult | null;
  suggestion: { code: string; name: string; summary: string } | null;
  trackingId: string | null;
  handoff: boolean;
  progress: { done: number; total: number };
}

export interface TurnResult {
  sessionId: string;
  say: Segment[];
  expect: "yesno" | "value" | "digits" | "free" | "none";
  /** lines worth synthesising ahead of time (next questions), so replies play with no gap */
  prefetch?: string[];
  snapshot: Snapshot;
  /** signed TTS urls keyed "<lang>|<text>" for every line the client may speak (added by the API routes) */
  audio?: Record<string, string>;
}
