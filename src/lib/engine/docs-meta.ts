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
