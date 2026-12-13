"use client";
import { use, useEffect, useState } from "react";
import type { Snapshot } from "@/lib/engine/types";
import { EligibilityCard, FormMirror } from "@/components/ui";
import { Aurora } from "@/components/fx";
import { LogoMark } from "@/components/Logo";

/** Family-assisted mode: a literate relative watches the Form Mirror live, without taking the phone. */
export default function FamilyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    // light polling of a CDN-cached snapshot (scales to any number of viewers per form)
    let alive = true;
    let last = "";
    const load = async () => {
      try {
        const r = await fetch(`/api/family/${token}`);
        if (!alive) return;
        setLive(r.ok);
        if (!r.ok) return;
        const body = await r.text();
        if (body !== last) {
          last = body;
          setSnap(JSON.parse(body));
        }
      } catch {
        if (alive) setLive(false);
      }
    };
    load();
    const t = setInterval(load, 1500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [token]);

  return (
    <div className="relative isolate min-h-dvh">
      <Aurora mode={snap?.phase === "confirm" || snap?.phase === "ask" ? "listening" : "idle"} />
      <div className="tricolor h-1.5" />
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <LogoMark size={44} mode={snap?.phase === "ask" || snap?.phase === "confirm" ? "listening" : "idle"} />
            <div>
              <div className="text-2xl font-extrabold">सुनो सरकार — परिवार देख रहा है</div>
              <div className="text-base text-muted">Family view · read-only · account numbers hidden</div>
            </div>
          </div>
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${live ? "bg-leaf-soft text-leaf" : "bg-line text-muted"}`}>{live ? "● LIVE" : "…"}</span>
        </div>
        {!snap?.scheme && <p className="rounded-2xl bg-white/70 backdrop-blur-xl p-6 text-xl">Waiting for the form to start…</p>}
        {snap?.scheme && (
          <>
            {snap.question && (
              <div className="rounded-2xl bg-white/70 backdrop-blur-xl p-4 shadow-sm">
                <div className="text-sm text-muted">Now asking</div>
                <div className="text-xl font-bold">{snap.question}</div>
              </div>
            )}
            {snap.eligibility && snap.eligibility.status !== "pending" && <EligibilityCard snap={snap} />}
            <FormMirror snap={snap} family />
            {snap.trackingId && (
              <a href={`/api/session/${snap.shareToken}/pdf`} target="_blank" className="block rounded-2xl bg-indigo p-4 text-center text-xl font-bold text-white">
                PDF · {snap.trackingId}
              </a>
            )}
          </>
        )}
      </main>
    </div>
  );
}
