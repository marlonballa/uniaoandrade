"use client";

import { useMemo, useRef, useState } from "react";
import type { PairExercise } from "@/lib/graduation/study-types";
import { FeedbackSheet } from "./game/FeedbackSheet";
import { GameButton, type GameButtonState } from "./game/GameButton";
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

type Side = "L" | "R";
type Phase = "playing" | "correct" | "wrong" | "registered";

const FLASH_MS = 600;

export default function MatchExercise({
  exercise,
  feedbackMode,
  onAnswer,
  cards,
  onCorrect,
  counter,
}: ExerciseComponentProps<PairExercise>) {
  const elapsed = useResponseTimer();
  const later = useLater();
  const indices = useMemo(() => exercise.pairs.map((_, index) => index), [exercise.pairs]);
  const leftOrder = useMemo(() => shuffleForExercise(indices, exercise.id, 1), [indices, exercise.id]);
  const rightOrder = useMemo(() => shuffleForExercise(indices, exercise.id, 2), [indices, exercise.id]);

  const [pick, setPick] = useState<{ side: Side; index: number } | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [flash, setFlash] = useState<{ left: number; right: number } | null>(null);
  // Só os itens dos pares trocados contam como erro.
  const [wrongItemIds, setWrongItemIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>("playing");
  const resultRef = useRef<ExerciseResult | null>(null);
  // Trava síncrona: depois da resposta registrada, nenhum toque conta.
  const finishedRef = useRef(false);
  const groupRef = useRef<HTMLDivElement>(null);

  const immediate = feedbackMode === "immediate";
  const categoryName = categoryNameOf(
    cards,
    exercise.categoryId,
    exercise.pairs.map((pair) => pair.itemId),
  );

  function finish(wrongIds: string[]) {
    finishedRef.current = true;
    const result: ExerciseResult = { correct: wrongIds.length === 0, responseMs: elapsed(), wrongItemIds: wrongIds };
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
    }
  }

  function tap(side: Side, index: number) {
    if (finishedRef.current || phase !== "playing" || flash || done.has(index)) return;
    if (!pick || pick.side === side) {
      setPick(pick && pick.side === side && pick.index === index ? null : { side, index });
      return;
    }
    const left = side === "L" ? index : pick.index;
    const right = side === "R" ? index : pick.index;
    setPick(null);
    if (left === right) {
      const next = new Set(done);
      next.add(left);
      setDone(next);
      if (next.size === exercise.pairs.length) finish(wrongItemIds);
    } else {
      const swapped = [exercise.pairs[left].itemId, exercise.pairs[right].itemId];
      setWrongItemIds((ids) => [...new Set([...ids, ...swapped])]);
      setFlash({ left, right });
      vibrate("wrong");
      later(() => setFlash(null), FLASH_MS);
    }
  }

  function stateOf(side: Side, index: number): GameButtonState {
    if (done.has(index)) return "correct";
    if (flash && (side === "L" ? flash.left : flash.right) === index) return "wrong";
    if (pick && pick.side === side && pick.index === index) return "selected";
    return "idle";
  }

  const wrongSet = new Set(wrongItemIds);
  const swappedLabel = exercise.pairs
    .filter((pair) => wrongSet.has(pair.itemId))
    .map((pair) => `${pair.left} = ${pair.right}`)
    .join(" · ");

  const status = flash
    ? "Esse par não combina. Tente de novo."
    : `${done.size} de ${exercise.pairs.length} pares feitos`;

  function column(side: Side, order: number[]) {
    return (
      <div className="flex flex-col gap-2.5">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/60">{side === "L" ? exercise.leftLabel : exercise.rightLabel}</p>
        {order.map((index) => {
          const state = stateOf(side, index);
          const isDone = done.has(index);
          const text = side === "L" ? exercise.pairs[index].left : exercise.pairs[index].right;
          return (
            <GameButton
              key={index}
              variant="ghost"
              state={state}
              aria-pressed={state === "selected"}
              aria-disabled={isDone || phase !== "playing" || undefined}
              tabIndex={isDone ? -1 : undefined}
              onClick={() => tap(side, index)}
              className={`min-h-[58px] w-full px-3 py-3 text-sm ${
                isDone
                  ? "pointer-events-none motion-safe:scale-90 motion-safe:opacity-0 motion-safe:transition-[opacity,transform] motion-safe:delay-200 motion-safe:duration-300"
                  : ""
              }`}
            >
              <span className="min-w-0 break-words">{text}</span>
              {isDone ? <span className="sr-only"> (par feito)</span> : null}
            </GameButton>
          );
        })}
      </div>
    );
  }

  return (
    <>
      <ExerciseStage
        single
        glow={phase === "correct"}
        announcement={phase === "correct" ? "Correto" : phase === "registered" ? "Resposta registrada" : status}
        question={
          <QuestionCard
            categoryName={categoryName}
            counter={counter}
            ask={exercise.prompt}
            title="Toque em um nome e depois na tradução"
          />
        }
      >
        <div ref={groupRef} className="grid grid-cols-2 gap-2.5">
          {column("L", leftOrder)}
          {column("R", rightOrder)}
        </div>
        <p aria-hidden="true" className="mt-4 text-sm text-white/70">
          {status}
        </p>
      </ExerciseStage>
      {immediate ? (
        <FeedbackSheet
          open={phase === "wrong"}
          correctLabel={swappedLabel}
          videoId={null}
          onContinue={() => {
            if (resultRef.current) onAnswer(resultRef.current);
          }}
        />
      ) : null}
    </>
  );
}
