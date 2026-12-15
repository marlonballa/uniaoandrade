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
import AssessmentResult, { type CategoryResultRow } from "./AssessmentResult";
import ExerciseRenderer from "./ExerciseRenderer";
import { focusOnMount, type ExerciseResult } from "./ExerciseShared";
import { GameButton } from "./game/GameButton";
import { GameHud } from "./game/GameHud";
import { GameIcon } from "./game/GameIcons";
import { GameShell } from "./game/GameShell";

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
  /** Instante em que o aluno tocou em "Começar desafio"; null enquanto está na entrada. */
  startedAt: number | null;
  answers: StudyAnswer[];
  finalElapsedMs: number | null;
};

const MAX_REPORT_MS = 3_600_000;

function Kpi({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-white/15 bg-white/7 p-3">
      <b className="block font-display text-[22px] font-black tabular-nums">{value}</b>
      <span className="text-xs opacity-75">{label}</span>
    </div>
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
    if (built) playIdRef.current += 1;
    setTest(
      built
        ? {
            id: playIdRef.current,
            exercises: built.exercises,
            standardMs: built.standardMs,
            startedAt: null,
            answers: [],
            finalElapsedMs: null,
          }
        : null,
    );
  }, [curriculum, beltSlug, retryTick]);

  const finished = test ? test.finalElapsedMs !== null : false;
  const running = Boolean(test) && test?.startedAt != null && !finished;
  const testId = test ? test.id : null;

  // Relógio: um tique por segundo, só enquanto o teste está em andamento.
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(interval);
  }, [running, testId]);

  const handleStart = useCallback(() => {
    const at = performance.now();
    setNow(at);
    setTest((prev) => (prev && prev.startedAt === null ? { ...prev, startedAt: at } : prev));
  }, []);

  const handleAnswer = useCallback((result: ExerciseResult) => {
    // O instante final é congelado aqui, fora do updater (que pode rodar mais de uma vez).
    const at = performance.now();
    setTest((prev) => {
      if (!prev || prev.startedAt === null || prev.finalElapsedMs !== null) return prev;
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

  // Todas as categorias cobradas na faixa (pelo Construtor), na ordem dele; as que não tiveram
  // pergunta neste desafio aparecem com total 0.
  const rows = useMemo<CategoryResultRow[]>(() => {
    if (!summary) return [];
    const counts = new Map(summary.byCategory.map((row) => [row.categoryId, row]));
    const seen = new Set<string>();
    const result: CategoryResultRow[] = [];
    for (const entry of buildStudyPool(curriculum, beltSlug)) {
      if (seen.has(entry.category.id)) continue;
      seen.add(entry.category.id);
      const count = counts.get(entry.category.id);
      result.push({
        categoryId: entry.category.id,
        name: entry.category.name,
        correct: count?.correct ?? 0,
        total: count?.total ?? 0,
      });
    }
    for (const row of summary.byCategory) {
      if (seen.has(row.categoryId)) continue;
      const name = curriculum.categories.find((c) => c.id === row.categoryId)?.name ?? "Categoria";
      result.push({ ...row, name });
    }
    return result;
  }, [summary, curriculum, beltSlug]);

  if (test === undefined) {
    return (
      <GameShell label="Desafio da faixa">
        <p role="status" className="px-6 pt-32 text-center font-sans text-base text-white/80">
          Preparando o desafio...
        </p>
      </GameShell>
    );
  }

  if (test === null) {
    return (
      <GameShell label="Desafio da faixa">
        <div className="mx-auto max-w-[640px] px-6 pt-32">
          <p className="font-sans text-base text-white">Esta faixa ainda não tem itens suficientes para o desafio.</p>
          <GameButton variant="play" onClick={onExit} className="mt-6">
            Voltar
          </GameButton>
        </div>
      </GameShell>
    );
  }

  if (test.startedAt === null) {
    return (
      <GameShell label="Desafio da faixa">
        <div className="mx-auto flex min-h-full w-full max-w-[560px] flex-col items-center justify-center gap-2.5 px-[18px] py-7 text-center">
          <div className="grid h-[110px] w-[120px] place-items-center rounded-[30px] bg-gold text-navy-deep shadow-[0_8px_0_var(--gold-deep)]">
            <GameIcon name="trophy" className="size-14" />
          </div>
          <p className="mt-3.5 font-sans text-[13px] font-bold uppercase tracking-[0.14em] text-gold">
            Desafio da faixa {beltName}
          </p>
          <h2
            ref={focusOnMount}
            tabIndex={-1}
            className="font-display text-[28px] font-black leading-tight outline-none focus-visible:outline-none!"
          >
            Teste de assimilação
          </h2>
          <p className="max-w-[440px] text-white/80">
            Perguntas de todas as categorias, com relógio. No fim você vê o seu Grupo, de 1 a 4, como na folha do
            Kumon. As respostas aparecem só no final e errar aqui não trava nada.
          </p>
          <div className="my-1.5 mb-3.5 grid w-full grid-cols-2 gap-2.5">
            <Kpi value={String(test.exercises.length)} label="perguntas" />
            <Kpi value="G1" label="meta" />
          </div>
          <div className="grid w-full max-w-[420px] gap-2.5">
            <GameButton variant="gold" size="lg" className="uppercase" onClick={handleStart}>
              Começar desafio
            </GameButton>
            <GameButton variant="plain" onClick={onExit}>
              Voltar
            </GameButton>
          </div>
        </div>
      </GameShell>
    );
  }

  if (finished && summary && group !== null && test.finalElapsedMs !== null) {
    return (
      <GameShell label="Resultado do desafio">
        <AssessmentResult
          beltName={beltName}
          group={group}
          correct={summary.correct}
          total={summary.total}
          elapsedMs={test.finalElapsedMs}
          standardMs={test.standardMs}
          rows={rows}
          hasMissed={summary.missedItemIds.length > 0}
          onTrainMissed={() => onTrainMissed(summary.missedItemIds)}
          onRetry={() => setRetryTick((tick) => tick + 1)}
          onExit={onExit}
        />
      </GameShell>
    );
  }

  const total = test.exercises.length;
  const position = test.answers.length;
  const exercise = test.exercises[position];
  const elapsedMs = Math.max(0, now - test.startedAt);

  return (
    <GameShell label={`Desafio da faixa ${beltName}`}>
      <GameHud
        progress={total > 0 ? position / total : 0}
        onExit={onExit}
        clockMs={elapsedMs}
        progressLabel="Progresso do desafio"
      />
      {exercise ? (
        <ExerciseRenderer
          exercise={exercise}
          feedbackMode="deferred"
          onAnswer={handleAnswer}
          cards={cards}
          counter={`${position + 1} / ${total}`}
        />
      ) : null}
      <p className="mx-auto max-w-[640px] px-5 pb-6 pt-2 text-center font-sans text-xs text-white/70">
        Acertos e tempo contam para o seu Grupo. Responda com calma, mas sem parar.
      </p>
    </GameShell>
  );
}
