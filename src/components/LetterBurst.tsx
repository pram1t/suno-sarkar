"use client";
import { useEffect } from "react";

// One letter from each of India's scripts: Devanagari, Tamil, Odia, Bengali, Telugu, Kannada,
// Gujarati, Gurmukhi, Malayalam, Urdu, Latin.
const LETTERS = [
  "अ", "क", "म", "स", "ज",
  "அ", "க", "ழ", "ம",
  "ଅ", "କ", "ଓ", "ମ",
  "অ", "ক", "স",
  "అ", "క", "మ",
  "ಅ", "ಕ", "ಮ",
  "અ", "ક",
  "ਅ", "ਕ",
  "അ", "ക",
  "ا", "ب",
  "A",
];
const COLORS = ["#f28c28", "#d9601a", "#138808", "#2f3a8f", "#5b67d8"];
// the mic, the language picker, any button/link and text fields stay letter-free
const CONTROLS = "[data-noburst], button, a, [role=button], [role=option], label, input, textarea, select, [contenteditable]";
const overControl = (el: Element | null) => !!el?.closest(CONTROLS);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/**
 * Click anywhere (except the mic, the language picker, a button/link or a text field) and a few letters
 * from different Indian scripts pop out of the click and float away. Pure DOM + Web Animations:
 * no React re-renders, and each letter removes itself when its animation ends.
 */
export function LetterBurst() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:60;overflow:hidden";
    document.body.appendChild(layer);

    const onDown = (e: PointerEvent) => {
      if (overControl(e.target as Element | null)) return;
      const n = 3 + Math.floor(Math.random() * 5); // 3–7 letters
      for (let i = 0; i < n; i++) {
        const el = document.createElement("span");
        el.textContent = pick(LETTERS);
        const size = 16 + Math.random() * 18;
        el.style.cssText = `position:absolute;left:${e.clientX}px;top:${e.clientY}px;font-size:${size}px;font-weight:800;line-height:1;color:${pick(COLORS)};will-change:transform,opacity;text-shadow:0 2px 8px rgba(255,255,255,0.8)`;
        layer.appendChild(el);
        const ang = Math.random() * Math.PI * 2;
        const dist = 40 + Math.random() * 70;
        const dx = Math.cos(ang) * dist;
        const dy = Math.sin(ang) * dist - 30; // drift upward a little
        const rot = (Math.random() - 0.5) * 70;
        el.animate(
          [
            { transform: "translate(-50%,-50%) scale(0.3) rotate(0deg)", opacity: 0 },
            { transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% + ${dy * 0.55}px)) scale(1.1) rotate(${rot * 0.6}deg)`, opacity: 1, offset: 0.35 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy - 25}px)) scale(0.9) rotate(${rot}deg)`, opacity: 0 },
          ],
          { duration: 900 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" },
        ).onfinish = () => el.remove();
      }
    };
    // cursor tail: drop a letter every ~26px of mouse travel. Each one shrinks and fades on its own
    // clock, so the oldest go first (first in, first out); when the mouse stops, the tail fades away.
    const TRAIL_GAP = 26;
    const TRAIL_MAX = 16;
    const trail: HTMLSpanElement[] = [];
    let lastX = -1e4;
    let lastY = -1e4;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      // no letters over the mic, buttons, links or fields — and none dropped just onto one either
      if (overControl(e.target as Element | null) || overControl(document.elementFromPoint(e.clientX, e.clientY + 14))) {
        lastX = lastY = -1e4;
        for (const t of trail) for (const a of t.getAnimations()) a.playbackRate = 4; // clear the tail quickly
        return;
      }
      if (Math.hypot(e.clientX - lastX, e.clientY - lastY) < TRAIL_GAP) return;
      lastX = e.clientX;
      lastY = e.clientY;
      const el = document.createElement("span");
      el.textContent = pick(LETTERS);
      el.style.cssText = `position:absolute;left:${e.clientX}px;top:${e.clientY + 14}px;font-size:18px;font-weight:800;line-height:1;color:${pick(COLORS)};will-change:transform,opacity`;
      layer.appendChild(el);
      trail.push(el);
      if (trail.length > TRAIL_MAX) trail.shift()?.remove();
      el.animate(
        [
          { transform: "translate(-50%,-50%) scale(1)", opacity: 0.9 },
          { transform: "translate(-50%,-50%) scale(0.25)", opacity: 0 },
        ],
        { duration: 650, easing: "ease-in", fill: "forwards" },
      ).onfinish = () => {
        el.remove();
        const i = trail.indexOf(el);
        if (i >= 0) trail.splice(i, 1);
      };
    };

    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      layer.remove();
    };
  }, []);
  return null;
}
