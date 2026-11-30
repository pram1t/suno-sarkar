"use client";
/**
 * Animated Indian street-and-skyline panorama for the app background.
 * Flat, muted silhouettes (Taj Mahal, India Gate, Charminar, Hawa Mahal, a gopuram, Lotus Temple)
 * in three parallax layers, with "NPC" life: an auto-rickshaw, a bullock cart, a cyclist, a cow
 * that stops to graze, people walking, a chai stall with steam, kites, birds and a far-off train.
 * Only transform/opacity animate. Everything is static under prefers-reduced-motion.
 */
import { motion, useReducedMotion, type Transition } from "motion/react";
import type { ReactNode } from "react";
import type { Mode } from "./ui";

// warm, muted palette — must never compete with foreground text
const C = {
  far: "#ecd2b8",
  farDeep: "#e4c4a6",
  mid: "#d9ae8c",
  midIndigo: "#b9b3d6",
  midSage: "#bccaa6",
  near: "#c99474",
  ground: "#d7c39a",
  road: "#c8b38c",
  ink: "#6f5a4c",
};

const SKY_TINT: Record<Mode, string> = {
  idle: "rgba(255,190,120,0)",
  listening: "rgba(150,215,140,0.20)",
  thinking: "rgba(185,175,230,0.20)",
  speaking: "rgba(140,150,255,0.18)",
};

const loop = (duration: number, delay = 0, extra: Partial<Transition> = {}): Transition => ({
  duration,
  delay,
  repeat: Infinity,
  ease: "linear",
  ...extra,
});

// ------------------------------------------------------------------ landmarks (viewBox 0 0 1600 300, ground at y=300)

function TajMahal({ x, fill }: { x: number; fill: string }) {
  return (
    <g transform={`translate(${x} 0)`} fill={fill}>
      <rect x={-120} y={282} width={240} height={18} />
      {/* minarets */}
      {[-108, 100].map((mx) => (
        <g key={mx}>
          <rect x={mx} y={150} width={8} height={132} />
          <rect x={mx - 3} y={186} width={14} height={3} />
          <rect x={mx - 3} y={226} width={14} height={3} />
          <path d={`M${mx - 2} 150 Q${mx + 4} 136 ${mx + 10} 150 Z`} />
        </g>
      ))}
      {/* main body */}
      <rect x={-62} y={206} width={124} height={76} />
      <rect x={-70} y={230} width={10} height={52} />
      <rect x={60} y={230} width={10} height={52} />
      {/* great dome + drum */}
      <rect x={-30} y={192} width={60} height={16} />
      <path d="M-36 194 C-40 160 -18 138 0 128 C18 138 40 160 36 194 Z" />
      <rect x={-1.5} y={110} width={3} height={20} />
      <circle cx={0} cy={110} r={3} />
      {/* chhatris */}
      {[-48, 48].map((cx) => (
        <g key={cx}>
          <rect x={cx - 9} y={196} width={18} height={10} />
          <path d={`M${cx - 11} 197 Q${cx} 180 ${cx + 11} 197 Z`} />
        </g>
      ))}
      {/* arch hint */}
      <path d="M-16 282 L-16 236 Q0 216 16 236 L16 282 Z" fill="#000" opacity={0.06} />
    </g>
  );
}

function LotusTemple({ x, fill }: { x: number; fill: string }) {
  return (
    <g transform={`translate(${x} 0)`} fill={fill}>
      <rect x={-90} y={288} width={180} height={12} />
      <path d="M-80 290 Q-70 248 -38 230 Q-48 262 -44 290 Z" />
      <path d="M80 290 Q70 248 38 230 Q48 262 44 290 Z" />
      <path d="M-50 290 Q-44 230 -10 206 Q-22 250 -14 290 Z" opacity={0.92} />
      <path d="M50 290 Q44 230 10 206 Q22 250 14 290 Z" opacity={0.92} />
      <path d="M-22 290 Q-20 222 0 196 Q20 222 22 290 Z" />
    </g>
  );
}

function IndiaGate({ x, fill }: { x: number; fill: string }) {
  return (
    <g transform={`translate(${x} 0)`} fill={fill}>
      <rect x={-70} y={286} width={140} height={14} />
      <rect x={-56} y={160} width={36} height={126} />
      <rect x={20} y={160} width={36} height={126} />
      {/* arch spring */}
      <path d="M-20 160 L20 160 L20 200 Q0 176 -20 200 Z" />
      <rect x={-62} y={128} width={124} height={34} />
      <rect x={-66} y={122} width={132} height={8} />
      <rect x={-40} y={110} width={80} height={14} />
      <path d="M-22 110 Q0 92 22 110 Z" />
      {/* eternal flame plinth */}
      <rect x={-6} y={278} width={12} height={8} />
    </g>
  );
}

function Charminar({ x, fill }: { x: number; fill: string }) {
  return (
    <g transform={`translate(${x} 0)`} fill={fill}>
      {/* minarets */}
      {[-66, 54].map((mx) => (
        <g key={mx}>
          <rect x={mx} y={118} width={12} height={182} />
          {[150, 186, 222].map((by) => (
            <rect key={by} x={mx - 4} y={by} width={20} height={4} />
          ))}
          <path d={`M${mx - 2} 118 Q${mx + 6} 100 ${mx + 14} 118 Z`} />
          <rect x={mx + 5} y={94} width={2} height={8} />
        </g>
      ))}
      {/* body with arch cut-out */}
      <path d="M-56 300 L-56 196 L56 196 L56 300 L26 300 L26 252 Q0 214 -26 252 L-26 300 Z" />
      <rect x={-60} y={184} width={120} height={14} />
      <rect x={-56} y={168} width={112} height={16} />
      {[-40, -16, 8, 32].map((ax) => (
        <path key={ax} d={`M${ax} 184 L${ax} 174 Q${ax + 4} 168 ${ax + 8} 174 L${ax + 8} 184 Z`} fill="#000" opacity={0.07} />
      ))}
    </g>
  );
}

function HawaMahal({ x, fill }: { x: number; fill: string }) {
  // stepped pink facade of jharokhas
  const rows = [
    { w: 150, y: 264, n: 9 },
    { w: 130, y: 236, n: 8 },
    { w: 110, y: 208, n: 7 },
    { w: 84, y: 180, n: 5 },
    { w: 52, y: 152, n: 3 },
  ];
  return (
    <g transform={`translate(${x} 0)`} fill={fill}>
      <rect x={-80} y={290} width={160} height={10} />
      {rows.map((r) => {
        const cw = r.w / r.n;
        return (
          <g key={r.y}>
            <rect x={-r.w / 2} y={r.y} width={r.w} height={28} />
            {Array.from({ length: r.n }, (_, i) => {
              const cx = -r.w / 2 + cw * i + cw / 2;
              return <path key={i} d={`M${cx - cw / 2 + 1} ${r.y + 1} Q${cx} ${r.y - 12} ${cx + cw / 2 - 1} ${r.y + 1} Z`} />;
            })}
            {Array.from({ length: r.n }, (_, i) => {
              const cx = -r.w / 2 + cw * i + cw / 2;
              return <rect key={`w${i}`} x={cx - 2.5} y={r.y + 9} width={5} height={10} rx={2.5} fill="#000" opacity={0.08} />;
            })}
          </g>
        );
      })}
    </g>
  );
}

function Gopuram({ x, fill }: { x: number; fill: string }) {
  const tiers = [
    { w: 120, y: 262, h: 38 },
    { w: 104, y: 234, h: 28 },
    { w: 90, y: 210, h: 24 },
    { w: 76, y: 188, h: 22 },
    { w: 62, y: 168, h: 20 },
    { w: 50, y: 150, h: 18 },
    { w: 40, y: 134, h: 16 },
  ];
  return (
    <g transform={`translate(${x} 0)`} fill={fill}>
      {tiers.map((t, i) => (
        <g key={t.y}>
          <path d={`M${-t.w / 2} ${t.y + t.h} L${-t.w / 2 + 5} ${t.y} L${t.w / 2 - 5} ${t.y} L${t.w / 2} ${t.y + t.h} Z`} />
          <rect x={-t.w / 2 + 4} y={t.y - 2} width={t.w - 8} height={3} opacity={0.85} />
          {i > 0 &&
            [-t.w / 4, 0, t.w / 4].map((dx) => (
              <rect key={dx} x={dx - 2} y={t.y + 5} width={4} height={t.h - 9} rx={2} fill="#000" opacity={0.06} />
            ))}
        </g>
      ))}
      {/* barrel vault + kalashas */}
      <rect x={-24} y={120} width={48} height={16} rx={8} />
      {[-14, 0, 14].map((kx) => (
        <g key={kx}>
          <circle cx={kx} cy={116} r={3.2} />
          <rect x={kx - 0.8} y={106} width={1.6} height={8} />
        </g>
      ))}
      {/* entrance */}
      <path d="M-12 300 L-12 276 Q0 266 12 276 L12 300 Z" fill="#000" opacity={0.08} />
    </g>
  );
}

function GatewayOfIndia({ x, fill }: { x: number; fill: string }) {
  return (
    <g transform={`translate(${x} 0)`} fill={fill}>
      <path d="M-70 300 L-70 170 L70 170 L70 300 L22 300 L22 232 Q0 200 -22 232 L-22 300 Z" />
      {[-70, 54].map((tx) => (
        <g key={tx}>
          <rect x={tx} y={138} width={16} height={34} />
          <path d={`M${tx - 2} 140 Q${tx + 8} 124 ${tx + 18} 140 Z`} />
        </g>
      ))}
      <rect x={-56} y={156} width={112} height={16} />
      <rect x={-46} y={148} width={92} height={10} />
      {[-44, -22, 0, 22, 44].map((dx) => (
        <rect key={dx} x={dx - 1.5} y={140} width={3} height={8} />
      ))}
    </g>
  );
}

// ------------------------------------------------------------------ hills / trees

function Palm({ x, fill, h = 70 }: { x: number; fill: string; h?: number }) {
  return (
    <g transform={`translate(${x} ${300 - h})`} fill={fill}>
      <path d={`M-1.5 ${h} Q2 ${h / 2} 0 0 L3 0 Q5 ${h / 2} 2.5 ${h} Z`} />
      {[-150, -110, -60, -20, 20].map((a) => (
        <path key={a} d="M1 0 Q16 -8 30 4 Q16 -2 1 2 Z" transform={`rotate(${a + 60} 1 0)`} />
      ))}
    </g>
  );
}

function Banyan({ x, fill }: { x: number; fill: string }) {
  return (
    <g transform={`translate(${x} 0)`} fill={fill}>
      <rect x={-4} y={238} width={8} height={62} />
      <ellipse cx={0} cy={232} rx={46} ry={26} />
      <ellipse cx={-30} cy={242} rx={24} ry={16} />
      <ellipse cx={32} cy={240} rx={26} ry={16} />
      {[-34, -20, 22, 36].map((rx) => (
        <rect key={rx} x={rx} y={248} width={1.4} height={52} opacity={0.7} />
      ))}
    </g>
  );
}

// ------------------------------------------------------------------ NPCs (small inline SVGs that travel in vw)

function AutoRickshaw() {
  return (
    <svg viewBox="0 0 100 64" className="block h-auto w-full overflow-visible">
      <g>
        <path d="M14 46 L14 26 Q16 10 38 8 L70 8 Q78 8 80 16 L84 46 Z" fill="#3f8f5a" />
        <path d="M18 46 L18 30 Q20 18 36 16 L62 16 L62 46 Z" fill="#f2c14e" />
        <path d="M62 18 L76 18 L82 46 L62 46 Z" fill="#f2c14e" />
        <path d="M66 22 L75 22 L78 36 L66 36 Z" fill="#d6ecf5" opacity={0.85} />
        <rect x={10} y={44} width={78} height={5} rx={2} fill="#2f3a2a" />
        <circle cx={70} cy={28} r={3} fill="#2f3a2a" opacity={0.6} />
      </g>
      {[24, 78].map((cx) => (
        <motion.g key={cx} animate={{ rotate: 360 }} transition={loop(0.6)} style={{ originX: `${cx}px`, originY: "52px", transformBox: "view-box" }}>
          <circle cx={cx} cy={52} r={8} fill="#2b2b2b" />
          <circle cx={cx} cy={52} r={3} fill="#9a9a9a" />
          <rect x={cx - 0.8} y={45} width={1.6} height={14} fill="#9a9a9a" />
        </motion.g>
      ))}
    </svg>
  );
}

function BullockCart() {
  // faces left
  return (
    <svg viewBox="0 0 150 70" className="block h-auto w-full overflow-visible">
      {/* ox */}
      <g fill="#a98467">
        <ellipse cx={30} cy={38} rx={22} ry={12} />
        <path d="M10 34 Q2 30 4 24 Q10 22 14 28 Z" />
        <path d="M5 23 L1 16 M10 23 L12 15" stroke="#7a5c44" strokeWidth={2} strokeLinecap="round" />
        <path d="M36 27 Q40 20 46 26 Z" />
      </g>
      {/* legs swing */}
      {[16, 22, 38, 44].map((lx, i) => (
        <motion.rect
          key={lx}
          x={lx}
          y={46}
          width={3.5}
          height={16}
          rx={1.5}
          fill="#8a6a50"
          animate={{ rotate: i % 2 ? [8, -8, 8] : [-8, 8, -8] }}
          transition={loop(0.9, 0, { ease: "easeInOut" })}
          style={{ originX: `${lx + 1.75}px`, originY: "46px", transformBox: "view-box" }}
        />
      ))}
      {/* yoke + shaft */}
      <rect x={44} y={34} width={56} height={3} fill="#7a5c44" />
      {/* cart */}
      <path d="M86 20 L140 20 L140 40 L86 40 Z" fill="#c69b6d" />
      <path d="M90 20 Q113 4 136 20 Z" fill="#e8d6b8" />
      {/* farmer */}
      <circle cx={98} cy={10} r={5} fill="#7a5c44" />
      <path d="M92 6 Q98 0 104 6 Z" fill="#f28c28" />
      <path d="M93 16 L103 16 L104 28 L92 28 Z" fill="#f4f1e8" />
      <motion.g animate={{ rotate: 360 }} transition={loop(1.6)} style={{ originX: "118px", originY: "48px", transformBox: "view-box" }}>
        <circle cx={118} cy={48} r={15} fill="none" stroke="#6f5a4c" strokeWidth={3} />
        {[0, 45, 90, 135].map((a) => (
          <rect key={a} x={117} y={33} width={2} height={30} fill="#6f5a4c" transform={`rotate(${a} 118 48)`} />
        ))}
      </motion.g>
    </svg>
  );
}

function Cyclist() {
  return (
    <svg viewBox="0 0 70 70" className="block h-auto w-full overflow-visible">
      {[14, 54].map((cx) => (
        <motion.g key={cx} animate={{ rotate: 360 }} transition={loop(0.8)} style={{ originX: `${cx}px`, originY: "54px", transformBox: "view-box" }}>
          <circle cx={cx} cy={54} r={11} fill="none" stroke="#3b3b4a" strokeWidth={2.5} />
          <rect x={cx - 0.6} y={43} width={1.2} height={22} fill="#3b3b4a" />
        </motion.g>
      ))}
      <path d="M14 54 L30 54 L42 36 L24 36 Z M42 36 L54 54 M30 54 L26 30" fill="none" stroke="#2f3a8f" strokeWidth={2.5} strokeLinejoin="round" />
      <rect x={40} y={30} width={8} height={2.5} rx={1} fill="#3b3b4a" />
      {/* rider */}
      <path d="M26 30 L34 12 L40 14 L34 32 Z" fill="#f2f0ea" />
      <circle cx={37} cy={7} r={5} fill="#7a5c44" />
      <path d="M33 4 Q37 -1 42 4 Z" fill="#2f3a8f" />
      <motion.path d="M30 30 L34 44 M30 30 L28 46" stroke="#5d4a3e" strokeWidth={3} strokeLinecap="round" animate={{ rotate: [-10, 10, -10] }} transition={loop(0.8, 0, { ease: "easeInOut" })} style={{ originX: "30px", originY: "30px", transformBox: "view-box" }} />
      {/* milk can */}
      <rect x={4} y={40} width={8} height={10} rx={2} fill="#b8c0c8" />
    </svg>
  );
}

function Cow() {
  // faces left; head dips while grazing (driven by parent pause)
  return (
    <svg viewBox="0 0 80 54" className="block h-auto w-full overflow-visible">
      <ellipse cx={44} cy={26} rx={24} ry={12} fill="#f3ece0" />
      <path d="M34 15 Q38 8 44 15 Z" fill="#f3ece0" />
      <ellipse cx={52} cy={24} rx={6} ry={4} fill="#c9b8a2" />
      <motion.g animate={{ rotate: [0, 0, 18, 18, 0] }} transition={loop(7, 0, { ease: "easeInOut", times: [0, 0.45, 0.55, 0.85, 1] })} style={{ originX: "22px", originY: "22px", transformBox: "view-box" }}>
        <path d="M22 22 Q10 18 8 26 Q10 32 18 30 Z" fill="#f3ece0" />
        <path d="M14 18 Q10 10 6 12 M18 18 Q20 10 24 11" stroke="#b89a76" strokeWidth={2} fill="none" strokeLinecap="round" />
        <circle cx={13} cy={24} r={1.2} fill="#5d4a3e" />
      </motion.g>
      {[28, 34, 54, 60].map((lx) => (
        <rect key={lx} x={lx} y={34} width={4} height={16} rx={1.5} fill="#e6dccb" />
      ))}
      <motion.path d="M68 22 Q76 28 72 40" stroke="#d9cdb9" strokeWidth={2} fill="none" animate={{ rotate: [-12, 12, -12] }} transition={loop(1.4, 0, { ease: "easeInOut" })} style={{ originX: "68px", originY: "22px", transformBox: "view-box" }} />
    </svg>
  );
}

function Person({ kind }: { kind: "saree" | "dhoti" | "kid" }) {
  const top = kind === "saree" ? "#e0558a" : kind === "dhoti" ? "#f4f1e8" : "#2f9e6e";
  return (
    <svg viewBox="0 0 30 64" className="block h-auto w-full overflow-visible">
      <circle cx={15} cy={8} r={6} fill="#8a6650" />
      {kind === "saree" ? (
        <>
          <path d="M8 16 L22 16 L26 58 L4 58 Z" fill={top} />
          <path d="M8 16 Q4 26 10 34" stroke="#c93f74" strokeWidth={3} fill="none" />
          <rect x={6} y={2} width={18} height={6} rx={3} fill="#2b2b3a" />
        </>
      ) : (
        <>
          <path d="M9 16 L21 16 L22 38 L8 38 Z" fill={top} />
          {kind === "dhoti" && <path d="M7 4 Q15 -3 23 4 Z" fill="#f28c28" />}
          <motion.rect x={10} y={38} width={4} height={22} rx={2} fill={kind === "dhoti" ? "#f4f1e8" : "#4b4f7a"} animate={{ rotate: [16, -16, 16] }} transition={loop(0.9, 0, { ease: "easeInOut" })} style={{ originX: "12px", originY: "38px", transformBox: "view-box" }} />
          <motion.rect x={16} y={38} width={4} height={22} rx={2} fill={kind === "dhoti" ? "#ebe6d9" : "#3f4370"} animate={{ rotate: [-16, 16, -16] }} transition={loop(0.9, 0, { ease: "easeInOut" })} style={{ originX: "18px", originY: "38px", transformBox: "view-box" }} />
        </>
      )}
    </svg>
  );
}

function ChaiStall({ still }: { still: boolean }) {
  return (
    <svg viewBox="0 0 120 90" className="block h-auto w-full overflow-visible">
      {/* awning */}
      <path d="M4 22 L116 22 L108 6 L12 6 Z" fill="#f28c28" />
      {[18, 38, 58, 78, 98].map((sx) => (
        <path key={sx} d={`M${sx} 6 L${sx + 10} 6 L${sx + 12} 22 L${sx + 2} 22 Z`} fill="#fff6e6" />
      ))}
      <path d="M4 22 Q14 30 24 22 Q34 30 44 22 Q54 30 64 22 Q74 30 84 22 Q94 30 104 22 Q110 28 116 22" fill="#f28c28" />
      <rect x={10} y={22} width={3} height={64} fill="#8a6650" />
      <rect x={107} y={22} width={3} height={64} fill="#8a6650" />
      {/* shelves with jars */}
      <rect x={18} y={34} width={84} height={2} fill="#a98467" />
      {[24, 36, 48, 60, 72, 84].map((jx, i) => (
        <rect key={jx} x={jx} y={26} width={8} height={8} rx={2} fill={["#f2c14e", "#e0558a", "#7cb342", "#5b8dd6", "#f28c28", "#c9b8a2"][i]} opacity={0.85} />
      ))}
      {/* vendor */}
      <circle cx={70} cy={46} r={6} fill="#8a6650" />
      <path d="M62 54 L78 54 L80 66 L60 66 Z" fill="#2f9e6e" />
      {/* counter */}
      <rect x={14} y={62} width={92} height={24} fill="#c69b6d" />
      <rect x={14} y={60} width={92} height={4} fill="#a98467" />
      <text x={60} y={78} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff6e6" fontFamily="var(--font-deva), sans-serif">
        चाय
      </text>
      {/* kettle + steam */}
      <path d="M28 60 L28 50 Q34 44 40 50 L40 60 Z" fill="#9aa3ad" />
      <path d="M40 52 L46 48" stroke="#9aa3ad" strokeWidth={2.5} />
      {[0, 1, 2].map((i) => (
        <motion.circle
          key={i}
          cx={46}
          cy={44}
          r={3}
          fill="#ffffff"
          initial={{ opacity: still ? 0.4 : 0 }}
          animate={still ? undefined : { y: [0, -18], x: [0, i % 2 ? 4 : -3], opacity: [0, 0.75, 0], scale: [0.6, 1.4] }}
          transition={loop(2.2, i * 0.7, { ease: "easeOut" })}
        />
      ))}
    </svg>
  );
}

function Kite({ color, tail }: { color: string; tail: string }) {
  return (
    <svg viewBox="0 0 60 120" className="block h-auto w-full overflow-visible">
      <path d="M30 2 L50 22 L30 46 L10 22 Z" fill={color} />
      <path d="M30 2 L30 46 M10 22 L50 22" stroke="#ffffff" strokeOpacity={0.6} strokeWidth={1.2} />
      <path d="M26 46 L34 46 L30 54 Z" fill={tail} />
      <path d="M30 46 Q38 80 22 120" stroke="#8a6a50" strokeOpacity={0.45} strokeWidth={1} fill="none" />
    </svg>
  );
}

function Bird() {
  return (
    <svg viewBox="0 0 20 10" className="block h-auto w-full overflow-visible">
      <motion.path d="M0 4 Q5 0 10 5 Q15 0 20 4" stroke="#6f5a4c" strokeOpacity={0.55} strokeWidth={1.6} fill="none" strokeLinecap="round" animate={{ scaleY: [1, -0.6, 1] }} transition={loop(0.5, 0, { ease: "easeInOut" })} style={{ originY: "5px", transformBox: "view-box" }} />
    </svg>
  );
}

// ------------------------------------------------------------------ movers

type Dir = "right" | "left";

function Traveller({
  children,
  dir,
  duration,
  delay = 0,
  bottom,
  width,
  bob = 0,
  still,
  stillX,
  keyframes,
  times,
  faces = "right",
}: {
  children: ReactNode;
  dir: Dir;
  duration: number;
  delay?: number;
  bottom: string;
  width: string;
  bob?: number;
  still: boolean;
  stillX: string;
  keyframes?: string[];
  times?: number[];
  /** which way the artwork is drawn; it is mirrored when travelling the other way */
  faces?: Dir;
}) {
  const xs = keyframes ?? (dir === "right" ? ["-15vw", "112vw"] : ["112vw", "-15vw"]);
  return (
    <motion.div
      className="absolute left-0"
      style={{ bottom, width, aspectRatio: "auto" }}
      initial={{ x: still ? stillX : xs[0] }}
      animate={still ? { x: stillX } : { x: xs }}
      transition={still ? { duration: 0 } : loop(duration, delay, times ? { times } : {})}
    >
      <motion.div
        style={{ scaleX: dir === faces ? 1 : -1 }}
        animate={still || !bob ? undefined : { y: [0, -bob, 0] }}
        transition={loop(0.45, 0, { ease: "easeInOut" })}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

// ------------------------------------------------------------------ scene

export function IndiaScene({ mode, level = 0 }: { mode: Mode; level?: number }) {
  const reduce = !!useReducedMotion();
  const glow = mode === "speaking" ? 1.12 : mode === "listening" ? 1 + Math.min(level * 3, 0.15) : 1;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* sky */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#fff8ee] via-[#fff1df] to-[#fde0c2]" />
      <motion.div className="absolute inset-0" animate={{ backgroundColor: SKY_TINT[mode] }} transition={{ duration: 1.2 }} />

      {/* sun */}
      <motion.div
        className="absolute right-[3%] bottom-[25%] h-[16vmin] w-[16vmin] rounded-full sm:right-[14%] sm:bottom-[38%] sm:h-[22vmin] sm:w-[22vmin]"
        style={{ background: "radial-gradient(circle, #ffd29a 0%, #ffbf78 45%, rgba(255,191,120,0) 70%)" }}
        animate={reduce ? { scale: glow } : { scale: [glow, glow * 1.08, glow], opacity: [0.75, 0.95, 0.75] }}
        transition={reduce ? { duration: 0.6 } : loop(6, 0, { ease: "easeInOut" })}
      />

      {/* kites */}
      {[
        { left: "8%", top: "18%", c: "#f28c28", t: "#2f3a8f", d: 5.5, s: "clamp(28px,3.4vw,52px)" },
        { left: "84%", top: "12%", c: "#e0558a", t: "#f2c14e", d: 6.8, s: "clamp(22px,2.6vw,40px)" },
        { left: "70%", top: "28%", c: "#2f9e6e", t: "#f28c28", d: 4.9, s: "clamp(18px,2vw,32px)" },
      ].map((k, i) => (
        <motion.div
          key={i}
          className="absolute opacity-60"
          style={{ left: k.left, top: k.top, width: k.s }}
          animate={reduce ? undefined : { y: [0, -14, 4, 0], x: [0, 6, -4, 0], rotate: [-8, 10, -4, -8] }}
          transition={loop(k.d, i * 0.8, { ease: "easeInOut" })}
        >
          <Kite color={k.c} tail={k.t} />
        </motion.div>
      ))}

      {/* birds */}
      {!reduce &&
        [0, 1].map((flock) => (
          <motion.div
            key={flock}
            className="absolute left-0"
            style={{ top: flock ? "9%" : "22%" }}
            initial={{ x: "-12vw" }}
            animate={{ x: ["-12vw", "112vw"], y: [0, -20, 10, 0] }}
            transition={{ x: loop(flock ? 34 : 26, flock ? -14 : -4), y: loop(9, 0, { ease: "easeInOut" }) }}
          >
            {[
              [0, 0],
              [22, 10],
              [44, -4],
              [14, -14],
              [36, 18],
            ].map(([bx, by], i) => (
              <div key={i} className="absolute" style={{ left: bx, top: by, width: 18 - (i % 2) * 4, height: 9 }}>
                <Bird />
              </div>
            ))}
          </motion.div>
        ))}

      {/* panorama: bottom ~30% on phones, ~38% on desktop */}
      <div className="absolute inset-x-0 bottom-0 h-[30vh] sm:h-[38vh]">

        {/* far layer */}
        <motion.svg
          viewBox="0 0 1600 300"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-x-[-4%] bottom-[16%] h-[78%] w-[108%] opacity-60"
          animate={reduce ? undefined : { x: ["0%", "-1.5%", "0%"] }}
          transition={loop(60, 0, { ease: "easeInOut" })}
        >
          <path d="M0 300 L0 250 Q120 222 240 244 Q380 210 520 240 Q680 206 820 238 Q980 212 1120 242 Q1280 214 1420 236 Q1520 226 1600 240 L1600 300 Z" fill={C.far} />
          <LotusTemple x={300} fill={C.farDeep} />
          <TajMahal x={1180} fill={C.farDeep} />
          <Palm x={160} fill={C.farDeep} h={60} />
          <Palm x={1460} fill={C.farDeep} h={70} />
          {/* train on a far embankment */}
          <rect x={0} y={292} width={1600} height={3} fill={C.mid} opacity={0.5} />
          <motion.g
            initial={{ x: -700 }}
            animate={reduce ? { x: 560 } : { x: [-700, 1700] }}
            transition={reduce ? { duration: 0 } : loop(48, -18)}
            fill="#c2a2c6"
            opacity={0.75}
          >
            <path d="M0 270 L40 270 L46 278 L46 292 L0 292 Z" />
            <rect x={6} y={262} width={8} height={8} />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <g key={i}>
                <rect x={-58 - i * 56} y={272} width={52} height={20} rx={3} />
                {[0, 1, 2, 3].map((w) => (
                  <rect key={w} x={-54 - i * 56 + w * 12} y={276} width={7} height={6} fill="#fff4e6" opacity={0.6} />
                ))}
              </g>
            ))}
          </motion.g>
        </motion.svg>

        {/* mid layer */}
        <motion.svg
          viewBox="0 0 1600 300"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-x-[-6%] bottom-[10%] h-[82%] w-[112%] opacity-60"
          animate={reduce ? undefined : { x: ["0%", "-2.5%", "0%"] }}
          transition={loop(44, 0, { ease: "easeInOut" })}
        >
          <IndiaGate x={150} fill={C.mid} />
          <Banyan x={330} fill={C.midSage} />
          <Charminar x={560} fill={C.midIndigo} />
          <HawaMahal x={880} fill="#e3a79a" />
          <GatewayOfIndia x={1120} fill={C.mid} />
          <Palm x={1010} fill={C.midSage} h={90} />
          <Gopuram x={1400} fill={C.midIndigo} />
          <Banyan x={1560} fill={C.midSage} />
        </motion.svg>

        {/* ground + road */}
        <div className="absolute inset-x-0 bottom-0 h-[16%]" style={{ background: `linear-gradient(${C.ground}, ${C.road})`, opacity: 0.85 }} />
        <div
          className="absolute inset-x-0 bottom-[7%] h-[2px] opacity-50"
          style={{ backgroundImage: "repeating-linear-gradient(90deg, #fff6e6 0 28px, transparent 28px 56px)" }}
        />

        {/* chai stall (static) */}
        <div className="absolute bottom-[4%] left-[66%] w-[clamp(64px,8vw,130px)] opacity-80 sm:left-[72%]">
          <ChaiStall still={reduce} />
        </div>

        {/* soft veil behind the centre column so foreground text stays crisp */}
        <div
          className="absolute inset-0"
          style={{
            background: "radial-gradient(ellipse 36% 70% at 50% 45%, rgba(255,246,232,0.85) 0%, rgba(255,246,232,0.45) 55%, rgba(255,246,232,0) 100%)",
            maskImage: "linear-gradient(to bottom, transparent 0%, black 30%)",
            WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 30%)",
          }}
        />

        {/* NPCs */}
        <div className="absolute inset-0 opacity-90">
          <Traveller dir="left" faces="left" duration={70} delay={-30} bottom="7%" width="clamp(72px,9vw,150px)" still={reduce} stillX="12vw">
            <BullockCart />
          </Traveller>
          <Traveller dir="right" duration={16} delay={-6} bottom="1%" width="clamp(46px,5.5vw,92px)" bob={1.2} still={reduce} stillX="40vw">
            <AutoRickshaw />
          </Traveller>
          <Traveller dir="right" duration={24} delay={-17} bottom="3%" width="clamp(30px,3.4vw,56px)" bob={0.8} still={reduce} stillX="84vw">
            <Cyclist />
          </Traveller>
          <Traveller
            dir="left"
            faces="left"
            duration={80}
            delay={-24}
            bottom="8%"
            width="clamp(36px,4.4vw,72px)"
            still={reduce}
            stillX="56vw"
            keyframes={["112vw", "78vw", "78vw", "40vw", "40vw", "-15vw"]}
            times={[0, 0.25, 0.4, 0.68, 0.8, 1]}
          >
            <Cow />
          </Traveller>
          <Traveller dir="right" duration={58} delay={-12} bottom="9%" width="clamp(11px,1.2vw,20px)" bob={1.5} still={reduce} stillX="24vw">
            <Person kind="saree" />
          </Traveller>
          <Traveller dir="left" duration={64} delay={-40} bottom="9%" width="clamp(11px,1.2vw,20px)" bob={1.5} still={reduce} stillX="62vw">
            <Person kind="dhoti" />
          </Traveller>
          <Traveller dir="right" duration={46} delay={-28} bottom="9%" width="clamp(8px,0.9vw,15px)" bob={2} still={reduce} stillX="27vw">
            <Person kind="kid" />
          </Traveller>
        </div>
      </div>
    </div>
  );
}
