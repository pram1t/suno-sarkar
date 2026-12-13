/**
 * generate_form: renders the application PDF from CONFIRMED turns only.
 * The layout mimics the official form's sections. When an official fillable PDF is dropped into
 * public/templates/<code>.pdf later, swap drawForm() for pdf-lib's form.getTextField(formLabel).setText().
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { SCHEME_DOCS, DOC_NAME } from "./engine/docs-meta";
import { prisma } from "./db";
import { loadSchemes } from "./engine/orchestrator";
import { checkEligibility } from "./engine/eligibility";
import { pdfValue } from "./engine/format";
import type { FieldValue } from "./engine/types";
import type { Lang } from "./engine/i18n";
import { romanize } from "./translit";
import { sarvamTransliterate } from "./sarvam";

const INK = rgb(0.1, 0.12, 0.25);
const MUTED = rgb(0.42, 0.45, 0.55);
const SAFFRON = rgb(0.96, 0.55, 0.13);
const GREEN = rgb(0.07, 0.53, 0.03);
const LINE = rgb(0.78, 0.8, 0.86);

/** pdf-lib standard fonts are WinAnsi only — strip anything else after romanisation. */
const safe = (s: string) =>
  s
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/₹/g, "Rs.")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7e]/g, "")
    .trim();

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = safe(text).split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const cand = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(cand, size) > width && line) {
      lines.push(line);
      line = w;
    } else line = cand;
  }
  if (line) lines.push(line);
  return lines;
}

export async function confirmedValues(sessionId: string): Promise<Record<string, FieldValue>> {
  const turns = await prisma.turn.findMany({ where: { sessionId, confirmed: true }, orderBy: { createdAt: "asc" } });
  const out: Record<string, FieldValue> = {};
  for (const t of turns) if (t.fieldKey && t.value !== null) out[t.fieldKey] = { value: t.value, confirmed: true, corrected: t.corrected || !!out[t.fieldKey]?.corrected };
  return out;
}

export async function generateForm(sessionId: string): Promise<Uint8Array> {
  const session = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
  const scheme = (await loadSchemes()).find((s) => s.id === session.schemeId);
  if (!scheme) throw new Error("session has no scheme");
  const lang = session.lang as Lang;
  const values = await confirmedValues(sessionId);
  const elig = checkEligibility(scheme, values, lang);

  const doc = await PDFDocument.create();
  const title = scheme.name.official ?? scheme.name.en;
  doc.setTitle(`${title} — ${session.trackingId ?? "draft"}`);
  doc.setProducer("Suno Sarkar");
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595, M = 40;
  let y = 842 - M;

  const text = (p: PDFPage, s: string, x: number, yy: number, size = 10, f = font, color = INK) => p.drawText(safe(s), { x, y: yy, size, font: f, color });

  // tricolour rule + header
  page.drawRectangle({ x: 0, y: 842 - 6, width: W / 3, height: 6, color: SAFFRON });
  page.drawRectangle({ x: W / 3, y: 842 - 6, width: W / 3, height: 6, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: (2 * W) / 3, y: 842 - 6, width: W / 3, height: 6, color: GREEN });
  y -= 8;
  for (const l of wrap(title.toUpperCase(), bold, 14, W - 2 * M - 150)) {
    text(page, l, M, y, 14, bold);
    y -= 18;
  }
  text(page, "Application Form  |  Prototype rendering - not an official government document", M, y, 8.5, font, MUTED);

  // tracking box
  page.drawRectangle({ x: W - M - 140, y: 842 - M - 46, width: 140, height: 46, borderColor: INK, borderWidth: 1 });
  text(page, "TRACKING ID", W - M - 132, 842 - M - 14, 7.5, bold, MUTED);
  text(page, session.trackingId ?? "DRAFT", W - M - 132, 842 - M - 30, 12, bold);
  text(page, new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }), W - M - 132, 842 - M - 42, 7.5, font, MUTED);
  y -= 30;

  const section = (title: string) => {
    page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 18, color: rgb(0.93, 0.94, 0.98) });
    text(page, title, M + 6, y + 1, 9.5, bold);
    y -= 24;
  };

  section("SECTION A - APPLICANT DETAILS");
  const labelW = 210;
  let corrected = 0;
  for (const f of scheme.fields) {
    const v = values[f.key];
    let val = "";
    if (v) {
      val = pdfValue(f, v.value);
      if (f.fieldType === "text") val = ((await sarvamTransliterate(v.value, lang)) ?? romanize(v.value)).toUpperCase();
    }
    const mark = v?.corrected ? " *" : "";
    if (v?.corrected) corrected++;
    const lines = wrap(f.formLabel + mark, font, 9, labelW - 10);
    const valLines = val ? wrap(safe(val), bold, 10.5, W - 2 * M - labelW - 12) : [];
    const h = Math.max(lines.length * 11, valLines.length * 13, 13) + 10;
    page.drawLine({ start: { x: M, y: y - h + 12 }, end: { x: W - M, y: y - h + 12 }, color: LINE, thickness: 0.6 });
    lines.forEach((l, i) => text(page, l, M + 4, y - i * 11, 9, font, MUTED));
    if (f.fieldType === "digits" && v) {
      // character boxes like the paper form. Aadhaar is never printed in full (UIDAI): last 4 only,
      // the operator checks the physical card at the counter.
      const d = f.key === "aadhaar" ? "X".repeat(Math.max(0, v.value.length - 4)) + v.value.slice(-4) : v.value;
      const bw = 13;
      for (let i = 0; i < d.length; i++) {
        const bx = M + labelW + i * bw;
        page.drawRectangle({ x: bx, y: y - 4, width: bw - 1, height: 15, borderColor: LINE, borderWidth: 0.8 });
        text(page, d[i], bx + 3.2, y, 10, bold);
      }
    } else if (valLines.length) {
      valLines.forEach((l, i) => text(page, l, M + labelW, y - i * 13, 10.5, bold));
    } else {
      text(page, "[ to be filled by helper ]", M + labelW, y, 9, font, SAFFRON);
    }
    y -= h;
  }

  y -= 6;
  section("SECTION B - ELIGIBILITY (checked against the scheme rules file, not AI memory)");
  const statusText = elig.status === "eligible" ? "ELIGIBLE" : elig.status === "ineligible" ? "NOT ELIGIBLE" : "PENDING - some answers outstanding";
  text(page, `Result: ${statusText}${elig.category ? `   |   Category: ${elig.category}` : ""}`, M + 4, y, 10, bold, elig.status === "eligible" ? GREEN : SAFFRON);
  y -= 14;
  text(page, `Rules passed: ${elig.passed.join(", ") || "-"}`, M + 4, y, 8.5, font, MUTED);
  y -= 22;

  section("SECTION C - DOCUMENTS TO CARRY TO THE BANK / CSC");
  const docs = (SCHEME_DOCS[scheme.code] ?? []).map((d) => DOC_NAME[d].en);
  text(page, docs.map((d) => `[ ] ${d[0].toUpperCase()}${d.slice(1)}`).join("     ") + "     [ ] This form", M + 4, y, 9.5);
  y -= 22;

  section("SECTION D - DECLARATION");
  const decl =
    "I declare that every detail above was read back to me aloud in my own language and that I confirmed each one by voice. " +
    "Nothing in this form was submitted without my confirmation." + (corrected ? " Fields marked * were corrected by me during the session." : "");
  for (const l of wrap(decl, font, 9, W - 2 * M - 8)) {
    text(page, l, M + 4, y, 9);
    y -= 12;
  }
  y -= 14;
  page.drawRectangle({ x: M + 4, y: y - 50, width: 200, height: 56, borderColor: INK, borderWidth: 0.8 });
  text(page, "Signature / Thumb impression of applicant", M + 10, y - 44, 7.5, font, MUTED);
  page.drawRectangle({ x: W - M - 204, y: y - 50, width: 200, height: 56, borderColor: INK, borderWidth: 0.8 });
  text(page, "For office use (Bank / CSC)", W - M - 198, y - 44, 7.5, font, MUTED);
  // operator hand-off: scan to open this application with every field ready to copy
  const base = (process.env.PUBLIC_BASE_URL || "https://sunosarkar.vercel.app").replace(/\/$/, "");
  const qr = await doc.embedPng(await QRCode.toBuffer(`${base}/family/${session.shareToken}`, { margin: 1, width: 240 }));
  page.drawImage(qr, { x: W - M - 58, y: y - 48, width: 52, height: 52 });
  text(page, "Scan: open application", W - M - 198, y - 8, 7.5, bold, INK);
  text(page, "(all fields ready to copy)", W - M - 198, y - 18, 7, font, MUTED);

  // footer
  const foot = `Filled by voice with Suno Sarkar. Language: ${lang.toUpperCase()}. Rules source: ${scheme.rulesJson.source}`;
  let fy = 54;
  for (const l of wrap(foot, font, 6.8, W - 2 * M)) {
    text(page, l, M, fy, 6.8, font, MUTED);
    fy -= 9;
  }
  return doc.save();
}
