"use client";

import { useMemo, useRef, useState } from "react";
import type { PairExercise } from "@/lib/graduation/study-types";
import { FeedbackSheet } from "./game/FeedbackSheet";
import { GameIcon } from "./game/GameIcons";
import { QuestionCard } from "./game/QuestionCard";
import { vibrate } from "./game/haptics";
import {
  ADVANCE_MS,
  DEFERRED_ADVANCE_MS,
  ExerciseStage,
  categoryNameOf,
  shuffleForExercise,
  useLater,
  useResponseTimer,
  type ExerciseComponentProps,
  type ExerciseResult,
} from "./ExerciseShared";

const MAX_WRONG_ATTEMPTS = 4;
const FLIP_BACK_MS = 900;

type Card = { key: string; pair: number; text: string };
type Phase = "playing" | "correct" | "wrong" | "registered";

export default function MemoryExercise({
  exercise,
  feedbackMode,
  onAnswer,
  cards: catalog,
  onCorrect,
  counter,
}: ExerciseComponentProps<PairExercise>) {
  const elapsed = useResponseTimer();
  const later = useLater();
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
  const [mismatch, setMismatch] = useState(false);
  const [phase, setPhase] = useState<Phase>("playing");
  const resultRef = useRef<ExerciseResult | null>(null);
  // Trava síncrona: depois da resposta registrada, nenhum toque conta.
  const finishedRef = useRef(false);
  const groupRef = useRef<HTMLDivElement>(null);

  const immediate = feedbackMode === "immediate";
  const categoryName = categoryNameOf(
    catalog,
    exercise.categoryId,
    exercise.pairs.map((pair) => pair.itemId),
  );

  function finish() {
    finishedRef.current = true;
    // Errar cartas é parte do jogo da memória: nenhum item fica marcado como errado.
    const result: ExerciseResult = {
      correct: wrongAttempts <= MAX_WRONG_ATTEMPTS,
      responseMs: elapsed(),
      wrongItemIds: [],
    };
    resultRef.current = result;
    if (!immediate) {
      setPhase("registered");
      later(() => onAnswer(result), DEFERRED_ADVANCE_MS);
    } else if (result.correct) {
      setPhase("correct");
      vibrate("correct");
      if (groupRef.current) onCorrect?.(groupRef.current);
      later(() => onAnswer(result), ADVANCE_MS);
    } else {
      setPhase("wrong");
      vibrate("wrong");
    }
  }

  function flip(cardIndex: number) {
    if (finishedRef.current || phase !== "playing" || locked || open.includes(cardIndex) || matched.has(cards[cardIndex].pair)) return;
    const nextOpen = [...open, cardIndex];
    setOpen(nextOpen);
    if (nextOpen.length < 2) return;

    const [a, b] = nextOpen;
    if (cards[a].pair === cards[b].pair) {
      const next = new Set(matched);
      next.add(cards[a].pair);
      setMatched(next);
      setOpen([]);
      if (next.size === exercise.pairs.length) finish();
    } else {
      setWrongAttempts((value) => value + 1);
      setLocked(true);
      setMismatch(true);
      vibrate("wrong");
      later(() => {
        setOpen([]);
        setLocked(false);
        setMismatch(false);
      }, FLIP_BACK_MS);
    }
  }

  const status = mismatch
    ? "Esse par não combina."
    : `${matched.size} de ${exercise.pairs.length} pares encontrados`;
  const allPairs = exercise.pairs.map((pair) => `${pair.left} = ${pair.right}`).join(" · ");

  return (
    <>
      <ExerciseStage
        single
        glow={phase === "correct"}
        announcement={phase === "correct" ? "Correto" : phase === "registered" ? "Resposta registrada" : status}
        question={
          <QuestionCard categoryName={categoryName} counter={counter} ask={exercise.prompt} title="Vire duas cartas por vez" />
        }
      >
        <div ref={groupRef} className="grid grid-cols-4 gap-2 lg:gap-3">
          {cards.map((card, index) => {
            const isMatched = matched.has(card.pair);
            const faceUp = isMatched || open.includes(index);
            const isWrong = mismatch && !isMatched && open.includes(index);
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => flip(index)}
                aria-disabled={isMatched || undefined}
                aria-label={faceUp ? card.text : `Carta ${index + 1}, virada para baixo`}
                className="aspect-[3/4] min-h-[96px] w-full rounded-2xl [perspective:800px] focus-visible:outline-2! focus-visible:outline-offset-4! focus-visible:outline-paper!"
              >
                <span
                  className={`relative block size-full transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1)] [transform-style:preserve-3d] motion-reduce:transition-none ${
                    faceUp ? "[transform:rotateY(180deg)]" : ""
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 grid place-items-center rounded-2xl border-2 border-white/15 bg-navy-light text-gold shadow-[0_5px_0_rgb(0_0_0/0.4)] [backface-visibility:hidden]"
                  >
                    <GameIcon name="cards" className="size-7" />
                  </span>
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 grid place-items-center overflow-hidden rounded-2xl border-[3px] ${isWrong ? "bg-[color-mix(in_oklab,var(--red)_14%,var(--paper))]" : "bg-paper"} p-1.5 text-center text-[11px] font-bold leading-tight text-ink [backface-visibility:hidden] [transform:rotateY(180deg)] lg:text-[13px] ${
                      isMatched
                        ? "border-ok"
                        : isWrong
                          ? "border-red motion-safe:animate-[game-shake_0.35s]"
                          : "border-gold"
                    }`}
                  >
                    <span className="break-words [hyphens:auto]">{card.text}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p aria-hidden="true" className="mt-4 text-sm text-white/70">
          {status}
        </p>
      </ExerciseStage>
      {immediate ? (
        <FeedbackSheet
          open={phase === "wrong"}
          correctLabel={allPairs}
          videoId={null}
          onContinue={() => {
            if (resultRef.current) onAnswer(resultRef.current);
          }}
        />
      ) : null}
    </>
  );
}
