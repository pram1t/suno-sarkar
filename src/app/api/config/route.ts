import { NextResponse } from "next/server";
import { sarvamEnabled } from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    sarvam: sarvamEnabled(),
    confidenceThreshold: Number(process.env.STT_CONFIDENCE_THRESHOLD ?? 0.85),
    helpline: process.env.TWILIO_NUMBER || null, // the phone line for people without a smartphone
  });
}
