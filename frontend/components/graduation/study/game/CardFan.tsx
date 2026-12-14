import type { StudyCardInfo } from "@/lib/graduation/study-cards";
import { StudyCard } from "./StudyCard";

/** Cartas ganhas no fim do bloco, abertas em leque. */
export function CardFan({ cards, className = "" }: { cards: readonly StudyCardInfo[]; className?: string }) {
  const count = cards.length;
  const step = count > 1 ? Math.min(46, 260 / (count - 1)) : 0;
  return (
    <div className={`relative my-1.5 h-[230px] w-full ${className}`.trim()}>
      {cards.map((card, index) => {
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
    </div>
  );
}
