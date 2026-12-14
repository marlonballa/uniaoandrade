"use client";

import { useMemo, useState } from "react";
import type { OrderExercise as OrderExerciseData } from "@/lib/graduation/study-types";
import {
  ExerciseFrame,
  FeedbackPanel,
  shuffleForExercise,
  useResponseTimer,
  type ExerciseComponentProps,
} from "./ExerciseShared";

export default function OrderExercise({
  exercise,
  feedbackMode,
  onAnswer,
}: ExerciseComponentProps<OrderExerciseData>) {
  const elapsed = useResponseTimer();
  const bank = useMemo(() => {
    const indices = exercise.steps.map((_, index) => index);
    const mixed = shuffleForExercise(indices, exercise.id, 4);
    // Evita abrir o exercício já na ordem certa.
    const alreadySorted = mixed.length > 1 && mixed.every((value, index) => value === index);
    return alreadySorted ? [...mixed.slice(1), mixed[0]] : mixed;
  }, [exercise.steps, exercise.id]);

  // slots[i] = índice do passo (na ordem correta) colocado no espaço i, ou null.
  const [slots, setSlots] = useState<(number | null)[]>(() => exercise.steps.map(() => null));
  const [checked, setChecked] = useState<{ correct: boolean; responseMs: number } | null>(null);

  const placed = new Set(slots.filter((value): value is number => value !== null));
  const full = placed.size === exercise.steps.length;
  const immediate = feedbackMode === "immediate";

  function place(stepIndex: number) {
    if (checked) return;
    const free = slots.indexOf(null);
    if (free === -1) return;
    setSlots(slots.map((value, index) => (index === free ? stepIndex : value)));
  }

  function release(slotIndex: number) {
    if (checked || slots[slotIndex] === null) return;
    setSlots(slots.map((value, index) => (index === slotIndex ? null : value)));
  }

  function verify() {
    if (!full || checked) return;
    const correct = slots.every((value, index) => value === index);
    const result = { correct, responseMs: elapsed() };
    if (immediate) {
      setChecked(result);
    } else {
      onAnswer(result);
    }
  }

  return (
    <ExerciseFrame
      tag="Ordene"
      prompt={exercise.prompt}
      footer={
        checked ? (
          <FeedbackPanel
            tone={checked.correct ? "correct" : "wrong"}
            title={checked.correct ? "Correto" : "Ordem certa:"}
            answer={checked.correct ? undefined : exercise.steps.map((step) => step.label).join(" → ")}
            note={checked.correct ? undefined : "Este exercício volta no fim do bloco."}
            actionLabel="Continuar"
            onAction={() => onAnswer(checked)}
          />
        ) : (
          <FeedbackPanel
            tone="neutral"
            actionLabel={immediate ? "Verificar" : "Próxima"}
            onAction={verify}
            actionDisabled={!full}
          />
        )
      }
    >
      <ol className="flex flex-col gap-2" aria-label="Sua ordem">
        {slots.map((stepIndex, slotIndex) => {
          const wrongSlot = checked && !checked.correct && stepIndex !== slotIndex;
          return (
            <li key={slotIndex}>
              <button
                type="button"
                onClick={() => release(slotIndex)}
                disabled={stepIndex === null || checked !== null}
                aria-label={
                  stepIndex === null
                    ? `Espaço ${slotIndex + 1}, vazio`
                    : `Espaço ${slotIndex + 1}: ${exercise.steps[stepIndex].label}. Toque para devolver.`
                }
                className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left font-sans text-[15px] transition-colors disabled:cursor-default ${
                  stepIndex === null
                    ? "border-dashed border-line bg-surface text-muted"
                    : wrongSlot
                      ? "border-red-deep bg-white text-ink ring-2 ring-red-deep"
                      : "border-navy bg-white text-ink"
                }`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy font-display text-xs text-paper">
                  {slotIndex + 1}
                </span>
                <span>{stepIndex === null ? "Toque em um passo abaixo" : exercise.steps[stepIndex].label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <p className="mb-2 mt-5 font-sans text-xs font-semibold uppercase tracking-[0.14em] text-muted">
        Passos disponíveis
      </p>
      <div className="flex flex-wrap gap-2">
        {bank.map((stepIndex) =>
          placed.has(stepIndex) ? null : (
            <button
              key={stepIndex}
              type="button"
              onClick={() => place(stepIndex)}
              className="min-h-[44px] rounded-xl border border-line bg-white px-4 py-2 font-sans text-[15px] text-ink transition-colors hover:border-navy-light"
            >
              {exercise.steps[stepIndex].label}
            </button>
          ),
        )}
      </div>
    </ExerciseFrame>
  );
}
