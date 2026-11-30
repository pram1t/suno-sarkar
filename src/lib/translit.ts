/**
 * Minimal rule-based romanisation (Devanagari / Tamil / Odia -> Latin) so the PDF can be filled in
 * English like official forms. Sarvam's transliterate API replaces this when a key is configured.
 */
type Table = { cons: Record<string, string>; vow: Record<string, string>; mat: Record<string, string>; virama: string; nukta?: string; finalSchwa: boolean };

const DEVA: Table = {
  cons: { क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h", क़: "q", ख़: "kh", ग़: "g", ज़: "z", ड़: "r", ढ़: "rh", फ़: "f" },
  vow: { अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o" },
  mat: { "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ं": "n", "ँ": "n", "ः": "h" },
  virama: "्",
  nukta: "़",
  finalSchwa: false,
};
const ODIA: Table = {
  cons: { କ: "k", ଖ: "kh", ଗ: "g", ଘ: "gh", ଙ: "n", ଚ: "ch", ଛ: "chh", ଜ: "j", ଝ: "jh", ଞ: "n", ଟ: "t", ଠ: "th", ଡ: "d", ଢ: "dh", ଣ: "n", ତ: "t", ଥ: "th", ଦ: "d", ଧ: "dh", ନ: "n", ପ: "p", ଫ: "ph", ବ: "b", ଭ: "bh", ମ: "m", ଯ: "j", ୟ: "y", ର: "r", ଲ: "l", ଳ: "l", ଵ: "w", ୱ: "w", ଶ: "s", ଷ: "s", ସ: "s", ହ: "h", ଡ଼: "r", ଢ଼: "rh" },
  vow: { ଅ: "a", ଆ: "a", ଇ: "i", ଈ: "i", ଉ: "u", ଊ: "u", ଋ: "ru", ଏ: "e", ଐ: "ai", ଓ: "o", ଔ: "au" },
  mat: { "ା": "a", "ି": "i", "ୀ": "i", "ୁ": "u", "ୂ": "u", "ୃ": "ru", "େ": "e", "ୈ": "ai", "ୋ": "o", "ୌ": "au", "ଂ": "n", "ଁ": "n", "ଃ": "h" },
  virama: "୍",
  nukta: "଼",
  finalSchwa: false,
};
const TAMIL: Table = {
  cons: { க: "k", ங: "ng", ச: "s", ஞ: "nj", ட: "t", ண: "n", த: "th", ந: "n", ப: "p", ம: "m", ய: "y", ர: "r", ல: "l", வ: "v", ழ: "zh", ள: "l", ற: "r", ன: "n", ஜ: "j", ஷ: "sh", ஸ: "s", ஹ: "h" },
  vow: { அ: "a", ஆ: "aa", இ: "i", ஈ: "ee", உ: "u", ஊ: "oo", எ: "e", ஏ: "e", ஐ: "ai", ஒ: "o", ஓ: "o", ஔ: "au" },
  mat: { "ா": "a", "ி": "i", "ீ": "ee", "ு": "u", "ூ": "oo", "ெ": "e", "ே": "e", "ை": "ai", "ொ": "o", "ோ": "o", "ௌ": "au", "ஂ": "m" },
  virama: "்",
  finalSchwa: true,
};

const NUKTA_MAP: Record<string, string> = { k: "q", kh: "kh", g: "g", j: "z", d: "r", dh: "rh", ph: "f" };

function romanizeWord(word: string, tb: Table): string {
  const chars = [...word];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (tb.cons[c] !== undefined) {
      let r = tb.cons[c];
      let j = i + 1;
      if (tb.nukta && chars[j] === tb.nukta) {
        r = NUKTA_MAP[r] ?? r;
        j++;
      }
      const nx = chars[j];
      if (nx === tb.virama) {
        out += r;
        i = j;
      } else if (nx !== undefined && tb.mat[nx] !== undefined) {
        // anusvara/visarga directly after consonant keep inherent a
        out += r + (["ं", "ँ", "ः", "ଂ", "ଁ", "ଃ", "ஂ"].includes(nx) ? "a" : "") + tb.mat[nx];
        i = j;
      } else {
        const isLast = j >= chars.length;
        out += r + (isLast && !tb.finalSchwa && out.length > 0 ? "" : "a");
        i = j - 1;
      }
    } else if (tb.vow[c] !== undefined) out += tb.vow[c];
    else if (tb.mat[c] !== undefined) out += tb.mat[c];
    else if (c === tb.nukta || c === tb.virama) continue;
    else out += c;
  }
  return out;
}

export function romanize(text: string): string {
  return text
    .normalize("NFC")
    .split(/(\s+)/)
    .map((w) => {
      if (/[ऀ-ॿ]/.test(w)) return romanizeWord(w, DEVA);
      if (/[଀-୿]/.test(w)) return romanizeWord(w, ODIA);
      if (/[஀-௿]/.test(w)) return romanizeWord(w, TAMIL);
      return w;
    })
    .join("")
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}
