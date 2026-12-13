import { NextResponse } from "next/server";
import { sarvamEnabled } from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    sarvam: sarvamEnabled(),
    confidenceThreshold: Number(process.env.STT_CONFIDENCE_THRESHOLD ?? 0.85),
    // the number shown/dialled for people without a smartphone (the Indian line); TWILIO_NUMBER stays the SMS sender
    helpline: process.env.HELPLINE_NUMBER || process.env.TWILIO_NUMBER || null,
  });
}
