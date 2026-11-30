import { generateForm } from "@/lib/pdf";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** Accepts the session id or its share token (so a family member / bank mitra can open the PDF). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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
