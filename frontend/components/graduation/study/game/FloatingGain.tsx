import type { CSSProperties } from "react";

/** Texto de ganho que sobe e some ("+1 carta", "Combo x 3"). Posicione com className/style. */
export function FloatingGain({ text, className = "", style }: { text: string; className?: string; style?: CSSProperties }) {
  return (
    <span
      aria-hidden="true"
      style={style}
      className={`pointer-events-none fixed whitespace-nowrap motion-reduce:hidden z-[90] font-display text-xl font-black text-gold motion-safe:animate-[game-float_0.9s_forwards] ${className}`.trim()}
    >
      {text}
    </span>
  );
}
