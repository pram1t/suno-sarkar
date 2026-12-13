import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { prefillFromDocuments, snapshot } from "@/lib/engine/orchestrator";
import { DOC_FIELDS, DOC_NAME, SCHEME_DOCS, type DocType } from "@/lib/engine/docs-meta";
import type { Lang } from "@/lib/engine/i18n";
import { fetchDocuments } from "@/lib/phone/documents";
import { issueOtp, verifyOtp } from "@/lib/phone/otp";
import { SMS } from "@/lib/phone/lines";
import { sendSms } from "@/lib/phone/twilio";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { withAudio } from "@/lib/security/tts-sign";

export const runtime = "nodejs";

/**
 * DigiLocker document fetch for the web app (DEMO source; production = DigiLocker requester API).
 *   { action: "docs" }                      → which documents (and which details) this form would take
 *   { action: "start",  mobile }            → OTP to the Aadhaar-linked mobile
 *   { action: "verify", mobile, otp }       → fetch ONLY those documents, prefill the form; the Aadhaar
 *                                             address is read back for confirmation, not filled silently
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await rateLimit(`dl:${clientIp(req)}`, 20, 60))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as { action?: string; mobile?: string; otp?: string };
  const session = await prisma.session.findUnique({ where: { id } });
  if (!session) return NextResponse.json({ error: "session_gone" }, { status: 410 });
  const snap = await snapshot(id);
  const lang = snap.lang as Lang;
  const code = snap.scheme?.code ?? "";
  const docs = (SCHEME_DOCS[code] ?? []) as DocType[];
  const list = docs.map((d) => ({ type: d, name: DOC_NAME[d][lang], fields: DOC_FIELDS[d][lang] }));
  const mobile = String(body.mobile ?? "").replace(/\D/g, "").slice(-10);
  const phone = `+91${mobile}`;

  if (body.action === "docs") return NextResponse.json({ docs: list });

  if (body.action === "start") {
    if (!/^[6-9]\d{9}$/.test(mobile)) return NextResponse.json({ error: "bad_mobile" }, { status: 400 });
    const otp = await issueOtp(phone, `web_doc:${id}`);
    await sendSms(phone, SMS.otp(otp, lang), "otp");
    return NextResponse.json({ ok: true, masked: `•••••${mobile.slice(-5)}`, docs: list });
  }

  if (body.action === "verify") {
    if (!/^[6-9]\d{9}$/.test(mobile)) return NextResponse.json({ error: "bad_mobile" }, { status: 400 });
    const res = await verifyOtp(phone, String(body.otp ?? ""), `web_doc:${id}`);
    if (res !== "ok") return NextResponse.json({ error: `otp_${res}` }, { status: 400 });
    const nameSaid = snap.fields.find((f) => f.key === "name" && f.value)?.value ?? undefined;
    const { values } = await fetchDocuments(id, code, phone, nameSaid, lang);
    const addr = values.address;
    delete values.address;
    const r = await prefillFromDocuments(id, values, "", addr ? { address: addr } : {});
    // what was fetched, for the animation (Aadhaar never shown in full)
    const fetched = await prisma.fetchedDocument.findMany({ where: { sessionId: id }, orderBy: { fetchedAt: "asc" } });
    return NextResponse.json({
      ...withAudio(r),
      filled: r.filled,
      documents: fetched.map((d) => ({ type: d.docType, name: DOC_NAME[d.docType as DocType]?.[lang] ?? d.docType, data: d.data })),
    });
  }
  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
