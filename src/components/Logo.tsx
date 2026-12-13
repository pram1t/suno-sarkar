"use client";
/**
 * Suno Sarkar mark: a microphone with sound waves, rising from a civic building (public/logo.png).
 * Original artwork — no national emblem or Ashoka Chakra, so it can never be mistaken for an
 * official government site. The same artwork is the favicon (src/app/icon.png) and the
 * home-screen icon (src/app/apple-icon.png).
 */
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import type { Mode } from "./ui";

export function LogoMark({ size = 40, mode = "idle" }: { size?: number; mode?: Mode }) {
  const reduce = useReducedMotion();
  const live = !reduce && (mode === "listening" || mode === "speaking");
  return (
    <motion.span
      className="inline-block shrink-0 drop-shadow-[0_6px_14px_rgba(217,96,26,0.35)]"
      style={{ width: size, height: size }}
      animate={live ? { scale: [1, 1.06, 1] } : { scale: 1 }}
      transition={live ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" } : { duration: 0.3 }}
      whileHover={reduce ? undefined : { rotate: [0, -6, 6, 0], transition: { duration: 0.5 } }}
    >
      <Image src="/logo.png" alt="Suno Sarkar" width={size} height={size} priority className="h-full w-full object-contain" />
    </motion.span>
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
