import type { ReactNode } from "react";

export type GameIconName =
  | "kick"
  | "shield"
  | "form"
  | "fist"
  | "hand"
  | "trophy"
  | "flame"
  | "cards"
  | "close"
  | "play"
  | "check"
  | "cross";

const PATHS: Record<GameIconName, ReactNode> = {
  kick: (
    <>
      <circle cx="7" cy="4.5" r="2" />
      <path d="M7 7.5v6l-3.5 6.5M7 13.5l4 2 9-3.5M7 9.5l5-1.5" />
    </>
  ),
  shield: <path d="M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6z" />,
  form: (
    <>
      <circle cx="12" cy="4.5" r="2" />
      <path d="M12 7.5v6M12 9.5l-6.5-2M12 9.5l6.5 2M12 13.5l-4 6.5M12 13.5l4 6.5" />
    </>
  ),
  fist: (
    <>
      <path d="M7 11V7.5a1.5 1.5 0 013 0V11M10 9V6.5a1.5 1.5 0 013 0V10M13 9.5V7.5a1.5 1.5 0 013 0V12" />
      <path d="M7 11a1.5 1.5 0 00-3 0v1.5c0 4.4 2.5 7.5 6.5 7.5h1c3.6 0 5.5-2.7 5.5-6V12a1.5 1.5 0 00-3 0" />
    </>
  ),
  hand: (
    <>
      <path d="M8 12V5.5a1.5 1.5 0 013 0V11M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v7" />
      <path d="M8 12l-1.8-2.2a1.5 1.5 0 00-2.3 1.9L7 17c1.2 2.2 3 3 5 3h1.5c3 0 4.5-2 4.5-5v-2" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 01-8 0zM8 6H5v1.5A3.5 3.5 0 008.5 11M16 6h3v1.5a3.5 3.5 0 01-3.5 3.5" />
      <path d="M12 13v4M8.5 20h7M10 17h4" />
    </>
  ),
  flame: (
    <path d="M12 3c.5 3-3.5 5-3.5 9.2A3.5 3.5 0 0012 15.7a3.5 3.5 0 003.5-3.5c0-1.2-.4-2-1-2.8.1 1.4-.6 2.3-1.5 2.3C12.6 11.7 14 7 12 3zM12 21c-3.6 0-6.5-2.6-6.5-6" />
  ),
  cards: (
    <>
      <rect x="4" y="6" width="11" height="14" rx="2" />
      <path d="M9 3.5h7.5a2 2 0 012 2V16" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  play: <path d="M8 5.5v13l11-6.5z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  cross: <path d="M6 6l12 12M18 6L6 18" />,
};

export function GameIcon({ name, className }: { name: GameIconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className ?? "size-6"}
    >
      {PATHS[name]}
    </svg>
  );
}
