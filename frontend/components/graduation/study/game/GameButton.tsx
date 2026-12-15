import type { ButtonHTMLAttributes } from "react";

export type GameButtonVariant = "play" | "ghost" | "gold" | "plain";
export type GameButtonSize = "md" | "lg";
export type GameButtonState = "idle" | "correct" | "wrong" | "selected";

export type GameButtonProps = {
  variant: GameButtonVariant;
  size?: GameButtonSize;
  state?: GameButtonState;
} & ButtonHTMLAttributes<HTMLButtonElement>;

const BASE =
  "relative inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border-2 font-bold transition-[transform,box-shadow] duration-75 motion-reduce:transition-none active:translate-y-1 focus-visible:outline-2! focus-visible:outline-offset-4! focus-visible:outline-paper! disabled:cursor-not-allowed disabled:opacity-60";

const SIZE: Record<GameButtonSize, string> = {
  md: "font-sans px-[18px] py-4 text-base",
  lg: "w-full p-5 font-display text-xl font-black tracking-[0.02em]",
};

const VARIANT: Record<GameButtonVariant, string> = {
  play: "border-transparent bg-red text-white shadow-[0_6px_0_var(--red-deep)] active:shadow-[0_2px_0_var(--red-deep)]",
  gold: "border-transparent bg-gold text-navy-deep shadow-[0_6px_0_var(--gold-deep)] active:shadow-[0_2px_0_var(--gold-deep)]",
  ghost:
    "border-white/15 bg-white/7 text-white shadow-[0_5px_0_rgb(0_0_0/0.4)] active:shadow-[0_1px_0_rgb(0_0_0/0.4)]",
  plain: "border-transparent bg-transparent text-white shadow-none active:shadow-none",
};

// Quando state !== "idle", o estado define sozinho todas as cores (sem classes de cor da variante).
const STATE: Record<Exclude<GameButtonState, "idle">, string> = {
  correct:
    "border-ok bg-ok text-navy-deep shadow-[0_5px_0_var(--ok-deep)] active:shadow-[0_1px_0_var(--ok-deep)]",
  wrong:
    "border-red bg-red text-white shadow-[0_5px_0_var(--red-deep)] active:shadow-[0_1px_0_var(--red-deep)] motion-safe:animate-[game-shake_0.35s]",
  selected:
    "border-gold bg-white/15 text-white shadow-[0_5px_0_var(--gold-deep)] active:shadow-[0_1px_0_var(--gold-deep)]",
};

export function GameButton({
  variant,
  size = "md",
  state = "idle",
  className = "",
  type = "button",
  ...rest
}: GameButtonProps) {
  const classes = [BASE, SIZE[size], state === "idle" ? VARIANT[variant] : STATE[state], className]
    .filter(Boolean)
    .join(" ");
  return <button type={type} className={classes} {...rest} />;
}
