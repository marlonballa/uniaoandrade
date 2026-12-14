"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PairExercise } from "@/lib/graduation/study-types";
import {
  ExerciseFrame,
  FeedbackPanel,
  shuffleForExercise,
  useResponseTimer,
  type ExerciseComponentProps,
} from "./ExerciseShared";

const MAX_WRONG_ATTEMPTS = 4;

type Card = { key: string; pair: number; text: string };

export default function MemoryExercise({
  exercise,
  feedbackMode,
  onAnswer,
}: ExerciseComponentProps<PairExercise>) {
  const elapsed = useResponseTimer();
  const cards = useMemo(() => {
    const all: Card[] = exercise.pairs.flatMap((pair, index) => [
      { key: `${index}-l`, pair: index, text: pair.left },
      { key: `${index}-r`, pair: index, text: pair.right },
    ]);
    return shuffleForExercise(all, exercise.id, 3);
  }, [exercise.pairs, exercise.id]);

  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [locked, setLocked] = useState(false);
  const [finalMs, setFinalMs] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const finished = matched.size === exercise.pairs.length;
  const correct = wrongAttempts <= MAX_WRONG_ATTEMPTS;
  const immediate = feedbackMode === "immediate";

  function flip(cardIndex: number) {
    if (locked || finished || open.includes(cardIndex) || matched.has(cards[cardIndex].pair)) return;
    const nextOpen = [...open, cardIndex];
    setOpen(nextOpen);
    if (nextOpen.length < 2) return;

    const [a, b] = nextOpen;
    if (cards[a].pair === cards[b].pair) {
      const next = new Set(matched);
      next.add(cards[a].pair);
      setMatched(next);
      setOpen([]);
      if (next.size === exercise.pairs.length) setFinalMs(elapsed());
    } else {
      setWrongAttempts((value) => value + 1);
      setLocked(true);
      timer.current = setTimeout(() => {
        setOpen([]);
        setLocked(false);
      }, 900);
    }
  }

  return (
    <ExerciseFrame
      tag="Memória"
      prompt={exercise.prompt}
      footer={
        finished ? (
          <FeedbackPanel
            tone={immediate ? (correct ? "correct" : "almost") : "neutral"}
            title={immediate ? (correct ? "Correto" : "Quase") : undefined}
            note={
              immediate && !correct ? "Todos os pares foram encontrados, com várias tentativas." : undefined
            }
            actionLabel={immediate ? "Continuar" : "Próxima"}
            // Errar cartas é parte do jogo da memória: nenhum item fica marcado como errado.
            onAction={() => onAnswer({ correct, responseMs: finalMs ?? elapsed(), wrongItemIds: [] })}
          />
        ) : null
      }
    >
      <div className="grid grid-cols-4 gap-2">
        {cards.map((card, index) => {
          const isMatched = matched.has(card.pair);
          const faceUp = isMatched || open.includes(index);
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => flip(index)}
              disabled={isMatched}
              aria-label={faceUp ? card.text : "Carta virada para baixo"}
              className={`flex aspect-[3/4] min-h-[72px] items-center justify-center rounded-xl border p-1 text-center transition-colors disabled:cursor-default ${
                faceUp
                  ? isMatched
                    ? "border-navy bg-navy/5 font-sans text-[12px] font-semibold leading-tight text-navy"
                    : "border-navy-light bg-white font-sans text-[12px] font-semibold leading-tight text-ink"
                  : "border-navy-deep bg-navy font-brand text-lg text-paper hover:bg-navy-light"
              }`}
            >
              {faceUp ? <span className="break-words">{card.text}</span> : <span aria-hidden="true">UA</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-4 font-sans text-sm text-muted" aria-live="polite">
        {matched.size} de {exercise.pairs.length} pares encontrados
      </p>
    </ExerciseFrame>
  );
}
