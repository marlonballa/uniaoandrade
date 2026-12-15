"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  answerBlockExercise,
  buildStudyBlock,
  createBlockSession,
  currentExercise,
  getBlockSummary,
  itemWasWrong,
  type BlockSession,
} from "@/lib/graduation/study-block";
import { buildCardCatalog } from "@/lib/graduation/study-cards";
import { buildStudyPool } from "@/lib/graduation/study-pool";
import { createRng, randomSeed } from "@/lib/graduation/study-random";
import { buildStudyReport } from "@/lib/graduation/study-report";
import type { StudyAnswer, StudyExercise } from "@/lib/graduation/study-types";
import type { GraduationCurriculum } from "@/lib/graduation/types";
import BlockSummary, { type WeakItemView } from "./BlockSummary";
import ExerciseRenderer from "./ExerciseRenderer";
import { focusOnMount, type ExerciseResult } from "./ExerciseShared";
import StudyProgressBar from "./StudyProgressBar";

type BlockPlayerProps = {
  curriculum: GraduationCurriculum;
  beltSlug: string;
  categoryId: string | null;
  onlyItemIds?: string[];
  onExit: () => void;
  onStartTest: () => void;
};

type PlayState = {
  id: number;
  session: BlockSession;
  startedAt: number;
};

function answerItems(exercise: StudyExercise, result: ExerciseResult): StudyAnswer["items"] {
  const items =
    "pairs" in exercise
      ? exercise.pairs.map((pair) => ({ itemId: pair.itemId, itemBeltSlug: pair.itemBeltSlug }))
      : "steps" in exercise
        ? exercise.steps.map((step) => ({ itemId: step.itemId, itemBeltSlug: step.itemBeltSlug }))
        : [{ itemId: exercise.itemId, itemBeltSlug: exercise.itemBeltSlug }];
  if (!result.wrongItemIds) return items;
  // Acerto por item: só os itens apontados pelo exercício contam como erro.
  const wrong = new Set(result.wrongItemIds);
  return items.map((item) => ({ ...item, correct: !wrong.has(item.itemId) }));
}

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export default function BlockPlayer({
  curriculum,
  beltSlug,
  categoryId,
  onlyItemIds,
  onExit,
  onStartTest,
}: BlockPlayerProps) {
  // null = ainda não montou no cliente (evita divergência de hidratação com a semente aleatória).
  const [play, setPlay] = useState<PlayState | null>(null);
  const reportedPlayIdRef = useRef<number | null>(null);
  const playIdRef = useRef(0);
  const [newBlockTick, setNewBlockTick] = useState(0);
  const initialOnlyRef = useRef(onlyItemIds);

  useEffect(() => {
    const only = newBlockTick === 0 ? initialOnlyRef.current : undefined;
    const exercises = buildStudyBlock(curriculum, beltSlug, {
      categoryId,
      rng: createRng(randomSeed()),
      onlyItemIds: only,
    });
    playIdRef.current += 1;
    setPlay({ id: playIdRef.current, session: createBlockSession(exercises), startedAt: performance.now() });
  }, [curriculum, beltSlug, categoryId, newBlockTick]);

  const cards = useMemo(() => buildCardCatalog(curriculum, beltSlug), [curriculum, beltSlug]);
  const belt = curriculum.belts.find((b) => b.slug === beltSlug);
  const beltName = belt?.name ?? "";
  const categoryName = useMemo(() => {
    if (categoryId === null) return "Misturado";
    return curriculum.categories.find((c) => c.id === categoryId)?.name ?? "Misturado";
  }, [curriculum.categories, categoryId]);

  const session = play?.session ?? null;
  const exercise = session ? currentExercise(session) : null;
  const summary = session ? getBlockSummary(session) : null;
  const finished = session !== null && summary !== null && summary.finished && session.queue.length > 0;

  // Envia o relatório uma única vez, sem bloquear a tela e ignorando falhas.
  const finishedPlayId = finished && play ? play.id : null;
  useEffect(() => {
    if (!play || finishedPlayId === null || !summary) return;
    if (reportedPlayIdRef.current === finishedPlayId) return;
    reportedPlayIdRef.current = finishedPlayId;
    try {
      const report = buildStudyReport({
        mode: "block",
        beltSlug,
        categoryId,
        elapsedMs: performance.now() - play.startedAt,
        standardMs: null,
        total: summary.total,
        correct: summary.firstTryCorrect,
        group: null,
        answers: play.session.answers,
      });
      void fetch("/api/graduation/study-reports", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(report),
      }).catch(() => undefined);
    } catch {
      // Falha ao montar ou enviar o relatório nunca interrompe o estudo.
    }
    // Depende só do id do bloco concluído: summary/play mudam de identidade a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishedPlayId]);

  const weakItems = useMemo<WeakItemView[]>(() => {
    if (!session || !finished) return [];
    const pool = buildStudyPool(curriculum, beltSlug);
    const byId = new Map(pool.map((entry) => [entry.item.id, entry.item]));
    const formatByItem = new Map<string, StudyAnswer["format"]>();
    for (const answer of session.answers) {
      for (const item of answer.items) {
        if (itemWasWrong(answer, item) && !formatByItem.has(item.itemId)) {
          formatByItem.set(item.itemId, answer.format);
        }
      }
    }
    const list: WeakItemView[] = [];
    for (const itemId of getBlockSummary(session).weakItemIds) {
      const item = byId.get(itemId);
      const format = formatByItem.get(itemId);
      if (!item || !format) continue;
      list.push({ itemId, title: item.title, format, videoId: item.videoId ?? null });
    }
    return list;
  }, [session, finished, curriculum, beltSlug]);

  const handleAnswer = useCallback(
    (result: ExerciseResult) => {
      setPlay((prev) => {
        if (!prev) return prev;
        const current = currentExercise(prev.session);
        if (!current) return prev;
        const answer: StudyAnswer = {
          exerciseId: current.id,
          format: current.format,
          categoryId: current.categoryId,
          items: answerItems(current, result),
          correct: result.correct,
          responseMs: result.responseMs,
        };
        return { ...prev, session: answerBlockExercise(prev.session, answer) };
      });
    },
    [],
  );

  const shell = "fixed inset-0 z-[60] overflow-y-auto bg-paper";

  if (!play || !session) {
    return (
      <div ref={focusOnMount} tabIndex={-1} className={`${shell} outline-none`} aria-busy="true">
        <p role="status" className="px-6 pt-32 text-center font-sans text-base text-muted">
          Preparando o bloco...
        </p>
      </div>
    );
  }

  if (session.queue.length === 0) {
    return (
      <div ref={focusOnMount} tabIndex={-1} className={`${shell} outline-none`}>
        <div className="mx-auto max-w-[640px] px-6 pt-32">
          <p className="font-sans text-base text-ink">
            Esta categoria ainda não tem itens suficientes para treinar nesta faixa.
          </p>
          <button
            type="button"
            onClick={onExit}
            className="mt-6 inline-flex min-h-[44px] items-center rounded-xl bg-navy-deep px-5 py-3 font-sans text-sm font-semibold text-paper"
          >
            Voltar
          </button>
        </div>
      </div>
    );
  }

  if (finished && summary) {
    return (
      <div className={shell}>
        <BlockSummary
          categoryName={categoryName}
          beltName={beltName}
          total={summary.total}
          firstTryCorrect={summary.firstTryCorrect}
          redone={summary.redone}
          weakItems={weakItems}
          onNewBlock={() => setNewBlockTick((tick) => tick + 1)}
          onStartTest={onStartTest}
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-navy-deep text-white">
      <div className="bg-navy-deep text-paper">
        <div className="mx-auto flex max-w-[640px] items-center justify-between gap-3 px-3 py-2">
          <button
            type="button"
            onClick={onExit}
            aria-label="Sair do bloco"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-paper hover:bg-white/10"
          >
            <CloseIcon />
          </button>
          <span className="truncate font-sans text-[12px] font-semibold uppercase tracking-[0.18em]">
            {categoryName}
          </span>
          <span className="min-w-[56px] text-right font-sans text-[13px] tabular-nums text-white/80">
            {session.position + 1} de {session.queue.length}
          </span>
        </div>
        <StudyProgressBar current={session.position} total={session.queue.length} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto h-full">
          {exercise ? (
            <ExerciseRenderer
              exercise={exercise}
              feedbackMode="immediate"
              onAnswer={handleAnswer}
              cards={cards}
              counter={`${session.position + 1} / ${session.queue.length}`}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
