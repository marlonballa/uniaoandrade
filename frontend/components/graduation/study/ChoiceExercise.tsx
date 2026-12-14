"use client";

import { useState } from "react";
import { YouTubeEmbedModal } from "@/components/graduation/MediaModals";
import type { SingleAnswerExercise } from "@/lib/graduation/study-types";
import {
  ExerciseFrame,
  FeedbackPanel,
  PlayIcon,
  useResponseTimer,
  type ExerciseComponentProps,
} from "./ExerciseShared";
import StudyMediaView from "./StudyMediaView";

const TAGS: Record<SingleAnswerExercise["format"], string> = {
  choice: "Qual é a resposta?",
  "media-to-name": "Qual é o movimento?",
  "name-to-media": "Qual é o vídeo?",
};

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export default function ChoiceExercise({
  exercise,
  feedbackMode,
  onAnswer,
}: ExerciseComponentProps<SingleAnswerExercise>) {
  const elapsed = useResponseTimer();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedMs, setSelectedMs] = useState<number | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);

  const immediate = feedbackMode === "immediate";
  const revealed = immediate && selectedId !== null;
  const correct = selectedId === exercise.correctOptionId;
  const correctIndex = exercise.options.findIndex((option) => option.id === exercise.correctOptionId);
  const correctOption = exercise.options[correctIndex];
  const isMediaGrid = exercise.format === "name-to-media";
  // Na grade de mídia as opções aparecem por letra; o feedback usa a mesma letra.
  const correctAnswerText = isMediaGrid
    ? `Opção ${LETTERS[correctIndex] ?? correctIndex + 1}`
    : correctOption?.label;
  const videoId = exercise.itemVideoId;

  function select(optionId: string) {
    if (revealed) return;
    setSelectedId(optionId);
    // No modo imediato, o tempo é medido na seleção (sem contar a leitura do feedback).
    if (immediate) setSelectedMs(elapsed());
  }

  function submit() {
    if (selectedId === null) return;
    onAnswer({ correct, responseMs: immediate ? (selectedMs ?? elapsed()) : elapsed() });
  }

  return (
    <ExerciseFrame
      tag={TAGS[exercise.format]}
      prompt={exercise.prompt}
      footer={
        revealed ? (
          <FeedbackPanel
            tone={correct ? "correct" : "wrong"}
            title={correct ? "Correto" : "Resposta certa:"}
            answer={correct ? undefined : correctAnswerText}
            onWatchVideo={videoId ? () => setVideoOpen(true) : undefined}
            actionLabel="Continuar"
            onAction={submit}
          />
        ) : immediate ? null : (
          <FeedbackPanel
            tone="neutral"
            actionLabel="Próxima"
            onAction={submit}
            actionDisabled={selectedId === null}
          />
        )
      }
    >
      {exercise.promptMedia ? (
        <div className="mb-4">
          <StudyMediaView media={exercise.promptMedia} size="prompt" label={exercise.prompt} />
        </div>
      ) : null}

      <div
        role="radiogroup"
        aria-label="Alternativas"
        className={isMediaGrid ? "grid grid-cols-2 gap-3" : "flex flex-col gap-3"}
      >
        {exercise.options.map((option, index) => {
          const selected = selectedId === option.id;
          const isRight = revealed && option.id === exercise.correctOptionId;
          const isWrong = revealed && selected && !isRight;
          const border = isRight
            ? "border-navy ring-2 ring-navy"
            : isWrong
              ? "border-red-deep ring-2 ring-red-deep"
              : selected
                ? "border-navy ring-2 ring-navy"
                : "border-line hover:border-navy-light";
          return (
            <div key={option.id} className="relative">
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={revealed}
                onClick={() => select(option.id)}
                className={`flex w-full rounded-xl border bg-white text-left font-sans text-base text-ink transition-colors disabled:cursor-default ${border} ${
                  isMediaGrid
                    ? "flex-col gap-2 p-2 pb-3"
                    : "min-h-[52px] items-center px-4 py-3"
                }`}
              >
                {isMediaGrid && option.media ? (
                  <span className="pointer-events-none block">
                    <StudyMediaView
                      bare
                      media={option.media}
                      size="option"
                      label={`Opção ${LETTERS[index] ?? index + 1}`}
                    />
                  </span>
                ) : null}
                <span className={isMediaGrid ? "px-1 font-semibold" : ""}>
                  {isMediaGrid ? `Opção ${LETTERS[index] ?? index + 1}` : option.label}
                </span>
                {isRight ? <span className="sr-only"> (resposta certa)</span> : null}
                {isWrong ? <span className="sr-only"> (sua resposta, incorreta)</span> : null}
              </button>
              {isMediaGrid && option.media?.kind === "video" ? (
                <MediaPlayOverlay
                  videoId={option.media.videoId}
                  label={`Opção ${LETTERS[index] ?? index + 1}`}
                />
              ) : null}
            </div>
          );
        })}
      </div>

      {videoOpen && videoId ? (
        <YouTubeEmbedModal videoId={videoId} title={exercise.prompt} onClose={() => setVideoOpen(false)} />
      ) : null}
    </ExerciseFrame>
  );
}

/**
 * O botão de play precisa ficar fora do botão de seleção (HTML não permite botão
 * dentro de botão), então é sobreposto ao canto da miniatura.
 */
function MediaPlayOverlay({ videoId, label }: { videoId: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Assistir ao vídeo da ${label}`}
        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-navy-deep/85 text-paper transition-colors hover:bg-navy"
      >
        <PlayIcon />
      </button>
      {open ? <YouTubeEmbedModal videoId={videoId} title={label} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
