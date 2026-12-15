"use client";

import { useMemo, useRef, useState } from "react";
import type { OrderExercise as OrderExerciseData } from "@/lib/graduation/study-types";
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

type Phase = "playing" | "correct" | "wrong" | "registered";

export default function OrderExercise({
  exercise,
  feedbackMode,
  onAnswer,
  cards,
  onCorrect,
  counter,
}: ExerciseComponentProps<OrderExerciseData>) {
  const elapsed = useResponseTimer();
  const later = useLater();
  const bank = useMemo(() => {
    const indices = exercise.steps.map((_, index) => index);
    const mixed = shuffleForExercise(indices, exercise.id, 4);
    // Evita abrir o exercício já na ordem certa.
    const alreadySorted = mixed.length > 1 && mixed.every((value, index) => value === index);
    return alreadySorted ? [...mixed.slice(1), mixed[0]] : mixed;
  }, [exercise.steps, exercise.id]);

  // slots[i] = índice do passo (na ordem correta) colocado na posição i, ou null.
  const [slots, setSlots] = useState<(number | null)[]>(() => exercise.steps.map(() => null));
  const [phase, setPhase] = useState<Phase>("playing");
  const resultRef = useRef<ExerciseResult | null>(null);
  // Trava síncrona: depois da resposta registrada, nenhum toque conta.
  const finishedRef = useRef(false);
  const groupRef = useRef<HTMLDivElement>(null);

  const immediate = feedbackMode === "immediate";
  const categoryName = categoryNameOf(
    cards,
    exercise.categoryId,
    exercise.steps.map((step) => step.itemId),
  );

  function verify(filled: (number | null)[]) {
    finishedRef.current = true;
    const result: ExerciseResult = {
      correct: filled.every((value, index) => value === index),
      responseMs: elapsed(),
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

  /** Toque numa carta sem número: entra na próxima posição livre. Com número: sai da fila. */
  function tap(stepIndex: number) {
    if (finishedRef.current || phase !== "playing") return;
    const slot = slots.indexOf(stepIndex);
    if (slot !== -1) {
      setSlots(slots.map((value, index) => (index === slot ? null : value)));
      return;
    }
    const free = slots.indexOf(null);
    if (free === -1) return;
    const next = slots.map((value, index) => (index === free ? stepIndex : value));
    setSlots(next);
    // Com a última carta na fila, a ordem é conferida na hora.
    if (!next.includes(null)) verify(next);
  }

  function stateOf(stepIndex: number): GameButtonState {
    const slot = slots.indexOf(stepIndex);
    if (phase === "correct") return "correct";
    if (phase === "wrong") return slot === stepIndex ? "correct" : "wrong";
    return slot === -1 ? "idle" : "selected";
  }

  const placedCount = slots.filter((value) => value !== null).length;
  const correctOrder = exercise.steps.map((step, index) => `${index + 1}. ${step.label}`).join(" → ");

  return (
    <>
      <ExerciseStage
        single
        glow={phase === "correct"}
        announcement={
          phase === "correct"
            ? "Correto"
            : phase === "registered"
              ? "Resposta registrada"
              : `${placedCount} de ${exercise.steps.length} na fila`
        }
        question={
          <QuestionCard
            categoryName={categoryName}
            counter={counter}
            ask={exercise.prompt}
            title="Toque nas cartas na ordem certa"
          />
        }
      >
        <div ref={groupRef} role="group" aria-label="Cartas para ordenar" className="grid gap-3">
          {bank.map((stepIndex) => {
            const slot = slots.indexOf(stepIndex);
            const state = stateOf(stepIndex);
            return (
              <GameButton
                key={stepIndex}
                variant="ghost"
                state={state}
                aria-disabled={phase !== "playing" || undefined}
                aria-label={
                  slot === -1
                    ? exercise.steps[stepIndex].label
                    : `${exercise.steps[stepIndex].label}, posição ${slot + 1}. Toque para tirar da fila.`
                }
                onClick={() => tap(stepIndex)}
                className="w-full justify-start gap-3 text-left"
              >
                <span
                  aria-hidden="true"
                  className={`grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-black ${
                    slot === -1 ? "border border-dashed border-white/40 text-white/50" : "bg-gold text-navy-deep"
                  }`}
                >
                  {slot === -1 ? "" : slot + 1}
                </span>
                <span className="min-w-0 break-words">{exercise.steps[stepIndex].label}</span>
              </GameButton>
            );
          })}
        </div>
      </ExerciseStage>
      {immediate ? (
        <FeedbackSheet
          open={phase === "wrong"}
          correctLabel={correctOrder}
          videoId={null}
          onContinue={() => {
            if (resultRef.current) onAnswer(resultRef.current);
          }}
        />
      ) : null}
    </>
  );
}
