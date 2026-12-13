/**
 * Fake Exotel call against the bridge: start → keypad "1" (Hindi) → a spoken sentence (real Sarvam TTS
 * audio streamed as 8 kHz PCM, the way Exotel streams a caller) → prints what the agent says.
 *   npx tsx bridge/test-exotel.ts [ws://localhost:8090] [+91XXXXXXXXXX]
 */
import { readFileSync } from "node:fs";
import { WebSocket } from "ws";

for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
}
const URL_ = process.argv[2] ?? "ws://localhost:8090";
const FROM = process.argv[3] ?? "0" + String(Date.now()).slice(-10);

async function say8k(text: string): Promise<Buffer> {
  const r = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY ?? "", "content-type": "application/json" },
    body: JSON.stringify({ text, target_language_code: "hi-IN", model: "bulbul:v3", speaker: "aditya", speech_sample_rate: 8000, output_audio_codec: "wav" }),
  });
  const j = (await r.json()) as { audios: string[] };
  return Buffer.from(j.audios[0], "base64").subarray(44);
}

const ws = new WebSocket(URL_);
let agentAudioMs = 0;
let lastMark = "";
const waitQuiet = () =>
  new Promise<void>((res) => {
    let last = agentAudioMs;
    const t = setInterval(() => {
      if (agentAudioMs === last && lastMark) {
        clearInterval(t);
        res();
      }
      last = agentAudioMs;
    }, 1500);
  });

ws.on("message", (raw) => {
  const m = JSON.parse(String(raw));
  if (m.event === "media") agentAudioMs += (Buffer.from(m.media.payload, "base64").length / 2 / 8000) * 1000;
  if (m.event === "mark") {
    lastMark = m.mark.name;
    // echo the mark like Exotel does once the audio has played (sped up for the test)
    setTimeout(() => ws.send(JSON.stringify({ event: "mark", stream_sid: "MZtest", mark: { name: m.mark.name } })), 300);
  }
});

ws.on("open", async () => {
  const stream = (pcm: Buffer) => {
    for (let o = 0; o < pcm.length; o += 320) ws.send(JSON.stringify({ event: "media", stream_sid: "MZtest", media: { payload: pcm.subarray(o, o + 320).toString("base64") } }));
  };
  const silence = (ms: number) => stream(Buffer.alloc(Math.round((ms / 1000) * 8000) * 2));
  ws.send(JSON.stringify({ event: "connected" }));
  ws.send(JSON.stringify({ event: "start", stream_sid: "MZtest", start: { stream_sid: "MZtest", call_sid: "EXtest" + Date.now(), from: FROM, to: "09556083155", media_format: { encoding: "raw/slin", sample_rate: "8000" } } }));
  await waitQuiet();
  console.log("menu played:", Math.round(agentAudioMs), "ms of audio");
  ws.send(JSON.stringify({ event: "dtmf", stream_sid: "MZtest", dtmf: { digit: "1" } }));
  lastMark = "";
  await waitQuiet();
  console.log("greeting played, total", Math.round(agentAudioMs), "ms");
  lastMark = "";
  silence(600);
  stream(await say8k("मुझे अपनी दुकान के लिए लोन चाहिए"));
  silence(1800);
  await waitQuiet();
  console.log("reply played, total", Math.round(agentAudioMs), "ms");
  ws.close();
  process.exit(0);
});
