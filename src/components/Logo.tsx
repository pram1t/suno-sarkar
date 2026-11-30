"use client";
/**
 * Suno Sarkar mark: a speech bubble carrying sound-wave bars (your voice) on a saffron tile, with a
 * green tick badge (the form, done). Original artwork — deliberately no national emblem or Ashoka
 * Chakra, so it can never be mistaken for an official government site.
 * The same geometry is exported as a static SVG string for the favicon (src/app/icon.svg).
 */
import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import type { Mode } from "./ui";

const BARS = [
  { x: 22.2, h: 6 },
  { x: 27.4, h: 12 },
  { x: 32.6, h: 16 },
  { x: 37.8, h: 10 },
];
const BAR_W = 3.4;
const BAR_CY = 27.5;
export const BUBBLE =
  "M24 12h17a11 11 0 0 1 11 11v8a11 11 0 0 1-11 11H29.5l-8.2 7.6a1.2 1.2 0 0 1-2-.9V41.4A11 11 0 0 1 13 31.5v-8.5A11 11 0 0 1 24 12z";

export function LogoMark({ size = 40, mode = "idle" }: { size?: number; mode?: Mode }) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const live = !reduce && (mode === "listening" || mode === "speaking");
  return (
    <motion.svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-label="Suno Sarkar"
      className="shrink-0 drop-shadow-[0_6px_14px_rgba(217,96,26,0.45)]"
      whileHover={reduce ? undefined : { rotate: [0, -6, 6, 0], transition: { duration: 0.5 } }}
    >
      <defs>
        <linearGradient id={`t${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFB45E" />
          <stop offset="0.55" stopColor="#F28C28" />
          <stop offset="1" stopColor="#D2581A" />
        </linearGradient>
        <linearGradient id={`b${uid}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#2F3A8F" />
          <stop offset="1" stopColor="#5B67D8" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#t${uid})`} />
      {/* soft top sheen */}
      <path d="M0 16A16 16 0 0 1 16 0h32a16 16 0 0 1 16 16v6C44 14 20 14 0 22z" fill="#fff" opacity="0.14" />
      <path d={BUBBLE} fill="#fff" />
      {BARS.map((b, i) => (
        <motion.rect
          key={i}
          x={b.x}
          width={BAR_W}
          rx={BAR_W / 2}
          fill={`url(#b${uid})`}
          initial={false}
          animate={
            live
              ? { height: [b.h, b.h * 0.45, b.h * 1.15, b.h], y: [BAR_CY - b.h / 2, BAR_CY - (b.h * 0.45) / 2, BAR_CY - (b.h * 1.15) / 2, BAR_CY - b.h / 2] }
              : { height: b.h, y: BAR_CY - b.h / 2 }
          }
          transition={live ? { duration: 0.9, repeat: Infinity, delay: i * 0.12, ease: "easeInOut" } : { duration: 0.3 }}
        />
      ))}
      {/* tick badge: the form, done */}
      <circle cx="49" cy="49" r="10.5" fill="#138808" stroke="#fff" strokeWidth="3" />
      <path d="M44.4 49.2l3.2 3.2 6.2-6.4" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </motion.svg>
  );
}

/** Mark + bilingual wordmark, used in the header. */
export function Logo({ mode = "idle", size = 40 }: { mode?: Mode; size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} mode={mode} />
      <span className="flex flex-col leading-none">
        <span className="text-[1.45rem] font-extrabold tracking-tight text-ink">सुनो सरकार</span>
        <span className="mt-0.5 text-[0.72rem] font-semibold tracking-[0.22em] text-saffron-deep uppercase">Suno Sarkar</span>
      </span>
    </span>
  );
}
