/**
 * Document fetch (DEMO SOURCE). Each scheme declares which documents it needs; only those are fetched,
 * and only the fields the form needs are taken from them (data minimisation).
 *
 * Production path: a DigiLocker "requester" integration (citizen consents, documents come straight
 * from the issuing department). Here the records are synthetic and deterministic per phone number, and
 * every row is stored with demo=true. Aadhaar is reduced to its last 4 digits before storage.
 */
import { createHash } from "node:crypto";
import { prisma } from "../db";
import type { Lang } from "../engine/i18n";

type DocType = "aadhaar" | "bank_passbook" | "land_record" | "death_certificate" | "ration_card";

export const DOC_NAME: Record<DocType, Record<Lang, string>> = {
  aadhaar: { en: "Aadhaar", hi: "आधार", ta: "ஆதார்", od: "ଆଧାର" },
  bank_passbook: { en: "bank passbook", hi: "बैंक पासबुक", ta: "வங்கி பாஸ்புக்", od: "ବ୍ୟାଙ୍କ ପାସବୁକ" },
  land_record: { en: "land record", hi: "ज़मीन का रिकॉर्ड", ta: "நில பதிவு", od: "ଜମି ରେକର୍ଡ" },
  death_certificate: { en: "husband's death certificate", hi: "पति का मृत्यु प्रमाण पत्र", ta: "கணவரின் இறப்புச் சான்றிதழ்", od: "ସ୍ୱାମୀଙ୍କ ମୃତ୍ୟୁ ପ୍ରମାଣପତ୍ର" },
  ration_card: { en: "ration card", hi: "राशन कार्ड", ta: "ரேஷன் கார்டு", od: "ରାସନ କାର୍ଡ" },
};

/** documents each scheme needs (also printed as the "carry these" checklist) */
export const SCHEME_DOCS: Record<string, DocType[]> = {
  MUDRA: ["aadhaar", "bank_passbook"],
  PM_KISAN: ["aadhaar", "land_record", "bank_passbook"],
  WIDOW_PENSION: ["aadhaar", "death_certificate", "ration_card", "bank_passbook"],
};

const VILLAGES: Record<Lang, string[]> = {
  hi: ["Gram Sundarpur, Tehsil Phulpur, Prayagraj, Uttar Pradesh", "Gram Rampur, Block Soro, Balasore, Odisha", "Gram Belwa, Block Barhaj, Deoria, Uttar Pradesh"],
  en: ["Gram Rampur, Block Soro, Balasore, Odisha", "Gram Sundarpur, Tehsil Phulpur, Prayagraj, Uttar Pradesh"],
  ta: ["Kodur village, Madurantakam Taluk, Chengalpattu, Tamil Nadu", "Melur village, Madurai, Tamil Nadu"],
  od: ["Gram Belda, Block Remuna, Balasore, Odisha", "Gram Rampur, Block Soro, Balasore, Odisha"],
};
const BANKS = ["State Bank of India", "Bank of Baroda", "Punjab National Bank", "Indian Bank"];
const HUSBANDS = ["Ram Prasad", "Suresh Kumar", "Bhagaban Das", "Murugan"];

/** deterministic pseudo-random digits from the phone number (same caller → same demo record) */
function seq(phone: string, salt: string, n: number): string {
  let out = "";
  let h = createHash("sha256").update(phone + salt).digest("hex");
  while (out.length < n) {
    out += h.replace(/\D/g, "");
    h = createHash("sha256").update(h).digest("hex");
  }
  return out.slice(0, n);
}
const pickOf = <T,>(arr: T[], phone: string, salt: string) => arr[Number(seq(phone, salt, 4)) % arr.length];

interface FetchResult {
  docs: DocType[];
  values: Record<string, string>; // form field key -> value
}

/** Fetch the scheme's required documents for this caller and map them onto form fields. */
export async function fetchDocuments(sessionId: string, schemeCode: string, phone: string, nameSaid: string | undefined, lang: Lang): Promise<FetchResult> {
  const docs = SCHEME_DOCS[schemeCode] ?? ["aadhaar", "bank_passbook"];
  const values: Record<string, string> = {};
  const age = 28 + (Number(seq(phone, "age", 2)) % 35);
  const local = phone.replace(/^\+91/, "").replace(/\D/g, "").slice(-10);
  if (local.length === 10) values.mobile = local; // the number they are calling from

  for (const d of docs) {
    let data: Record<string, string> = {};
    if (d === "aadhaar") {
      const aadhaar = "9" + seq(phone, "uid", 11);
      data = { name: nameSaid ?? "", age: String(age), gender: schemeCode === "WIDOW_PENSION" ? "female" : "male", address: pickOf(VILLAGES[lang], phone, "v"), aadhaar_last4: aadhaar.slice(-4) };
      Object.assign(values, { age: data.age, address: data.address, gender: data.gender, aadhaar });
    } else if (d === "bank_passbook") {
      data = { bank_name: pickOf(BANKS, phone, "b"), account_last4: seq(phone, "acct", 11).slice(-4), ifsc: "SBIN0" + seq(phone, "ifsc", 6) };
      Object.assign(values, { bank_name: data.bank_name, bank_account: "3" + seq(phone, "acct", 10) });
    } else if (d === "land_record") {
      const acres = (1 + (Number(seq(phone, "land", 2)) % 4)).toString();
      data = { khata_no: seq(phone, "khata", 5), plot_no: seq(phone, "plot", 3), area_acres: acres };
      Object.assign(values, { owns_land: "yes", land_area: acres });
    } else if (d === "death_certificate") {
      data = { deceased: pickOf(HUSBANDS, phone, "h"), registration_no: "DC/" + seq(phone, "dc", 8) };
      Object.assign(values, { is_widow: "yes", husband_name: data.deceased });
    } else if (d === "ration_card") {
      data = { card_type: "BPL", card_no: seq(phone, "rc", 10) };
      Object.assign(values, { bpl_card: "yes" });
    }
    await prisma.fetchedDocument.create({ data: { sessionId, docType: d, issuer: "DEMO (DigiLocker integration planned)", data } });
  }
  return { docs, values };
}

export function docList(docs: DocType[] | string[], lang: Lang): string {
  const names = (docs as DocType[]).map((d) => DOC_NAME[d]?.[lang] ?? d);
  const and = { en: "and", hi: "और", ta: "மற்றும்", od: "ଏବଂ" }[lang];
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}` : names.join("");
}
