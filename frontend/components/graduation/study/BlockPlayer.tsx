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
import { blockProgress, buildCardCatalog } from "@/lib/graduation/study-cards";
import { buildStudyPool } from "@/lib/graduation/study-pool";
import { createRng, randomSeed } from "@/lib/graduation/study-random";
import { buildStudyReport } from "@/lib/graduation/study-report";
import type { StudyCardInfo } from "@/lib/graduation/study-cards";
import type { StudyAnswer, StudyExercise } from "@/lib/graduation/study-types";
import type { GraduationCurriculum } from "@/lib/graduation/types";
import BlockSummary, { type WeakItemView } from "./BlockSummary";
import ExerciseRenderer from "./ExerciseRenderer";
import type { ExerciseResult } from "./ExerciseShared";
import { CardTray } from "./game/CardTray";
import { FloatingGain } from "./game/FloatingGain";
import { GameButton } from "./game/GameButton";
import { GameHud } from "./game/GameHud";
import { GameShell } from "./game/GameShell";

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
  /** Instante do fim do bloco; null enquanto há perguntas. */
  endedAt: number | null;
};

type Gain = { key: number; text: string; left: number; top: number };

const GAIN_MS = 900;

function exerciseItemIds(exercise: StudyExercise): string[] {
  if ("pairs" in exercise) return exercise.pairs.map((pair) => pair.itemId);
  if ("steps" in exercise) return [...new Set(exercise.steps.map((step) => step.itemId))];
  return [exercise.itemId];
}

function answerItems(exercise: StudyExercise, result: ExerciseResult): StudyAnswer["items"] {
  const items =
    "pairs" in exercise
      ? exercise.pairs.map((pair) => ({ itemId: pair.itemId, itemBeltSlug: pair.itemBeltSlug }))
      : "steps" in exercise
        ? exercise.steps.map((step) => ({ itemId: step.itemId, itemBeltSlug: step.itemBeltSlug }))
        : [{ itemId: exercise.itemId, itemBeltSlug: exercise.itemBeltSlug }];
  // Ordenar as partes de uma resposta repete o mesmo item em todos os passos.
  const unique = items.filter((item, index) => items.findIndex((other) => other.itemId === item.itemId) === index);
  if (!result.wrongItemIds) return unique;
  // Acerto por item: só os itens apontados pelo exercício contam como erro.
  const wrong = new Set(result.wrongItemIds);
  return unique.map((item) => ({ ...item, correct: !wrong.has(item.itemId) }));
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
  const [gain, setGain] = useState<Gain | null>(null);
  const gainTimerRef = useRef<number | null>(null);
  const gainKeyRef = useRef(0);

  useEffect(
    () => () => {
      if (gainTimerRef.current !== null) window.clearTimeout(gainTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    const only = newBlockTick === 0 ? initialOnlyRef.current : undefined;
    const exercises = buildStudyBlock(curriculum, beltSlug, {
      categoryId,
      rng: createRng(randomSeed()),
      onlyItemIds: only,
    });
    playIdRef.current += 1;
    setPlay({
      id: playIdRef.current,
      session: createBlockSession(exercises),
      startedAt: performance.now(),
      endedAt: null,
    });
    setGain(null);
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

  const progress = session ? blockProgress(session) : { cleared: 0, total: 0, ratio: 0 };

  // Combo (acertos seguidos), maior combo e cartas distintas acertadas, tudo derivado das respostas.
  const stats = useMemo(() => {
    let combo = 0;
    let best = 0;
    const got = new Set<string>();
    for (const answer of session?.answers ?? []) {
      if (answer.correct) {
        combo += 1;
        best = Math.max(best, combo);
      } else {
        combo = 0;
      }
      for (const item of answer.items) {
        if (!itemWasWrong(answer, item)) got.add(item.itemId);
      }
    }
    return { combo, best, got };
  }, [session]);
  const freshCards = exercise ? exerciseItemIds(exercise).filter((id) => !stats.got.has(id)).length : 0;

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

  const handleCorrect = useCallback((anchor: HTMLElement) => {
    const rect = anchor.getBoundingClientRect();
    const nextCombo = stats.combo + 1;
    const fresh = freshCards;
    const text =
      nextCombo >= 3 ? `Combo x ${nextCombo}` : fresh > 0 ? `+${fresh} carta${fresh > 1 ? "s" : ""}` : "Certo";
    gainKeyRef.current += 1;
    setGain({ key: gainKeyRef.current, text, left: rect.right - 12, top: rect.top });
    if (gainTimerRef.current !== null) window.clearTimeout(gainTimerRef.current);
    gainTimerRef.current = window.setTimeout(() => setGain(null), GAIN_MS);
  }, [stats.combo, freshCards]);

  const handleAnswer = useCallback(
    (result: ExerciseResult) => {
      const now = performance.now();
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
        const next = answerBlockExercise(prev.session, answer);
        const done = next.position >= next.queue.length;
        return { ...prev, session: next, endedAt: done ? now : prev.endedAt };
      });
    },
    [],
  );

  if (!play || !session) {
    return (
      <GameShell label="Treino">
        <p role="status" className="px-6 pt-32 text-center font-sans text-base text-white/80">
          Preparando o bloco...
        </p>
      </GameShell>
    );
  }

  if (session.queue.length === 0) {
    return (
      <GameShell label="Treino">
        <div className="mx-auto max-w-[640px] px-6 pt-32">
          <p className="font-sans text-base text-white">
            Esta categoria ainda não tem itens suficientes para treinar nesta faixa.
          </p>
          <GameButton variant="play" onClick={onExit} className="mt-6">
            Voltar
          </GameButton>
        </div>
      </GameShell>
    );
  }

  if (finished && summary) {
    const gotCards = [...stats.got]
      .map((id) => cards.get(id))
      .filter((card): card is StudyCardInfo => card !== undefined);
    return (
      <GameShell label="Fim do bloco">
        <BlockSummary
          categoryName={categoryName}
          beltName={beltName}
          cards={gotCards}
          firstTryCorrect={summary.firstTryCorrect}
          total={summary.total}
          elapsedMs={Math.max(0, (play.endedAt ?? play.startedAt) - play.startedAt)}
          bestCombo={stats.best}
          weakItems={weakItems}
          onNewBlock={() => setNewBlockTick((tick) => tick + 1)}
          onStartTest={onStartTest}
          onExit={onExit}
        />
      </GameShell>
    );
  }

  return (
    <GameShell label={`Treino: ${categoryName}`}>
      <GameHud progress={progress.ratio} onExit={onExit} combo={stats.combo} />
      {exercise ? (
        <ExerciseRenderer
          exercise={exercise}
          feedbackMode="immediate"
          onAnswer={handleAnswer}
          onCorrect={handleCorrect}
          cards={cards}
          counter={`${Math.min(progress.cleared + 1, progress.total)} / ${progress.total}`}
        />
      ) : null}
      <CardTray total={progress.total} filled={progress.cleared} />
      {gain ? (
        <FloatingGain
          key={gain.key}
          text={gain.text}
          style={{ left: gain.left, top: gain.top }}
          className="-translate-x-full -translate-y-full whitespace-nowrap pb-1 text-right"
        />
      ) : null}
    </GameShell>
  );
}
