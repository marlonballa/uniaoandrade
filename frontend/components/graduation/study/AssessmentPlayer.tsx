"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildAssessment,
  classifyKumonGroup,
  summarizeAssessment,
} from "@/lib/graduation/study-assessment";
import { buildCardCatalog } from "@/lib/graduation/study-cards";
import { buildStudyPool } from "@/lib/graduation/study-pool";
import { createRng, randomSeed } from "@/lib/graduation/study-random";
import { buildStudyReport } from "@/lib/graduation/study-report";
import type { SingleAnswerExercise, StudyAnswer } from "@/lib/graduation/study-types";
import type { GraduationCurriculum } from "@/lib/graduation/types";
import AssessmentResult, { formatClock, type MissedItemView } from "./AssessmentResult";
import ExerciseRenderer from "./ExerciseRenderer";
import { focusOnMount, type ExerciseResult } from "./ExerciseShared";
import StudyProgressBar from "./StudyProgressBar";

type AssessmentPlayerProps = {
  curriculum: GraduationCurriculum;
  beltSlug: string;
  onExit: () => void;
  onTrainMissed: (itemIds: string[]) => void;
};

type TestState = {
  id: number;
  exercises: SingleAnswerExercise[];
  standardMs: number;
  startedAt: number;
  answers: StudyAnswer[];
  finalElapsedMs: number | null;
};

const MAX_REPORT_MS = 3_600_000;

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export default function AssessmentPlayer({ curriculum, beltSlug, onExit, onTrainMissed }: AssessmentPlayerProps) {
  // undefined = ainda não montou; null = faixa sem itens suficientes.
  const [test, setTest] = useState<TestState | null | undefined>(undefined);
  const [retryTick, setRetryTick] = useState(0);
  const [now, setNow] = useState(0);
  const playIdRef = useRef(0);
  const reportedPlayIdRef = useRef<number | null>(null);

  useEffect(() => {
    const built = buildAssessment(curriculum, beltSlug, createRng(randomSeed()));
    const startedAt = performance.now();
    if (built) playIdRef.current += 1;
    setTest(
      built
        ? {
            id: playIdRef.current,
            exercises: built.exercises,
            standardMs: built.standardMs,
            startedAt,
            answers: [],
            finalElapsedMs: null,
          }
        : null,
    );
  }, [curriculum, beltSlug, retryTick]);

  const finished = test ? test.finalElapsedMs !== null : false;
  const running = Boolean(test) && !finished;
  const testId = test ? test.id : null;

  // Relógio: um tique por segundo, só enquanto o teste está em andamento.
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(interval);
  }, [running, testId]);

  const handleAnswer = useCallback((result: ExerciseResult) => {
    const at = performance.now();
    setTest((prev) => {
      if (!prev || prev.finalElapsedMs !== null) return prev;
      const current = prev.exercises[prev.answers.length];
      if (!current) return prev;
      const answer: StudyAnswer = {
        exerciseId: current.id,
        format: current.format,
        categoryId: current.categoryId,
        items: [{ itemId: current.itemId, itemBeltSlug: current.itemBeltSlug }],
        correct: result.correct,
        responseMs: result.responseMs,
      };
      const answers = [...prev.answers, answer];
      const done = answers.length >= prev.exercises.length;
      return { ...prev, answers, finalElapsedMs: done ? at - prev.startedAt : null };
    });
  }, []);

  const summary = useMemo(
    () => (test && finished ? summarizeAssessment(test.exercises, test.answers) : null),
    [test, finished],
  );
  const group = useMemo(
    () =>
      test && summary && test.finalElapsedMs !== null
        ? classifyKumonGroup({
            correct: summary.correct,
            total: summary.total,
            elapsedMs: test.finalElapsedMs,
            standardMs: test.standardMs,
          })
        : null,
    [test, summary],
  );

  // Envia o relatório uma única vez por teste concluído, sem bloquear a tela e ignorando falhas.
  const finishedTestId = finished && test ? test.id : null;
  useEffect(() => {
    if (!test || !summary || group === null || finishedTestId === null) return;
    if (reportedPlayIdRef.current === finishedTestId) return;
    reportedPlayIdRef.current = finishedTestId;
    try {
      const report = buildStudyReport({
        mode: "test",
        beltSlug,
        categoryId: null,
        elapsedMs: Math.min(MAX_REPORT_MS, test.finalElapsedMs ?? 0),
        standardMs: Math.min(MAX_REPORT_MS, test.standardMs),
        total: summary.total,
        correct: summary.correct,
        group,
        answers: test.answers,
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
    // Depende só do id do teste concluído: test/summary mudam de identidade a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishedTestId]);

  const cards = useMemo(() => buildCardCatalog(curriculum, beltSlug), [curriculum, beltSlug]);
  const belt = curriculum.belts.find((b) => b.slug === beltSlug);
  const beltName = belt?.name ?? "";

  const missed = useMemo<MissedItemView[]>(() => {
    if (!summary) return [];
    const byId = new Map(buildStudyPool(curriculum, beltSlug).map((entry) => [entry.item.id, entry.item]));
    return summary.missedItemIds.flatMap((itemId) => {
      const item = byId.get(itemId);
      return item ? [{ itemId, title: item.title, videoId: item.videoId ?? null }] : [];
    });
  }, [summary, curriculum, beltSlug]);

  const rows = useMemo(() => {
    if (!summary) return [];
    const names = new Map(curriculum.categories.map((c) => [c.id, c.name]));
    return summary.byCategory.map((row) => ({ ...row, name: names.get(row.categoryId) ?? "Categoria" }));
  }, [summary, curriculum.categories]);

  const shell = "fixed inset-0 z-[60] overflow-y-auto bg-paper";

  if (test === undefined) {
    return (
      <div ref={focusOnMount} tabIndex={-1} className={`${shell} outline-none focus-visible:outline-none!`} aria-busy="true">
        <p role="status" className="px-6 pt-32 text-center font-sans text-base text-muted">
          Preparando o teste...
        </p>
      </div>
    );
  }

  if (test === null) {
    return (
      <div ref={focusOnMount} tabIndex={-1} className={`${shell} outline-none focus-visible:outline-none!`}>
        <div className="mx-auto max-w-[640px] px-6 pt-32">
          <p className="font-sans text-base text-ink">Esta faixa ainda não tem itens suficientes para o teste.</p>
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

  if (finished && summary && group !== null && test.finalElapsedMs !== null) {
    return (
      <div className={shell}>
        <AssessmentResult
          beltName={beltName}
          group={group}
          correct={summary.correct}
          total={summary.total}
          elapsedMs={test.finalElapsedMs}
          standardMs={test.standardMs}
          rows={rows}
          missed={missed}
          onTrainMissed={() => onTrainMissed(summary.missedItemIds)}
          onRetry={() => setRetryTick((tick) => tick + 1)}
          onExit={onExit}
        />
      </div>
    );
  }

  const position = test.answers.length;
  const exercise = test.exercises[position];
  const elapsedMs = Math.max(0, now - test.startedAt);
  const overtime = elapsedMs > test.standardMs;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-navy-deep text-white">
      <div className="bg-navy-deep text-paper">
        <div className="mx-auto flex max-w-[640px] items-center justify-between gap-3 px-3 py-2">
          <button
            type="button"
            onClick={onExit}
            aria-label="Sair do teste"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-paper hover:bg-white/10"
          >
            <CloseIcon />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate font-sans text-[12px] font-semibold uppercase tracking-[0.18em]">
              Teste de Assimilação
            </p>
            <p className="font-sans text-[13px] tabular-nums text-white/80">
              Pergunta {position + 1} de {test.exercises.length}
            </p>
          </div>
          <span
            className={`min-w-[96px] rounded-md px-2 py-1 text-right font-sans text-[13px] font-semibold tabular-nums ${
              overtime ? "bg-paper text-red-deep" : "text-white/90"
            }`}
          >
            <span className="sr-only">Tempo: </span>
            {formatClock(elapsedMs)} / {formatClock(test.standardMs)}
          </span>
        </div>
        <StudyProgressBar current={position} total={test.exercises.length} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto h-full">
          {exercise ? (
            <ExerciseRenderer
              exercise={exercise}
              feedbackMode="deferred"
              onAnswer={handleAnswer}
              cards={cards}
              counter={`${position + 1} / ${test.exercises.length}`}
            />
          ) : null}
        </div>
      </div>
      <p className="mx-auto max-w-[640px] border-t border-line bg-paper px-5 py-2 font-sans text-[12px] leading-snug text-muted">
        No teste, as respostas só aparecem no fim, como no dia do exame. O relógio corre, mas não interrompe: se
        passar do tempo, o teste continua e isso entra no resultado.
      </p>
    </div>
  );
}
