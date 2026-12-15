"use client";

import { useRef, useState } from "react";
import type { ChoiceOption, SingleAnswerExercise, StudyMedia } from "@/lib/graduation/study-types";
import type { StudyCardInfo } from "@/lib/graduation/study-cards";
import { FeedbackSheet } from "./game/FeedbackSheet";
import { GameButton, type GameButtonState } from "./game/GameButton";
import { GameIcon } from "./game/GameIcons";
import { isPlaceholderThumb } from "./game/InlineVideo";
import { QuestionCard } from "./game/QuestionCard";
import { vibrate } from "./game/haptics";
import {
  ADVANCE_MS,
  DEFERRED_ADVANCE_MS,
  ExerciseStage,
  categoryNameOf,
  useLater,
  useNumberKeys,
  useResponseTimer,
  type ExerciseComponentProps,
} from "./ExerciseShared";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const ASK: Record<SingleAnswerExercise["format"], string> = {
  choice: "Escolha a resposta certa",
  "media-to-name": "Qual é o nome deste movimento?",
  "name-to-media": "Toque na carta certa",
};

type Phase = "open" | "correct" | "wrong" | "registered";

export default function ChoiceExercise({
  exercise,
  feedbackMode,
  onAnswer,
  cards,
  onCorrect,
  counter,
}: ExerciseComponentProps<SingleAnswerExercise>) {
  const elapsed = useResponseTimer();
  const later = useLater();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("open");
  // Trava síncrona: um toque duplo rápido (ou tecla + toque) registra uma resposta só.
  const lockedRef = useRef(false);
  const msRef = useRef(0);
  const groupRef = useRef<HTMLDivElement>(null);

  const immediate = feedbackMode === "immediate";
  const isPick = exercise.format === "name-to-media";
  const correctIndex = exercise.options.findIndex((option) => option.id === exercise.correctOptionId);
  const correctLabel = isPick
    ? `Carta ${LETTERS[correctIndex] ?? correctIndex + 1}`
    : (exercise.options[correctIndex]?.label ?? "");
  const itemCard = cards.get(exercise.itemId);
  const categoryName = categoryNameOf(cards, exercise.categoryId, [exercise.itemId]);

  function choose(index: number, anchor?: HTMLElement) {
    const option = exercise.options[index];
    const button = anchor ?? groupRef.current?.querySelector<HTMLElement>(`[data-option="${index}"]`) ?? null;
    if (!option || lockedRef.current) return;
    lockedRef.current = true;
    msRef.current = elapsed();
    setPickedId(option.id);
    const correct = option.id === exercise.correctOptionId;
    const result = { correct, responseMs: msRef.current };

    if (!immediate) {
      setPhase("registered");
      later(() => onAnswer(result), DEFERRED_ADVANCE_MS);
      return;
    }
    if (correct) {
      setPhase("correct");
      vibrate("correct");
      if (button) onCorrect?.(button);
      later(() => onAnswer(result), ADVANCE_MS);
    } else {
      setPhase("wrong");
      vibrate("wrong");
    }
  }

  useNumberKeys(phase === "open", exercise.options.length, (index) => choose(index));

  function stateOf(option: ChoiceOption): GameButtonState {
    if (phase === "open") return "idle";
    if (phase === "registered") return option.id === pickedId ? "selected" : "idle";
    if (option.id === exercise.correctOptionId) return "correct";
    if (option.id === pickedId) return "wrong";
    return "idle";
  }

  const announcement =
    phase === "correct"
      ? "Correto"
      : phase === "registered"
        ? "Resposta registrada"
        : phase === "wrong"
          ? `Quase. Resposta certa: ${correctLabel}`
          : "";

  const question = (
    <QuestionCard
      categoryName={categoryName}
      counter={counter}
      ask={isPick ? ASK[exercise.format] : exercise.format === "media-to-name" ? exercise.prompt : ASK.choice}
      title={isPick ? (itemCard?.title ?? exercise.prompt) : exercise.format === "media-to-name" ? undefined : exercise.prompt}
      media={exercise.format === "media-to-name" ? exercise.promptMedia : null}
    />
  );

  return (
    <>
      <ExerciseStage question={question} single={isPick} announcement={announcement} glow={phase === "correct"}>
        {isPick ? (
          <div ref={groupRef} role="group" aria-label="Cartas" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {exercise.options.map((option, index) => (
              <PickCard
                key={option.id}
                index={index}
                letter={LETTERS[index] ?? String(index + 1)}
                media={option.media}
                card={cards.get(option.id)}
                state={stateOf(option)}
                locked={phase !== "open"}
                onPick={(anchor) => choose(index, anchor)}
              />
            ))}
          </div>
        ) : (
          <div ref={groupRef} role="group" aria-label="Alternativas" className="grid gap-3">
            {exercise.options.map((option, index) => {
              const state = stateOf(option);
              return (
                <GameButton
                  key={option.id}
                  data-option={index}
                  variant="ghost"
                  state={state}
                  aria-disabled={phase !== "open" || undefined}
                  onClick={(event) => choose(index, event.currentTarget)}
                  className="w-full justify-start gap-3 text-left"
                >
                  <kbd
                    aria-hidden="true"
                    className="hidden shrink-0 rounded-md border border-white/15 px-[7px] py-0.5 font-sans text-xs font-bold opacity-70 lg:inline-block"
                  >
                    {index + 1}
                  </kbd>
                  <span className="min-w-0 break-words">{option.label}</span>
                  {state === "correct" && phase !== "registered" ? <span className="sr-only"> (resposta certa)</span> : null}
                  {state === "wrong" ? <span className="sr-only"> (sua resposta)</span> : null}
                </GameButton>
              );
            })}
          </div>
        )}
      </ExerciseStage>
      {immediate ? (
        <FeedbackSheet
          open={phase === "wrong"}
          correctLabel={correctLabel}
          videoId={exercise.itemVideoId}
          onContinue={() => onAnswer({ correct: false, responseMs: msRef.current })}
        />
      ) : null}
    </>
  );
}

const PICK_BORDER: Record<GameButtonState, string> = {
  idle: "border-transparent",
  selected: "border-gold",
  correct: "border-ok",
  wrong: "border-red motion-safe:animate-[game-shake_0.35s]",
};

/** Carta tocável do "nome para mídia": só a arte e a letra, sem o nome (seria a resposta). */
function PickCard({
  index,
  letter,
  media,
  card,
  state,
  locked,
  onPick,
}: {
  index: number;
  letter: string;
  media: StudyMedia | null;
  card: StudyCardInfo | undefined;
  state: GameButtonState;
  locked: boolean;
  onPick: (anchor: HTMLElement) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = `Carta ${letter}`;
  const videoId = media?.kind === "video" ? media.videoId : null;

  let art;
  if (media?.kind === "image" && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    art = <img src={media.url} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />;
  } else if (videoId && !failed) {
    art = (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`https://img.youtube.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        onLoad={(event) => {
          if (isPlaceholderThumb(event)) setFailed(true);
        }}
        // hqdefault é 4:3 com tarjas pretas; a escala corta as tarjas (o pai tem overflow-hidden).
        className="size-full scale-[1.34] object-cover"
      />
    );
  } else if (card) {
    art = (
      <span className={`study-card-tone-${card.fallbackArt.tone} grid size-full place-items-center text-navy`}>
        <GameIcon name={card.fallbackArt.icon} className="size-12" />
      </span>
    );
  } else {
    art = <span className="block size-full bg-surface" />;
  }

  return (
    <div className="relative">
      <button
        type="button"
        data-option={index}
        onClick={(event) => onPick(event.currentTarget)}
        aria-disabled={locked || undefined}
        aria-label={label}
        className={`flex aspect-[3/4] w-full flex-col rounded-[18px] border-[3px] bg-paper p-2.5 text-left text-ink shadow-[0_6px_0_rgb(0_0_0/0.45)] transition-transform duration-75 active:translate-y-1 motion-reduce:transition-none focus-visible:outline-2! focus-visible:outline-offset-4! focus-visible:outline-paper! ${PICK_BORDER[state]}`}
      >
        <span className="relative block min-h-0 w-full flex-1 overflow-hidden rounded-xl bg-surface">{art}</span>
        <span className="mt-1.5 flex min-h-6 items-center justify-between gap-2 text-xs font-bold">
          <span className="flex items-center gap-1.5">
            <kbd
              aria-hidden="true"
              className="hidden shrink-0 rounded-md border border-ink/20 px-1.5 py-0.5 font-sans text-[11px] font-bold opacity-70 lg:inline-block"
            >
              {index + 1}
            </kbd>
            {label}
          </span>
          {state === "correct" ? <GameIcon name="check" className="size-4 text-ok-deep" /> : null}
          {state === "wrong" ? <GameIcon name="cross" className="size-4 text-red" /> : null}
        </span>
      </button>
      {videoId ? (
        playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&autoplay=1&mute=1&playsinline=1`}
            title={`Vídeo da ${label}`}
            allow="autoplay; encrypted-media; picture-in-picture"
            className="absolute inset-x-2.5 top-2.5 bottom-11 w-[calc(100%-20px)] rounded-xl border-0 bg-navy-deep"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={`Ver vídeo da ${label}`}
            className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-red text-white shadow-[0_4px_0_var(--red-deep)] focus-visible:outline-[3px]! focus-visible:outline-offset-2! focus-visible:outline-navy-deep!"
          >
            <GameIcon name="play" className="size-5" />
          </button>
        )
      ) : null}
    </div>
  );
}
