"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/engine/i18n";
import { ui } from "./ui";

export const LANG_OPTIONS: { code: Lang; native: string; english: string; badge: string }[] = [
  { code: "en", native: "English", english: "English", badge: "EN" },
  { code: "hi", native: "हिंदी", english: "Hindi · Bhojpuri", badge: "हि" },
  { code: "ta", native: "தமிழ்", english: "Tamil", badge: "த" },
  { code: "od", native: "ଓଡ଼ିଆ", english: "Odia", badge: "ଓ" },
];

/** Top-right language picker: glass pill → spring popover, sliding highlight, staggered options. */
export function LangSwitcher({ lang, onChange }: { lang: Lang; onChange: (l: Lang) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const cur = LANG_OPTIONS.find((o) => o.code === lang) ?? LANG_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} data-noburst className="relative z-50">
      <motion.button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ui("language", lang)}
        className="group flex h-11 items-center gap-2 rounded-full border border-white/80 bg-white/70 pr-3 pl-1.5 shadow-[0_6px_24px_-10px_rgba(27,31,59,0.45)] backdrop-blur-xl"
        whileHover={{ y: -1, scale: 1.03 }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: "spring", stiffness: 500, damping: 22 }}
      >
        <motion.span
          className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-indigo to-[#5b67d8] text-sm font-bold text-white"
          animate={{ rotate: open ? 360 : 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 18 }}
        >
          <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
          </svg>
        </motion.span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={cur.code}
            className="text-base font-semibold text-ink"
            initial={{ y: 10, opacity: 0, filter: "blur(4px)" }}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            exit={{ y: -10, opacity: 0, filter: "blur(4px)" }}
            transition={{ duration: 0.2 }}
          >
            {cur.native}
          </motion.span>
        </AnimatePresence>
        <motion.svg viewBox="0 0 24 24" className="h-4 w-4 text-muted" animate={{ rotate: open ? 180 : 0 }} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
          <path d="M6 9l6 6 6-6" />
        </motion.svg>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            className="absolute top-[calc(100%+10px)] right-0 w-60 origin-top-right overflow-hidden rounded-3xl border border-white/80 bg-white/85 p-1.5 shadow-[0_24px_60px_-18px_rgba(27,31,59,0.5)] backdrop-blur-2xl"
            initial={{ opacity: 0, scale: 0.85, y: -8, filter: "blur(6px)" }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.9, y: -6, filter: "blur(4px)" }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            {LANG_OPTIONS.map((o, i) => {
              const active = o.code === lang;
              return (
                <motion.li
                  key={o.code}
                  role="option"
                  aria-selected={active}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.03 + i * 0.045, type: "spring", stiffness: 500, damping: 32 }}
                >
                  <motion.button
                    onClick={() => {
                      setOpen(false);
                      navigator.vibrate?.(10);
                      if (!active) onChange(o.code);
                    }}
                    whileHover={{ x: 3 }}
                    whileTap={{ scale: 0.97 }}
                    className="relative flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left"
                  >
                    {active && <motion.span layoutId="lang-active" className="absolute inset-0 rounded-2xl bg-gradient-to-r from-indigo-soft to-saffron/10" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                    <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-xl text-base font-bold ${active ? "bg-indigo text-white" : "bg-paper text-indigo"}`}>{o.badge}</span>
                    <span className="relative min-w-0 flex-1">
                      <span className="block text-lg leading-tight font-semibold text-ink">{o.native}</span>
                      <span className="block text-sm text-muted">{o.english}</span>
                    </span>
                    {active && (
                      <motion.svg initial={{ scale: 0 }} animate={{ scale: 1 }} viewBox="0 0 24 24" className="relative h-5 w-5 text-leaf" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </motion.svg>
                    )}
                  </motion.button>
                </motion.li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
