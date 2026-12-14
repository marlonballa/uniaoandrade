import type { StudyCardInfo } from "@/lib/graduation/study-cards";
import { StudyCard } from "./StudyCard";

const POSE = [
  "-rotate-[10deg] -translate-x-[46px] lg:group-hover:-rotate-[14deg] lg:group-hover:-translate-x-[70px]",
  "rotate-[9deg] translate-x-[46px] lg:group-hover:rotate-[13deg] lg:group-hover:translate-x-[70px]",
  "rotate-0 translate-x-0",
];

/** Leque de até 3 cartas; abre no hover em lg. */
export function CardDeck({ cards, className = "" }: { cards: readonly StudyCardInfo[]; className?: string }) {
  const shown = cards.slice(0, 3);
  // A carta do meio (sem giro) fica por cima das duas laterais.
  const poses = shown.length === 1 ? [POSE[2]] : shown.length === 2 ? [POSE[0], POSE[1]] : [POSE[0], POSE[1], POSE[2]];
  return (
    <div className={`group relative mx-auto my-4 h-[300px] w-full lg:h-[380px] ${className}`.trim()}>
      {shown.map((card, index) => (
        <div
          key={card.itemId}
          className={`absolute left-1/2 top-1/2 -ml-[98px] -mt-[134px] transition-transform duration-[350ms] ease-[cubic-bezier(0.2,0.9,0.3,1)] ${poses[index]}`}
          style={{ zIndex: index + 1 }}
        >
          <StudyCard card={card} size="md" />
        </div>
      ))}
    </div>
  );
}
