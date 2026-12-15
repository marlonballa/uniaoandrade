"use client";

import { useState } from "react";
import { KUMON_GROUP_LABELS, type KumonGroup } from "@/lib/graduation/study-assessment";
import { focusOnMount } from "./ExerciseShared";
import { Confetti } from "./game/Confetti";
import { GameButton } from "./game/GameButton";
import KumonChart from "./KumonChart";

export type CategoryResultRow = { categoryId: string; name: string; correct: number; total: number };

type AssessmentResultProps = {
  beltName: string;
  group: KumonGroup;
  correct: number;
  total: number;
  elapsedMs: number;
  standardMs: number;
  /** Todas as categorias cobradas na faixa; total 0 = sem pergunta neste desafio. */
  rows: CategoryResultRow[];
  hasMissed: boolean;
  onTrainMissed: () => void;
  onRetry: () => void;
  onExit: () => void;
};

export function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function toneOf(ratio: number): string {
  if (ratio >= 0.85) return "bg-emerald-400";
  if (ratio >= 0.6) return "bg-gold";
  return "bg-red";
}

function SummaryCell({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 px-2 py-2.5 text-center sm:px-3">
      <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-white/60">{label}</span>
      <b className="block font-display text-[22px] font-black leading-tight tabular-nums sm:text-[26px]">{value}</b>
      {hint ? <span className="block truncate text-[11px] text-white/70">{hint}</span> : null}
    </div>
  );
}

type ResultStep = "ficha" | "categorias";

export default function AssessmentResult({
  beltName,
  group,
  correct,
  total,
  elapsedMs,
  standardMs,
  rows,
  hasMissed,
  onTrainMissed,
  onRetry,
  onExit,
}: AssessmentResultProps) {
  const [step, setStep] = useState<ResultStep>("ficha");
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  const reviewCount = rows.filter((row) => row.total > 0 && row.correct < row.total).length;

  return (
    // Cabe na tela inteira, sem rolagem: no celular a ficha e as categorias viram duas etapas.
    <div className="mx-auto flex h-dvh w-full max-w-[560px] flex-col gap-3 overflow-hidden px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 lg:max-w-[1080px] lg:gap-4 lg:px-8 lg:py-6">
      {group <= 2 ? <Confetti /> : null}

      <header className="flex shrink-0 flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="font-sans text-[12px] font-bold uppercase tracking-[0.14em] text-gold">Desafio da faixa {beltName}</p>
          <h2
            ref={focusOnMount}
            tabIndex={-1}
            className="mt-0.5 font-display text-[26px] font-black leading-none outline-none focus-visible:outline-none! sm:text-[32px]"
          >
            Grupo {group} <span className="text-[15px] font-bold text-white/80 sm:text-[17px]">{KUMON_GROUP_LABELS[group]}</span>
          </h2>
        </div>
        <div className="grid w-full grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/15 bg-white/7 lg:w-[420px]">
          <SummaryCell label="Acertos" value={`${correct}/${total}`} hint={`${percent}%`} />
          <SummaryCell label="Tempo" value={formatClock(elapsedMs)} />
          <SummaryCell label="Resultado" value={`G${group}`} />
        </div>
      </header>

      {/* Etapas só no celular e tablet; no computador as duas partes ficam lado a lado. */}
      <div role="tablist" aria-label="Partes do resultado" className="grid shrink-0 grid-cols-2 gap-1 rounded-full bg-white/7 p-1 lg:hidden">
        {(
          [
            ["ficha", "Ficha"],
            ["categorias", "Categorias"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={step === value}
            onClick={() => setStep(value)}
            className={`truncate rounded-full px-3 py-2 text-[13px] font-bold transition-colors motion-reduce:transition-none ${
              step === value ? "bg-paper text-navy-deep" : "text-white/75"
            }`}
          >
            {label}
            {value === "categorias" && reviewCount > 0 ? (
              <span className="ml-1.5 rounded-full bg-red px-1.5 py-0.5 text-[11px] text-white" aria-label={`${reviewCount} para rever`}>
                {reviewCount}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-8">
        <section
          aria-labelledby="assessment-cat-title"
          className={`min-h-0 flex-1 flex-col lg:order-1 lg:flex ${step === "categorias" ? "flex" : "hidden"}`}
        >
          <h3 id="assessment-cat-title" className="hidden shrink-0 font-display text-[15px] font-black lg:block">
            Acertos por categoria
          </h3>
          <ul className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] auto-rows-fr divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/15 bg-white/7 lg:mt-2 lg:max-h-[440px]">
            {rows.map((row) => {
              const asked = row.total > 0;
              const ratio = asked ? row.correct / row.total : 0;
              const review = asked && row.correct < row.total;
              return (
                <li key={row.categoryId} className="flex min-h-0 items-center gap-3 px-3.5 text-[14px]">
                  <span className={`min-w-0 flex-1 truncate font-bold ${asked ? "" : "text-white/50"}`} title={row.name}>
                    {row.name}
                  </span>
                  {review ? (
                    <span className="shrink-0 rounded-full bg-red/25 px-2 py-0.5 text-[11px] font-bold text-white">rever</span>
                  ) : null}
                  {asked ? (
                    <>
                      <span className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-white/10 sm:w-24" aria-hidden="true">
                        <span className={`block h-full rounded-full ${toneOf(ratio)}`} style={{ width: `${Math.round(ratio * 100)}%` }} />
                      </span>
                      <span className="w-9 shrink-0 text-right tabular-nums text-white/90">
                        {row.correct}/{row.total}
                      </span>
                    </>
                  ) : (
                    <span className="shrink-0 text-[12px] text-white/45">sem perguntas</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section
          aria-label="Ficha de acertos e tempo"
          className={`min-h-0 flex-1 rounded-2xl border border-white/15 bg-white/7 p-2.5 sm:p-3.5 lg:order-2 lg:flex lg:max-h-[480px] ${
            step === "ficha" ? "flex" : "hidden"
          }`}
        >
          <KumonChart
            correct={correct}
            total={total}
            elapsedMs={elapsedMs}
            standardMs={standardMs}
            className="size-full min-h-0"
          />
        </section>
      </div>

      <div className="grid shrink-0 gap-2.5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
        {hasMissed ? (
          <GameButton variant="play" size="lg" className="whitespace-nowrap uppercase" onClick={onTrainMissed}>
            Treinar o que errei
          </GameButton>
        ) : null}
        <div className="grid grid-cols-2 gap-2.5 lg:contents">
          <GameButton variant={hasMissed ? "ghost" : "play"} onClick={onRetry}>
            Refazer
          </GameButton>
          <GameButton variant="plain" onClick={onExit}>
            Voltar
          </GameButton>
        </div>
      </div>
    </div>
  );
}
