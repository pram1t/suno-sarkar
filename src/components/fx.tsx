"use client";
/**
 * Motion layer: living background, tactile buttons, word reveals, drawn checks, confetti.
 * Everything degrades to static under prefers-reduced-motion.
 */
import { AnimatePresence, motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Mode } from "./ui";
import { IndiaScene } from "./IndiaScene";

// ------------------------------------------------------------------ background: animated Indian street + skyline

/** Kept as `Aurora` so callers don't change; renders the illustrated India scene. */
export function Aurora({ mode, level = 0 }: { mode: Mode; level?: number }) {
  return <IndiaScene mode={mode} level={level} />;
}

// ------------------------------------------------------------------ tactile button with ripple + sheen

type Ripple = { id: number; x: number; y: number; size: number };

export function Press({
  children,
  className = "",
  sheen = false,
  onClick,
  ...rest
}: HTMLMotionProps<"button"> & { sheen?: boolean; children: ReactNode }) {
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <motion.button
      ref={ref}
      whileHover={{ y: -2, scale: 1.02 }}
      whileTap={{ scale: 0.94, y: 0 }}
      transition={{ type: "spring", stiffness: 500, damping: 22 }}
      className={`relative isolate overflow-hidden ${className}`}
      onClick={(e) => {
        const r = ref.current!.getBoundingClientRect();
        const size = Math.max(r.width, r.height) * 2;
        const rp = { id: Date.now(), x: e.clientX - r.left - size / 2, y: e.clientY - r.top - size / 2, size };
        setRipples((p) => [...p, rp]);
        setTimeout(() => setRipples((p) => p.filter((x) => x.id !== rp.id)), 650);
        navigator.vibrate?.(12);
        onClick?.(e);
      }}
      {...rest}
    >
      {sheen && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 -left-1/2 z-0 w-1/3 skew-x-[-20deg] bg-white/35"
          animate={{ x: ["0%", "500%"] }}
          transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.6, ease: "easeInOut" }}
        />
      )}
      {ripples.map((r) => (
        <motion.span
          key={r.id}
          aria-hidden
          className="pointer-events-none absolute z-0 rounded-full bg-white/45"
          style={{ left: r.x, top: r.y, width: r.size, height: r.size }}
          initial={{ scale: 0, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      ))}
      <span className="relative z-10 flex items-center justify-center gap-2">{children}</span>
    </motion.button>
  );
}

// ------------------------------------------------------------------ word-by-word reveal of what the agent says

export function WordReveal({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <AnimatePresence mode="wait">
      <motion.p key={text} className={className} initial="hidden" animate="show" exit={{ opacity: 0, y: -8, filter: "blur(6px)", transition: { duration: 0.18 } }}
        variants={{ show: { transition: { staggerChildren: Math.min(0.05, 1.2 / Math.max(words.length, 1)) } } }}>
        {words.map((w, i) => (
          <motion.span
            key={i}
            className="inline-block"
            variants={{ hidden: { opacity: 0, y: 14, filter: "blur(8px)" }, show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { type: "spring", stiffness: 380, damping: 28 } } }}
          >
            {w}&nbsp;
          </motion.span>
        ))}
      </motion.p>
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------ check mark that draws itself

export function DrawCheck({ className = "h-6 w-6", color = "currentColor", delay = 0 }: { className?: string; color?: string; delay?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke={color}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.45, delay, ease: [0.65, 0, 0.35, 1] }}
      />
    </svg>
  );
}

// ------------------------------------------------------------------ number that counts up

export function CountUp({ value, className = "" }: { value: number; className?: string }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={value} className={`inline-block ${className}`} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} transition={{ type: "spring", stiffness: 400, damping: 26 }}>
        {value}
      </motion.span>
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------ confetti in tricolour

export function Confetti({ fire }: { fire: boolean }) {
  const reduce = useReducedMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        id: i,
        x: (Math.random() - 0.5) * 900,
        y: -200 - Math.random() * 500,
        r: Math.random() * 720 - 360,
        color: ["#f28c28", "#138808", "#2f3a8f", "#ffffff", "#f9c58a"][i % 5],
        w: 6 + Math.random() * 8,
        h: 10 + Math.random() * 10,
        delay: Math.random() * 0.25,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fire],
  );
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!fire || reduce) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 3200);
    return () => clearTimeout(t);
  }, [fire, reduce]);
  if (!show) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-1/3 z-50 flex justify-center">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute rounded-[2px] shadow-sm"
          style={{ width: p.w, height: p.h, backgroundColor: p.color }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{ x: [0, p.x * 0.7, p.x], y: [0, p.y, p.y + 900], rotate: p.r * 3, opacity: [1, 1, 0] }}
          transition={{ duration: 2.8, delay: p.delay, times: [0, 0.3, 1], ease: "easeOut" }}
        />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ page transition wrapper

export function Page({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) {
  return (
    <motion.div
      key={id}
      className={className}
      initial={{ opacity: 0, y: 28, scale: 0.98, filter: "blur(10px)" }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
      exit={{ opacity: 0, y: -20, scale: 0.98, filter: "blur(10px)" }}
      transition={{ type: "spring", stiffness: 260, damping: 30, mass: 0.9 }}
    >
      {children}
    </motion.div>
  );
}
