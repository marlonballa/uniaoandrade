"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PairExercise } from "@/lib/graduation/study-types";
import {
  CheckIcon,
  ExerciseFrame,
  FeedbackPanel,
  shuffleForExercise,
  useResponseTimer,
  type ExerciseComponentProps,
} from "./ExerciseShared";

export default function MatchExercise({
  exercise,
  feedbackMode,
  onAnswer,
}: ExerciseComponentProps<PairExercise>) {
  const elapsed = useResponseTimer();
  const indices = useMemo(() => exercise.pairs.map((_, index) => index), [exercise.pairs]);
  const leftOrder = useMemo(() => shuffleForExercise(indices, exercise.id, 1), [indices, exercise.id]);
  const rightOrder = useMemo(() => shuffleForExercise(indices, exercise.id, 2), [indices, exercise.id]);

  const [leftPick, setLeftPick] = useState<number | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [flash, setFlash] = useState<{ left: number; right: number } | null>(null);
  // Só os itens dos pares trocados contam como erro.
  const [wrongItemIds, setWrongItemIds] = useState<string[]>([]);
  const hadMistake = wrongItemIds.length > 0;
  const [finalMs, setFinalMs] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const finished = done.size === exercise.pairs.length;

  function pickRight(rightIndex: number) {
    if (leftPick === null || flash || finished) return;
    if (leftPick === rightIndex) {
      const next = new Set(done);
      next.add(rightIndex);
      setDone(next);
      setLeftPick(null);
      if (next.size === exercise.pairs.length) setFinalMs(elapsed());
    } else {
      const swapped = [exercise.pairs[leftPick].itemId, exercise.pairs[rightIndex].itemId];
      setWrongItemIds((ids) => [...new Set([...ids, ...swapped])]);
      setFlash({ left: leftPick, right: rightIndex });
      setLeftPick(null);
      timer.current = setTimeout(() => setFlash(null), 700);
    }
  }

  function pickLeft(leftIndex: number) {
    if (done.has(leftIndex) || flash || finished) return;
    setLeftPick(leftIndex === leftPick ? null : leftIndex);
  }

  const immediate = feedbackMode === "immediate";

  return (
    <ExerciseFrame
      tag="Relação"
      prompt={exercise.prompt}
      footer={
        finished ? (
          <FeedbackPanel
            tone={immediate ? (hadMistake ? "almost" : "correct") : "neutral"}
            title={immediate ? (hadMistake ? "Quase" : "Correto") : undefined}
            note={immediate ? (hadMistake ? "Todos os pares foram feitos, com algumas trocas." : undefined) : undefined}
            actionLabel={immediate ? "Continuar" : "Próxima"}
            onAction={() => onAnswer({ correct: !hadMistake, responseMs: finalMs ?? elapsed(), wrongItemIds })}
          />
        ) : null
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <p className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-muted">Coreano</p>
        <p className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-muted">Português</p>
        <div className="flex flex-col gap-3">
          {leftOrder.map((index) => {
            const isDone = done.has(index);
            const selected = leftPick === index;
            const wrong = flash?.left === index;
            return (
              <button
                key={index}
                type="button"
                disabled={isDone}
                aria-pressed={selected}
                onClick={() => pickLeft(index)}
                className={`flex min-h-[52px] w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left font-sans text-[15px] text-ink transition-colors ${
                  isDone
                    ? "border-navy bg-navy/5 text-navy"
                    : wrong
                      ? "border-red-deep ring-2 ring-red-deep motion-safe:animate-pulse"
                      : selected
                        ? "border-navy ring-2 ring-navy"
                        : "border-line hover:border-navy-light"
                }`}
              >
                <span>{exercise.pairs[index].left}</span>
                {isDone ? <CheckIcon /> : null}
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-3">
          {rightOrder.map((index) => {
            const isDone = done.has(index);
            const wrong = flash?.right === index;
            return (
              <button
                key={index}
                type="button"
                disabled={isDone || leftPick === null}
                onClick={() => pickRight(index)}
                className={`flex min-h-[52px] w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left font-sans text-[15px] text-ink transition-colors disabled:cursor-default ${
                  isDone
                    ? "border-navy bg-navy/5 text-navy"
                    : wrong
                      ? "border-red-deep ring-2 ring-red-deep motion-safe:animate-pulse"
                      : "border-line enabled:hover:border-navy-light"
                }`}
              >
                <span>{exercise.pairs[index].right}</span>
                {isDone ? <CheckIcon /> : null}
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-4 font-sans text-sm text-muted" aria-live="polite">
        {flash ? "Esse par não combina. Tente de novo." : `${done.size} de ${exercise.pairs.length} pares feitos`}
      </p>
    </ExerciseFrame>
  );
}
