import { formParams, publicUrl, validSignature } from "./twilio";
import type { CallEvent } from "./controller";

/** Parse + authenticate a Twilio webhook. Returns null (→ 403) when the signature is wrong. */
export async function readCall(req: Request): Promise<(CallEvent & { silent: boolean }) | null> {
  const params = await formParams(req);
  if (!validSignature(req, params)) return null;
  const url = new URL(publicUrl(req));
  return {
    phone: params.From ?? "",
    callSid: params.CallSid ?? "",
    speech: params.SpeechResult,
    confidence: params.Confidence ? Number(params.Confidence) : undefined,
    digits: params.Digits,
    origin: url.origin,
    silent: url.searchParams.get("silent") === "1",
  };
}
