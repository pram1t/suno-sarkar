"use client";
/**
 * Demo phone inbox: shows the SMS the helpline sends (OTP, confirmation) as they would appear on the
 * caller's phone. Real delivery goes through Twilio; this screen lets judges see them on the big screen
 * even where Indian SMS routes need DLT registration.
 */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/Logo";

interface Msg {
  id: string;
  to: string;
  body: string;
  kind: string;
  status: string;
  error: string | null;
  at: string;
}

const STATUS: Record<string, string> = { sent: "Delivered via Twilio", skipped: "Demo only (Twilio not set)", failed: "Carrier rejected (demo copy)", queued: "Sending…" };

export default function Inbox() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    let alive = true;
    // OTPs live here: the page needs the demo key (?key=…) on a deployed server
    const key = new URLSearchParams(location.search).get("key") ?? "";
    const load = () =>
      fetch(`/api/demo/inbox?key=${encodeURIComponent(key)}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => {
          if (!alive) return;
          setLocked(!!j.locked);
          setMsgs(j.messages ?? []);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 1500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <main className="min-h-dvh bg-[#0f1226] px-4 py-8 text-white">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-5 flex items-center gap-3">
          <LogoMark size={40} />
          <div>
            <div className="text-lg font-bold">Phone inbox</div>
            <div className="text-sm text-white/60">SMS sent by the Suno Sarkar helpline · demo screen</div>
          </div>
        </div>
        <div className="rounded-[2.2rem] border-4 border-white/15 bg-[#171b38] p-4 shadow-2xl">
          <div className="mx-auto mb-4 h-1.5 w-20 rounded-full bg-white/20" />
          {locked && <div className="py-16 text-center text-white/60">🔒 Locked. Open this page with the demo key: /demo/inbox?key=…</div>}
          {!locked && msgs.length === 0 && <div className="py-16 text-center text-white/50">No messages yet. Call the helpline.</div>}
          <ul className="space-y-3">
            <AnimatePresence initial={false}>
              {msgs.map((m) => {
                const otp = m.kind === "otp" ? m.body.match(/\b\d{6}\b/)?.[0] : null;
                return (
                  <motion.li
                    key={m.id}
                    layout
                    initial={{ opacity: 0, y: -16, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className="rounded-2xl bg-white/10 p-3"
                  >
                    <div className="mb-1 flex justify-between text-xs text-white/50">
                      <span>SUNOSK · to {m.to}</span>
                      <span>{new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    {otp && <div className="my-2 text-center font-mono text-4xl font-extrabold tracking-[0.3em] text-[#ffb45e]">{otp}</div>}
                    <div className="text-[15px] leading-snug whitespace-pre-wrap">{m.body}</div>
                    <div className="mt-1.5 text-[11px] text-white/40">{STATUS[m.status] ?? m.status}</div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </div>
      </div>
    </main>
  );
}
