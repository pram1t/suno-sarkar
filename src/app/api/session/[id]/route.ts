import { NextResponse } from "next/server";
import { snapshot } from "@/lib/engine/orchestrator";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return NextResponse.json(await snapshot(id));
}
