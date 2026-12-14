"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createRng, shuffle } from "@/lib/graduation/study-random";

export type ExerciseResult = {
  correct: boolean;
  responseMs: number;
  /** Itens que o aluno errou; ausente, vale `correct` para todos os itens do exercício. */
  wrongItemIds?: string[];
};

/** Ref de callback: leva o foco do leitor de tela e do teclado ao elemento quando ele aparece. */
export function focusOnMount(node: HTMLElement | null) {
  node?.focus({ preventScroll: true });
}

export type ExerciseComponentProps<T> = {
  exercise: T;
  feedbackMode: "immediate" | "deferred";
  onAnswer: (result: ExerciseResult) => void;
};

/** Mede o tempo desde o primeiro render do exercício até a resposta final. */
export function useResponseTimer() {
  const startRef = useRef<number | null>(null);
  useEffect(() => {
    startRef.current = performance.now();
  }, []);
  return () => Math.max(0, Math.round(performance.now() - (startRef.current ?? performance.now())));
}

/** Embaralhamento estável por exercício (sem Math.random durante o render). */
export function shuffleForExercise<T>(list: readonly T[], seedText: string, salt: number): T[] {
  let hash = 2166136261 ^ salt;
  for (let i = 0; i < seedText.length; i += 1) {
    hash = Math.imul(hash ^ seedText.charCodeAt(i), 16777619);
  }
  return shuffle(list, createRng(hash >>> 0));
}

export function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export function CrossIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

/** Permite que o FeedbackPanel anuncie o texto na região aria-live sempre montada do ExerciseFrame. */
const AnnounceContext = createContext<((text: string) => void) | null>(null);

export function ExerciseFrame({
  tag,
  prompt,
  children,
  footer,
}: {
  tag: string;
  prompt: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const [announcement, setAnnouncement] = useState("");
  return (
    <section className="flex min-h-full flex-col bg-paper px-5 pt-6">
      <div aria-live="polite" role="status" className="sr-only">
        {announcement}
      </div>
      <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-red-deep">
        {tag}
      </span>
      <h2 ref={focusOnMount} tabIndex={-1} className="mt-2 font-display text-[20px] leading-snug text-ink outline-none">
        {prompt}
      </h2>
      <div className="mt-5 flex-1">{children}</div>
      <AnnounceContext.Provider value={setAnnouncement}>{footer}</AnnounceContext.Provider>
    </section>
  );
}

type FeedbackTone = "correct" | "almost" | "wrong" | "neutral";

export function FeedbackPanel({
  tone,
  title,
  answer,
  note,
  onWatchVideo,
  actionLabel,
  onAction,
  actionDisabled,
}: {
  tone: FeedbackTone;
  title?: string;
  answer?: string;
  note?: string;
  onWatchVideo?: () => void;
  actionLabel: string;
  onAction: () => void;
  actionDisabled?: boolean;
}) {
  const announce = useContext(AnnounceContext);
  const spoken = [title, answer, note].filter(Boolean).join(". ");
  useEffect(() => {
    if (!announce) return;
    announce(spoken);
    return () => announce("");
  }, [announce, spoken]);

  const toneClass =
    tone === "correct"
      ? "border-navy bg-navy/5 text-navy"
      : tone === "neutral"
        ? "border-line bg-surface text-ink"
        : "border-red-deep bg-red-deep/5 text-red-deep";
  return (
    <div className="sticky bottom-0 -mx-5 mt-6 border-t border-line bg-paper px-5 pb-5 pt-4">
      <div>
        {title ? (
          <div className={`rounded-xl border px-4 py-3 ${toneClass}`}>
            <p className="flex items-center gap-2 font-display text-[15px] leading-snug">
              {tone === "correct" ? <CheckIcon /> : tone === "neutral" ? null : <CrossIcon />}
              <span>{title}</span>
            </p>
            {answer ? <p className="mt-1.5 font-sans text-[15px] font-semibold text-ink">{answer}</p> : null}
            {note ? <p className="mt-1 font-sans text-sm text-muted">{note}</p> : null}
            {onWatchVideo ? (
              <button
                type="button"
                onClick={onWatchVideo}
                className="mt-2 inline-flex min-h-[44px] items-center gap-2 font-sans text-sm font-semibold text-navy underline underline-offset-4"
              >
                <PlayIcon />
                Ver vídeo
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onAction}
        disabled={actionDisabled}
        className="mt-3 flex min-h-[52px] w-full items-center justify-center rounded-xl bg-navy px-5 font-sans text-base font-semibold text-paper transition-colors hover:bg-navy-light disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
      >
        {actionLabel}
      </button>
    </div>
  );
}
