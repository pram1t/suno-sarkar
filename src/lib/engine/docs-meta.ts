/** Which documents each scheme needs, with names in every language. Shared by server and browser. */
import type { Lang } from "./i18n";

export type DocType = "aadhaar" | "bank_passbook" | "land_record" | "death_certificate" | "ration_card";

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

/** the only details taken from each document (said out loud before asking consent) */
export const DOC_FIELDS: Record<DocType, Record<Lang, string>> = {
  aadhaar: { en: "age, gender and address", hi: "उम्र, लिंग और पता", ta: "வயது, பாலினம், முகவரி", od: "ବୟସ, ଲିଙ୍ଗ ଓ ଠିକଣା" },
  bank_passbook: { en: "bank name and account number", hi: "बैंक का नाम और खाता नंबर", ta: "வங்கி பெயர், கணக்கு எண்", od: "ବ୍ୟାଙ୍କ ନାମ ଓ ଖାତା ନମ୍ବର" },
  land_record: { en: "land area", hi: "ज़मीन का रकबा", ta: "நில அளவு", od: "ଜମିର ପରିମାଣ" },
  death_certificate: { en: "your husband's name", hi: "पति का नाम", ta: "கணவரின் பெயர்", od: "ସ୍ୱାମୀଙ୍କ ନାମ" },
  ration_card: { en: "BPL status", hi: "बीपीएल कार्ड की जानकारी", ta: "BPL நிலை", od: "BPL ସ୍ଥିତି" },
};

/** "Aadhaar (age, gender and address), bank passbook (bank name and account number)" */
export function docsWithFields(docs: DocType[], lang: Lang): string {
  return docs.map((d) => `${DOC_NAME[d][lang]} (${DOC_FIELDS[d][lang]})`).join(lang === "en" ? ", " : ", ");
}
