/**
 * Rule-based understanding of messy, code-mixed Indian speech.
 * Works on meaning, not language purity: Devanagari, Tamil, Odia and romanised words are all
 * understood in any session language. The optional LLM extractor (llm.ts) only runs when this fails.
 */
import type { Lang } from "./i18n";

// ---------- normalisation ----------

const NATIVE_DIGITS: Record<string, string> = {};
["०१२३४५६७८९", "௦௧௨௩௪௫௬௭௮௯", "୦୧୨୩୪୫୬୭୮୯", "০১২৩৪৫৬৭৮৯"].forEach((set) =>
  [...set].forEach((ch, i) => (NATIVE_DIGITS[ch] = String(i))),
);

export function normalize(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[०-९௦-௯୦-୯০-৯]/g, (c) => NATIVE_DIGITS[c] ?? c)
    .replace(/[₹]/g, " ")
    .replace(/(\d),(?=\d)/g, "$1") // 3,00,000 -> 300000
    .replace(/[।॥|,!?;:"“”'‘’()\-–—]/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function tokens(text: string): string[] {
  return normalize(text).split(" ").filter(Boolean);
}

// ---------- language detection ----------

export function detectLang(text: string): Lang | null {
  let deva = 0, tamil = 0, odia = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x0900 && c <= 0x097f) deva++;
    else if (c >= 0x0b80 && c <= 0x0bff) tamil++;
    else if (c >= 0x0b00 && c <= 0x0b7f) odia++;
  }
  const max = Math.max(deva, tamil, odia);
  if (max === 0) return null; // romanised — caller keeps its default (Hinglish -> hi)
  return max === tamil ? "ta" : max === odia ? "od" : "hi";
}

// ---------- numbers spoken as words ----------

const HI_1_100 =
  "एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानबे बानबे तिरानबे चौरानबे पंचानबे छियानबे सत्तानबे अट्ठानबे निन्यानबे".split(" ");

const WORD_NUM: Record<string, number> = {};
HI_1_100.forEach((w, i) => (WORD_NUM[w] = i + 1));
Object.assign(WORD_NUM, {
  // Devanagari spelling variants
  पांच: 5, छः: 6, छै: 6, छे: 6, नव: 9, पन्द्रह: 15, सत्तरह: 17, उन्निस: 19, पचीस: 25, चालिस: 40, पचहत्तर: 75,
  // romanised Hindi / Bhojpuri
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, pach: 5, chhah: 6, chhe: 6, che: 6, chah: 6,
  saat: 7, sat: 7, aath: 8, aat: 8, nau: 9, das: 10, gyarah: 11, barah: 12, baarah: 12, terah: 13, chaudah: 14,
  pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, bis: 20, pachchis: 25, pachis: 25, pachees: 25,
  tees: 30, tis: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, saath: 60, sath: 60, sattar: 70, assi: 80,
  nabbe: 90, bavan: 52, baawan: 52, pachpan: 55, saathi: 60,
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Tamil
  ஒன்று: 1, ஒரு: 1, இரண்டு: 2, ரெண்டு: 2, மூன்று: 3, நான்கு: 4, நாலு: 4, ஐந்து: 5, அஞ்சு: 5, ஆறு: 6, ஏழு: 7,
  எட்டு: 8, ஒன்பது: 9, பத்து: 10, இருபது: 20, முப்பது: 30, நாற்பது: 40, ஐம்பது: 50, அறுபது: 60, எழுபது: 70,
  எண்பது: 80, தொண்ணூறு: 90,
  // Odia
  ଏକ: 1, ଗୋଟିଏ: 1, ଦୁଇ: 2, ତିନି: 3, ଚାରି: 4, ପାଞ୍ଚ: 5, ଛଅ: 6, ସାତ: 7, ଆଠ: 8, ନଅ: 9, ଦଶ: 10, କୋଡ଼ିଏ: 20,
  ତିରିଶ: 30, ଚାଳିଶ: 40, ପଚାଶ: 50, ଷାଠିଏ: 60, ସତୁରୀ: 70, ଅଶୀ: 80, ନବେ: 90,
});

const MULTIPLIER: Record<string, number> = {
  sau: 100, hundred: 100, सौ: 100, நூறு: 100, ଶହ: 100,
  hazaar: 1e3, hazar: 1e3, hajar: 1e3, thousand: 1e3, हज़ार: 1e3, हजार: 1e3, ஆயிரம்: 1e3, ହଜାର: 1e3,
  lakh: 1e5, lac: 1e5, lakhs: 1e5, laakh: 1e5, लाख: 1e5, லட்சம்: 1e5, இலட்சம்: 1e5, லட்சத்து: 1e5, ଲକ୍ଷ: 1e5,
  crore: 1e7, karod: 1e7, करोड़: 1e7, करोड: 1e7, கோடி: 1e7, କୋଟି: 1e7,
  million: 1e6,
};

/** fractional prefixes: dedh = 1.5x, dhai = 2.5x, sawa = +0.25, saadhe = +0.5, paune = -0.25 */
const FRACTION: Record<string, { mul?: number; add?: number }> = {
  dedh: { mul: 1.5 }, डेढ़: { mul: 1.5 }, डेढ: { mul: 1.5 },
  dhai: { mul: 2.5 }, adhai: { mul: 2.5 }, ढाई: { mul: 2.5 }, अढ़ाई: { mul: 2.5 },
  sawa: { add: 0.25 }, सवा: { add: 0.25 },
  saadhe: { add: 0.5 }, sadhe: { add: 0.5 }, साढ़े: { add: 0.5 }, साढे: { add: 0.5 },
  paune: { add: -0.25 }, पौने: { add: -0.25 },
  aadha: { mul: 0.5 }, आधा: { mul: 0.5 },
};

/** "do lakh pachas hazaar" -> 250000, "3.5 लाख" -> 350000, "साढ़े तीन लाख" -> 350000, "52" -> 52 */
export function parseNumber(text: string): number | null {
  const toks = tokens(text);
  let total = 0;
  let current = 0;
  let seen = false;
  let pendingFrac: { mul?: number; add?: number } | null = null;

  const applyFrac = (n: number) => {
    if (!pendingFrac) return n;
    const f = pendingFrac;
    pendingFrac = null;
    return f.mul !== undefined ? n * f.mul : n + (f.add ?? 0);
  };

  for (const tok of toks) {
    // "3lakh", "50k"
    const glued = tok.match(/^(\d+(?:\.\d+)?)(k|lakh|lac|cr|crore|हज़ार|हजार|लाख|करोड़)$/);
    if (glued) {
      const mult = glued[2] === "k" ? 1e3 : glued[2] === "cr" ? 1e7 : MULTIPLIER[glued[2]];
      total += applyFrac(parseFloat(glued[1])) * mult;
      seen = true;
      continue;
    }
    if (/^\d+(\.\d+)?$/.test(tok)) {
      current += parseFloat(tok);
      seen = true;
      continue;
    }
    if (FRACTION[tok]) {
      pendingFrac = FRACTION[tok];
      seen = true;
      continue;
    }
    if (WORD_NUM[tok] !== undefined) {
      current += WORD_NUM[tok];
      seen = true;
      continue;
    }
    if (MULTIPLIER[tok] !== undefined) {
      const m = MULTIPLIER[tok];
      if (m === 100) {
        current = applyFrac(current || 1) * 100;
      } else {
        total += applyFrac(current || 1) * m;
        current = 0;
      }
      seen = true;
    }
  }
  if (!seen) return null;
  if (pendingFrac) {
    const f: { mul?: number; add?: number } = pendingFrac;
    // "dedh" / "dhai" on their own are 1.5 / 2.5
    current = f.mul !== undefined && current === 0 ? f.mul : applyFrac(current);
  }
  const n = total + current;
  return Math.round(n * 100) / 100;
}

// ---------- digit-by-digit capture (account / mobile / aadhaar) ----------

const DIGIT_WORD: Record<string, string> = {
  zero: "0", shunya: "0", sunya: "0", sifar: "0", oh: "0", शून्य: "0", जीरो: "0", ज़ीरो: "0", सिफ़र: "0", பூஜ்ஜியம்: "0", சைபர்: "0", ଶୂନ: "0", ଶୂନ୍ୟ: "0",
  one: "1", ek: "1", एक: "1", ஒன்று: "1", ஒண்ணு: "1", ଏକ: "1",
  two: "2", do: "2", दो: "2", இரண்டு: "2", ரெண்டு: "2", ଦୁଇ: "2",
  three: "3", teen: "3", tin: "3", तीन: "3", மூன்று: "3", ତିନି: "3",
  four: "4", char: "4", chaar: "4", चार: "4", நான்கு: "4", நாலு: "4", ଚାରି: "4",
  five: "5", paanch: "5", panch: "5", पाँच: "5", पांच: "5", ஐந்து: "5", அஞ்சு: "5", ପାଞ୍ଚ: "5",
  six: "6", chhah: "6", chhe: "6", che: "6", छह: "6", छः: "6", छै: "6", छे: "6", ஆறு: "6", ଛଅ: "6",
  seven: "7", saat: "7", sat: "7", सात: "7", ஏழு: "7", ସାତ: "7",
  eight: "8", aath: "8", आठ: "8", எட்டு: "8", ଆଠ: "8",
  nine: "9", nau: "9", नौ: "9", ஒன்பது: "9", ନଅ: "9",
  // English number words as Indic speech recognisers write them ("नाइन एट सेवन…", "நைன்…")
  वन: "1", टू: "2", थ्री: "3", फोर: "4", फ़ोर: "4", फाइव: "5", फ़ाइव: "5", सिक्स: "6", सेवन: "7", एट: "8", एइट: "8", नाइन: "9",
  ஜீரோ: "0", ஒன்: "1", டூ: "2", த்ரீ: "3", ஃபோர்: "4", ஃபைவ்: "5", சிக்ஸ்: "6", செவன்: "7", எய்ட்: "8", நைன்: "9",
};
const REPEAT: Record<string, number> = {
  double: 2, dabal: 2, डबल: 2, டபுள்: 2, ଡବଲ: 2, triple: 3, tripal: 3, ट्रिपल: 3, ட்ரிபிள்: 3, ଟ୍ରିପଲ: 3,
};

export function parseDigits(text: string): string {
  let out = "";
  let repeat = 1;
  for (const tok of tokens(text)) {
    if (REPEAT[tok]) {
      repeat = REPEAT[tok];
      continue;
    }
    let d = "";
    if (/^\d+$/.test(tok)) d = tok;
    else if (DIGIT_WORD[tok]) d = DIGIT_WORD[tok];
    if (d) {
      out += repeat > 1 && d.length === 1 ? d.repeat(repeat) : d;
      repeat = 1;
    }
  }
  return out;
}

// ---------- yes / no / correction / navigation ----------

const YES = new Set([
  "haan", "han", "ha", "haa", "haanji", "hanji", "ji", "jee", "sahi", "theek", "thik", "bilkul", "correct", "yes", "yeah",
  "right", "ok", "okay", "achha", "accha", "chalo", "chaliye", "hau",
  "हाँ", "हां", "हा", "हाँजी", "जी", "सही", "ठीक", "बिल्कुल", "बिलकुल", "अच्छा", "चलिए", "चलो", "हओ", "हौ", "ओके",
  "ஆம்", "ஆமாம்", "ஆமா", "சரி", "ஓகே", "சரிதான்", "ஆம",
  "ହଁ", "ହଁ", "ହ", "ଠିକ୍", "ଠିକ", "ଆଜ୍ଞା", "ଆଜ୍ଞାହଁ", "ହେଉ",
]);
const NO = new Set([
  "nahi", "nahin", "nai", "na", "naa", "galat", "no", "nope", "wrong", "mat", "nhi",
  "नहीं", "नही", "ना", "न", "गलत", "ग़लत", "मत", "नाहीं",
  "இல்லை", "இல்ல", "தவறு", "வேண்டாம்", "இல்லே",
  "ନାହିଁ", "ନାହିଁ", "ନା", "ଭୁଲ୍", "ଭୁଲ", "ନାଇଁ",
]);

export type YesNo = "yes" | "no" | null;

/** "no" wins over "yes" so "sahi nahi hai" is a no. */
export function detectYesNo(text: string): YesNo {
  const toks = tokens(text);
  if (toks.some((t) => NO.has(t))) return "no";
  if (toks.some((t) => YES.has(t))) return "yes";
  return null;
}

const BACK_WORDS = ["peeche", "piche", "pichla", "pichhla", "pehle", "previous", "back", "पीछे", "पिछला", "पिछले", "पहले वाला", "பின்னால்", "முந்தைய", "ପଛ", "ଆଗ ପ୍ରଶ୍ନ"];
const CHANGE_WORDS = ["badlo", "badal", "badalna", "change", "sudharo", "galat", "बदलो", "बदल", "बदलना", "बदलिए", "सुधारो", "गलत", "ग़लत", "மாற்று", "மாத்து", "மாற்ற", "தவறு", "ବଦଳାନ୍ତୁ", "ବଦଳ", "ଭୁଲ"];
const STOP_WORDS = ["ruko", "ruk", "stop", "रुको", "रुकिए", "நிறுத்து", "ରୁହ"];

export function mentionsAny(text: string, words: string[]): boolean {
  const n = " " + normalize(text) + " ";
  return words.some((w) => n.includes(" " + w.toLowerCase() + " ") || (w.includes(" ") && n.includes(w.toLowerCase())));
}
export const wantsBack = (text: string) => mentionsAny(text, BACK_WORDS);
export const wantsChange = (text: string) => mentionsAny(text, CHANGE_WORDS);
export const wantsStop = (text: string) => mentionsAny(text, STOP_WORDS);

/** Which field (by alias) the user is pointing at, e.g. "umar galat hai" -> age. Longest alias wins. */
export function matchFieldAlias<T extends { key: string; aliases: string[] }>(text: string, fields: T[]): T | null {
  const n = " " + normalize(text) + " ";
  let best: { f: T; len: number } | null = null;
  for (const f of fields) {
    for (const a of f.aliases) {
      const al = a.toLowerCase();
      if (n.includes(" " + al + " ") || (/[^\x00-\x7f]/.test(al) && n.includes(al))) {
        if (!best || al.length > best.len) best = { f, len: al.length };
      }
    }
  }
  return best?.f ?? null;
}

// ---------- free-text cleanup ("mera naam Sunita Devi hai" -> "Sunita Devi") ----------

const FILLER = new Set([
  "mera", "meri", "mere", "hamar", "hamaar", "hamra", "humara", "hamara", "naam", "nam", "hai", "he", "h", "hain", "ji", "sir",
  "madam", "toh", "to", "ka", "ki", "ke", "main", "mai", "hum", "ham", "is", "my", "name", "i", "am", "its", "it's", "the",
  "मेरा", "मेरी", "मेरे", "हमार", "हमरा", "हमारा", "हमारी", "नाम", "है", "हैं", "जी", "तो", "मैं", "मै", "हम", "का", "की", "के", "बा", "हवे", "ह",
  "என்", "என்னுடைய", "பெயர்", "ஆகும்", "நான்", "என்னோட",
  "ମୋର", "ମୋ", "ନାମ", "ଅଟେ", "ମୁଁ", "ଆମର",
  "uh", "umm", "hmm", "अं", "हम्म", "अच्छा", "achha", "accha",
]);

export function cleanText(text: string): string {
  const words = text.normalize("NFC").replace(/[।॥|"“”]/g, " ").replace(/\s+/g, " ").trim().split(" ");
  let s = 0, e = words.length;
  const isFiller = (w: string) => FILLER.has(w.toLowerCase().replace(/[.,!?]/g, ""));
  while (s < e && isFiller(words[s])) s++;
  while (e > s && isFiller(words[e - 1])) e--;
  const out = words.slice(s, e).join(" ").replace(/[.,!?]+$/g, "").trim();
  // Title-case romanised words for names/places
  return out.replace(/\b([a-z])([a-z]*)/g, (_, a: string, b: string) => a.toUpperCase() + b);
}

// ---------- intent ----------

export const SCHEME_FORM_WORDS = ["yojana", "form", "scheme", "card", "योजना", "फॉर्म", "फ़ॉर्म", "फार्म", "कार्ड", "திட்டம்", "படிவம்", "ଯୋଜନା", "ଫର୍ମ", "ପେନସନ"];

export function scoreKeywords(text: string, keywords: string[]): number {
  const n = " " + normalize(text) + " ";
  let score = 0;
  for (const k of keywords) {
    const kl = k.toLowerCase();
    if (n.includes(" " + kl + " ")) score += 2;
    else if (/[^\x00-\x7f]/.test(kl) && kl.length > 2 && n.includes(kl)) score += 1; // Indic agglutination ("கடன்" in "கடனுக்கு")
  }
  return score;
}

// ---------------------------------------------------------------- amounts: ranges + per-period → yearly

const PERIODS: { re: RegExp; per: "day" | "week" | "month" | "year"; mul: number }[] = [
  { re: /\b(per\s*day|a\s*day|daily|every\s*day|roz|rozana|roj|rojana|din\s*(ka|ki|ke|me|mein|mai)?|pratidin)\b|रोज़|रोज|रोज़ाना|रोजाना|प्रतिदिन|दिन\s*(का|की|के|में)|ஒரு\s*நாளைக்கு|தினமும்|ଦିନକୁ|ପ୍ରତିଦିନ/i, per: "day", mul: 365 },
  { re: /\b(per\s*week|a\s*week|weekly|hafta|hafte|haftey|saptah)\b|हफ़्ते|हफ्ते|हफ़्ता|हफ्ता|सप्ताह|வாரத்திற்கு|வாரம்|ସପ୍ତାହ/i, per: "week", mul: 52 },
  { re: /\b(per\s*month|a\s*month|monthly|mahina|mahine|mahinay|mahena)\b|महीने|महीना|मासिक|மாதம்|மாதத்திற்கு|ମାସ/i, per: "month", mul: 12 },
  { re: /\b(per\s*year|a\s*year|yearly|annually|saal|sal|varsh|baras)\b|साल|सालाना|वर्ष|ஆண்டுக்கு|வருடம்|ବର୍ଷ/i, per: "year", mul: 1 },
];

export interface Amount {
  value: number;
  per: "day" | "week" | "month" | "year" | null; // period the person spoke in (null = not said)
  range: boolean; // they gave a range; value is its upper bound
}

/**
 * "20k per day" → 73,00,000 a year (when `annual`); "2 se 3 lakh" / "20-30k" / "2 ya 3 lakh" → upper bound.
 * Returns null when no number is heard.
 */
export function parseAmount(text: string, annual: boolean): Amount | null {
  const t = text.replace(/(\d)\s*[-–—]\s*(\d)/g, "$1 to $2");
  const parts = t.split(/\s+(?:to|se|से|ya|या|or|and|aur|और|tak|तक|முதல்|அல்லது|ରୁ|କିମ୍ବା)\s+/i).filter((x) => /\S/.test(x));
  const values = parts.map((p) => parseNumber(p)).filter((v): v is number => v !== null && v > 0);
  if (!values.length) return null;
  let value = Math.max(...values);
  const range = values.length > 1;
  // "2 se 3 lakh": the multiplier is only on the last part — the max already carries it
  const found = PERIODS.find((p) => p.re.test(text));
  const per = found ? found.per : null;
  if (annual && found) value *= found.mul;
  return { value: Math.round(value), per, range };
}
