import type { StudyCardInfo } from "@/lib/graduation/study-cards";
import { StudyCard } from "./StudyCard";

/** Cartas ganhas no fim do bloco, abertas em leque. */
const MAX_FAN = 7;

export function CardFan({ cards, className = "" }: { cards: readonly StudyCardInfo[]; className?: string }) {
  const extra = Math.max(0, cards.length - MAX_FAN);
  const shown = extra > 0 ? cards.slice(0, MAX_FAN) : cards;
  const count = shown.length;
  const step = count > 1 ? Math.min(52, 260 / (count - 1)) : 0;
  return (
    <div className={`relative my-1.5 h-[230px] w-full ${className}`.trim()}>
      {shown.map((card, index) => {
        const offset = index - (count - 1) / 2;
        return (
          <div
            key={card.itemId}
            className="absolute left-1/2 top-1/2 -ml-[70px] -mt-[95px]"
            style={{
              zIndex: index + 1,
              transform: `translateX(${offset * step}px) rotate(${offset * 4}deg)`,
            }}
          >
            <StudyCard card={card} size="sm" />
          </div>
        );
      })}
      {extra > 0 ? (
        <span className="absolute bottom-0 right-2 z-20 rounded-full bg-gold px-3 py-1 font-sans text-sm font-black text-ink shadow-[0_3px_0_rgb(0_0_0/0.35)]">
          +{extra}
        </span>
      ) : null}
    </div>
  );
}
