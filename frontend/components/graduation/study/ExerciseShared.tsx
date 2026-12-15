"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import type { StudyCardInfo } from "@/lib/graduation/study-cards";
import { createRng, shuffle } from "@/lib/graduation/study-random";

export type ExerciseResult = {
  correct: boolean;
  responseMs: number;
  /** Itens que o aluno errou; ausente, vale `correct` para todos os itens do exercício. */
  wrongItemIds?: string[];
};

/** Acerto no modo imediato: tempo até a próxima pergunta. */
export const ADVANCE_MS = 750;
/** Desafio (feedback adiado): um toque registra e avança neste tempo. */
export const DEFERRED_ADVANCE_MS = 250;

/** Ref de callback: leva o foco do leitor de tela e do teclado ao elemento quando ele aparece. */
export function focusOnMount(node: HTMLElement | null) {
  node?.focus({ preventScroll: true });
}

export type ExerciseComponentProps<T> = {
  exercise: T;
  feedbackMode: "immediate" | "deferred";
  onAnswer: (result: ExerciseResult) => void;
  /** Catálogo de cartas da faixa (arte, categoria, título por item). */
  cards: Map<string, StudyCardInfo>;
  /** Chamado no acerto, com o elemento de onde sai o "+1 carta". */
  onCorrect?: (anchor: HTMLElement) => void;
  /** Texto do contador na carta-pergunta, ex.: "3 / 10". */
  counter: string;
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

/** Nome da categoria do exercício, pelo catálogo de cartas. */
export function categoryNameOf(cards: Map<string, StudyCardInfo>, categoryId: string, itemIds: readonly string[]): string {
  for (const id of itemIds) {
    const card = cards.get(id);
    if (card && card.categoryId === categoryId) return card.categoryName;
  }
  for (const card of cards.values()) {
    if (card.categoryId === categoryId) return card.categoryName;
  }
  return "";
}

/**
 * Agenda chamadas com setTimeout e cancela tudo ao desmontar
 * (o exercício some antes do timer, ex.: sair do bloco).
 */
export function useLater() {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    },
    [],
  );
  return useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
}

/** Alvo de teclado que já trata as próprias teclas (campos de texto, vídeo). */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("input, textarea, select, iframe, [contenteditable]"));
}

/**
 * Teclas 1 a N escolhem a opção. Só escuta enquanto `enabled`: com a faixa de erro
 * aberta ou com a resposta já registrada, as teclas numéricas não fazem nada.
 */
export function useNumberKeys(enabled: boolean, count: number, onKey: (index: number) => void) {
  const onKeyRef = useRef(onKey);
  useEffect(() => {
    onKeyRef.current = onKey;
  });
  useEffect(() => {
    if (!enabled) return;
    const handler = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const index = Number.parseInt(event.key, 10) - 1;
      if (!Number.isInteger(index) || index < 0 || index >= Math.min(4, count)) return;
      event.preventDefault();
      onKeyRef.current(index);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enabled, count]);
}

/**
 * Palco do exercício: carta-pergunta e área de resposta. No computador (lg),
 * lado a lado; `single` empilha numa coluna só (cartas, relação, memória, ordene).
 */
export function ExerciseStage({
  question,
  children,
  single = false,
  announcement,
  glow = false,
}: {
  question: ReactNode;
  children: ReactNode;
  single?: boolean;
  announcement?: string;
  glow?: boolean;
}) {
  return (
    <div
      className={`mx-auto grid w-full content-start gap-[18px] px-[18px] pb-[120px] pt-1.5 text-white ${
        single ? "max-w-[760px] lg:pt-[30px]" : "max-w-[1000px] lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-9 lg:pt-[30px]"
      }`}
    >
      <div aria-live="polite" role="status" className="sr-only">
        {announcement ?? ""}
      </div>
      <div
        className={`min-w-0 rounded-3xl transition-shadow duration-200 motion-reduce:transition-none ${
          glow ? "shadow-[0_0_0_4px_var(--ok)]" : ""
        }`}
      >
        {question}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
