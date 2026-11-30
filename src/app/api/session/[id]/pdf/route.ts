import { generateForm } from "@/lib/pdf";
import { prisma } from "@/lib/db";
import { restoreCarry } from "@/lib/carry";

export const runtime = "nodejs";

/** Accepts the session id or its share token (so a family member / bank mitra can open the PDF). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pdfFor(id);
}

/** Same, but the app sends its session carry, so it works on whichever serverless instance answers. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  if (body?.carry) await restoreCarry(body.carry, id).catch((e) => console.error("carry restore failed", e));
  return pdfFor(id);
}

async function pdfFor(id: string) {
  const s = await prisma.session.findFirst({ where: { OR: [{ id }, { shareToken: id }] } });
  if (!s) return new Response("not found", { status: 404 });
  const bytes = await generateForm(s.id);
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${s.trackingId ?? "suno-sarkar-draft"}.pdf"`,
      "cache-control": "no-store",
    },
  });
}
