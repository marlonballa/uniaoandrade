"use client";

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
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  const review = rows
    .filter((row) => row.total > 0 && row.correct < row.total)
    .map((row) => ({ ...row, wrong: row.total - row.correct }))
    .sort((a, b) => a.correct / a.total - b.correct / b.total || b.wrong - a.wrong);

  return (
    <div className="mx-auto w-full max-w-[560px] px-4 py-5 sm:px-6 lg:max-w-[1080px] lg:px-8 lg:py-10">
      {group <= 2 ? <Confetti /> : null}

      <header className="text-center lg:text-left">
        <p className="font-sans text-[12px] font-bold uppercase tracking-[0.14em] text-gold">
          Desafio da faixa {beltName}
        </p>
        <h2
          ref={focusOnMount}
          tabIndex={-1}
          className="mt-0.5 font-display text-[30px] font-black leading-none outline-none focus-visible:outline-none! sm:text-[36px]"
        >
          Grupo {group}
        </h2>
        <p className="mt-1 text-[15px] font-bold text-white/80">{KUMON_GROUP_LABELS[group]}</p>
      </header>

      <div className="mt-4 flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-8">
        {/* No celular os blocos são reordenados: resumo, ficha, categorias, para rever, botões. */}
        <div className="contents lg:flex lg:flex-col lg:gap-4">
          <div className="order-1 grid grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/15 bg-white/7">
            <SummaryCell label="Acertos" value={`${correct}/${total}`} hint={`${percent}%`} />
            <SummaryCell label="Tempo" value={formatClock(elapsedMs)} />
            <SummaryCell label="Resultado" value={`G${group}`} />
          </div>

          <section aria-labelledby="assessment-cat-title" className="order-3">
            <h3 id="assessment-cat-title" className="font-display text-[15px] font-black">
              Acertos por categoria
            </h3>
            <ul className="mt-2 divide-y divide-white/10 rounded-2xl border border-white/15 bg-white/7">
              {rows.map((row) => {
                const asked = row.total > 0;
                const ratio = asked ? row.correct / row.total : 0;
                return (
                  <li key={row.categoryId} className="flex items-center gap-3 px-3.5 py-2.5 text-[14px]">
                    <span
                      className={`min-w-0 flex-1 truncate font-bold ${asked ? "" : "text-white/50"}`}
                      title={row.name}
                    >
                      {row.name}
                    </span>
                    {asked ? (
                      <>
                        <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-white/10 sm:w-24" aria-hidden="true">
                          <span
                            className={`block h-full rounded-full ${toneOf(ratio)}`}
                            style={{ width: `${Math.round(ratio * 100)}%` }}
                          />
                        </span>
                        <span className="w-10 shrink-0 text-right tabular-nums text-white/90">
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

          {review.length > 0 ? (
            <section aria-labelledby="assessment-review-title" className="order-4">
              <h3 id="assessment-review-title" className="font-display text-[15px] font-black">
                Para rever
              </h3>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {review.map((row) => (
                  <li
                    key={row.categoryId}
                    className="inline-flex max-w-full items-center gap-2 rounded-full border border-red/60 bg-red/15 px-3 py-1.5 text-[13px] font-bold"
                  >
                    <span className="truncate">{row.name}</span>
                    <span className="shrink-0 rounded-full bg-white/15 px-1.5 text-[11px] tabular-nums">
                      {row.wrong} {row.wrong === 1 ? "erro" : "erros"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-4">
          <section
            aria-label="Ficha de acertos e tempo"
            className="order-2 rounded-2xl border border-white/15 bg-white/7 p-2.5 sm:p-3.5"
          >
            <KumonChart correct={correct} total={total} elapsedMs={elapsedMs} standardMs={standardMs} />
            <details className="group mt-1 px-1.5 text-[13px] leading-relaxed text-white/75">
              <summary className="cursor-pointer list-none py-1 font-bold text-white/90 marker:hidden">
                Como os grupos são calculados <span className="text-gold group-open:hidden">+</span>
              </summary>
              <p className="pb-1">
                As curvas separam os grupos, como na ficha do Kumon. Respondendo rápido, 85% de acertos já é Grupo 1,
                70% é Grupo 2 e 50% é Grupo 3. Quanto mais tempo você leva, mais acertos cada grupo pede, até deixar de
                ser alcançável. Abaixo da última curva fica o Grupo 4. Nada fica salvo neste aparelho.
              </p>
            </details>
          </section>

          <div className="order-5 grid gap-2.5">
            {hasMissed ? (
              <GameButton variant="play" size="lg" className="uppercase" onClick={onTrainMissed}>
                Treinar o que errei
              </GameButton>
            ) : null}
            <div className="grid grid-cols-2 gap-2.5">
              <GameButton variant={hasMissed ? "ghost" : "play"} onClick={onRetry}>
                Refazer
              </GameButton>
              <GameButton variant="plain" onClick={onExit}>
                Voltar
              </GameButton>
            </div>
            <p className="text-center text-[13px] text-white/65">A execução se prova no dojang, com o seu Kyosanim.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
