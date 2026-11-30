import { pick, t, type Lang } from "./i18n";
import type { FieldDef } from "./types";

/** 350000 -> "3 लाख 50 हज़ार रुपये" (digits + Indian units; TTS reads digits naturally in each language). */
export function formatRupees(n: number, lang: Lang, withCurrency = true): string {
  const parts: string[] = [];
  let rest = Math.round(n);
  const crore = Math.floor(rest / 1e7); rest %= 1e7;
  const lakh = Math.floor(rest / 1e5); rest %= 1e5;
  const thousand = Math.floor(rest / 1e3); rest %= 1e3;
  if (crore) parts.push(`${crore} ${t("crore", lang)}`);
  if (lakh) parts.push(`${lakh} ${t("lakh", lang)}`);
  if (thousand) parts.push(`${thousand} ${t("thousand", lang)}`);
  if (rest || parts.length === 0) parts.push(String(rest));
  return parts.join(" ") + (withCurrency ? ` ${t("rupees", lang)}` : "");
}

/** Indian digit grouping for the PDF: 350000 -> "3,50,000" */
export function indianNumber(n: number): string {
  return Math.round(n).toLocaleString("en-IN");
}

/** Group digits for read-back: "123456789012" -> "1234 5678 9012" */
export function groupDigits(d: string, size = 4): string {
  if (d.length === 10) return `${d.slice(0, 5)} ${d.slice(5)}`; // mobile: 5-5
  return d.replace(new RegExp(`(\\d{${size}})(?=\\d)`, "g"), "$1 ");
}

/** For TTS: digits spaced individually, groups separated by commas -> "1 2 3 4, 5 6 7 8" */
export function speakDigits(d: string): string {
  return groupDigits(d).split(" ").map((g) => g.split("").join(" ")).join(", ");
}

export function maskDigits(d: string): string {
  if (d.length <= 4) return d;
  return "•".repeat(d.length - 4).replace(/(.{4})/g, "$1 ").trim() + " " + d.slice(-4);
}

export function displayValue(field: FieldDef, value: string, lang: Lang): string {
  switch (field.fieldType) {
    case "currency":
      return formatRupees(Number(value), lang);
    case "number":
    case "year": {
      const unit = field.config?.unit ? pick(field.config.unit, lang) : "";
      return unit ? `${value} ${unit}` : value;
    }
    case "yesno":
      return t(value === "yes" ? "yes" : "no", lang);
    case "enum": {
      const o = field.options?.find((x) => x.value === value);
      return o ? pick(o.label, lang) : value;
    }
    case "digits":
      return groupDigits(value);
    default:
      return value;
  }
}

/** What the agent says aloud for a value (digits spelled out one by one). */
export function spokenValue(field: FieldDef, value: string, lang: Lang): string {
  if (field.fieldType === "digits") return speakDigits(value);
  return displayValue(field, value, lang);
}

export function pdfValue(field: FieldDef, value: string): string {
  switch (field.fieldType) {
    case "currency":
      return `Rs. ${indianNumber(Number(value))}`;
    case "yesno":
      return value === "yes" ? "Yes" : "No";
    case "enum":
      return field.options?.find((x) => x.value === value)?.pdf ?? value;
    case "digits":
      return groupDigits(value);
    default:
      return value;
  }
}
