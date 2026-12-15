"use client";

import { useState, type ReactNode } from "react";

import { KUMON_GROUP_LABELS, type KumonGroup } from "@/lib/graduation/study-assessment";
import { focusOnMount } from "./ExerciseShared";
import { Confetti } from "./game/Confetti";
import { GameButton } from "./game/GameButton";
import { GameIcon } from "./game/GameIcons";
import KumonChart from "./KumonChart";

export type MissedItemView = { itemId: string; title: string; videoId: string | null };

type AssessmentResultProps = {
  beltName: string;
  group: KumonGroup;
  correct: number;
  total: number;
  elapsedMs: number;
  standardMs: number;
  rows: { categoryId: string; name: string; correct: number; total: number }[];
  missed: MissedItemView[];
  onTrainMissed: () => void;
  onRetry: () => void;
  onExit: () => void;
};

export function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const GROUPS: readonly KumonGroup[] = [1, 2, 3, 4];
const GROUP_NOTES: Record<KumonGroup, string> = {
  1: "90%+ no ritmo",
  2: "quase lá",
  3: "continue treinando",
  4: "vale revisar",
};

function Kpi({ value, label, hint }: { value: string; label: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-white/15 bg-white/7 px-3 py-2.5">
      <b className="block font-display text-[22px] font-black leading-tight tabular-nums">{value}</b>
      <span className="text-xs opacity-75">{label}</span>
      {hint ? <span className="block text-[11px] font-bold text-gold">{hint}</span> : null}
    </div>
  );
}

const MISSED_PREVIEW = 8;

function SectionTitle({ id, children, aside }: { id: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h3 id={id} className="font-display text-base font-black">
        {children}
      </h3>
      {aside}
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
  missed,
  onTrainMissed,
  onRetry,
  onExit,
}: AssessmentResultProps) {
  const [showAllMissed, setShowAllMissed] = useState(false);
  const inRhythm = elapsedMs <= standardMs;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  // Piores assuntos primeiro: é onde vale estudar.
  const sortedRows = [...rows].sort(
    (a, b) => a.correct / Math.max(1, a.total) - b.correct / Math.max(1, b.total) || b.total - a.total,
  );
  const visibleMissed = showAllMissed ? missed : missed.slice(0, MISSED_PREVIEW);

  return (
    <div className="mx-auto w-full max-w-[640px] px-[18px] py-6 lg:max-w-[1080px] lg:px-8 lg:py-10">
      {group <= 2 ? <Confetti /> : null}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        {/* Coluna 1: o resultado */}
        <div className="flex flex-col gap-3 text-center lg:text-left">
          <div>
            <p className="font-sans text-[13px] font-bold uppercase tracking-[0.14em] text-gold">
              Resultado do desafio · {beltName}
            </p>
            <h2
              ref={focusOnMount}
              tabIndex={-1}
              className="font-display text-[34px] font-black leading-tight outline-none focus-visible:outline-none!"
            >
              Grupo {group} <span className="text-[20px] font-bold text-white/80">· {KUMON_GROUP_LABELS[group]}</span>
            </h2>
          </div>

          <ol className="grid w-full grid-cols-4 gap-1.5" aria-label="Grupos">
            {GROUPS.map((g) => {
              const me = g === group;
              return (
                <li
                  key={g}
                  aria-current={me ? "true" : undefined}
                  className={`rounded-xl border px-1 py-2 text-center text-[11px] leading-tight ${
                    me ? "border-gold bg-gold text-navy-deep" : "border-white/15 bg-white/7 text-white/80"
                  }`}
                >
                  <b className="block font-display text-base font-black">G{g}</b>
                  {GROUP_NOTES[g]}
                </li>
              );
            })}
          </ol>

          <div className="grid w-full grid-cols-3 gap-2 text-center">
            <Kpi value={`${correct}/${total}`} label="acertos" />
            <Kpi value={`${percent}%`} label="aproveitamento" />
            <Kpi value={formatClock(elapsedMs)} label="seu tempo" hint={inRhythm ? "no ritmo" : "acima do ritmo"} />
          </div>

          <div className="w-full rounded-2xl border border-white/15 bg-white/7 p-3">
            <KumonChart correct={correct} total={total} elapsedMs={elapsedMs} standardMs={standardMs} />
          </div>

          <details className="group rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-left text-[13px] leading-relaxed text-white/75">
            <summary className="cursor-pointer list-none font-bold text-white/90 marker:hidden">
              Como os grupos são calculados <span className="text-gold group-open:hidden">+</span>
            </summary>
            <p className="mt-1.5">
              Cada pergunta tem um ritmo esperado. Grupo 1: 90% ou mais de acertos no ritmo. Grupo 2: 90% ou mais
              acima do ritmo, ou 75% a 89% no ritmo. Grupo 3: 60% a 89% nos demais casos. Grupo 4: abaixo de 60%.
              Nada fica salvo neste aparelho.
            </p>
          </details>
        </div>

        {/* Coluna 2: o que fazer com o resultado */}
        <div className="flex flex-col gap-4 text-left">
          <section aria-labelledby="assessment-cat-title">
            <SectionTitle id="assessment-cat-title">Acertos por assunto</SectionTitle>
            <ul className="mt-2 grid gap-1.5">
              {sortedRows.map((row) => {
                const ratio = row.total > 0 ? row.correct / row.total : 0;
                const tone = ratio >= 0.9 ? "bg-emerald-400" : ratio >= 0.6 ? "bg-gold" : "bg-red";
                return (
                  <li key={row.categoryId} className="rounded-xl border border-white/10 bg-white/7 px-3 py-2">
                    <div className="flex items-center justify-between gap-3 text-[14px]">
                      <span className="min-w-0 truncate font-bold" title={row.name}>{row.name}</span>
                      <span className="shrink-0 tabular-nums text-white/85">
                        {row.correct}/{row.total}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.round(ratio * 100)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {missed.length > 0 ? (
            <section aria-labelledby="assessment-missed-title">
              <SectionTitle
                id="assessment-missed-title"
                aside={<span className="text-xs text-white/60">{missed.length} {missed.length === 1 ? "item" : "itens"}</span>}
              >
                Para rever
              </SectionTitle>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {visibleMissed.map((item) => (
                  <li key={item.itemId} className="max-w-full">
                    {item.videoId ? (
                      <a
                        href={`https://www.youtube.com/watch?v=${encodeURIComponent(item.videoId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Ver vídeo: ${item.title}`}
                        className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-gold/50 bg-gold/10 px-3 text-[13px] font-bold text-white transition hover:bg-gold/20 focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-paper!"
                      >
                        <GameIcon name="play" className="size-3.5 shrink-0 text-gold" />
                        <span className="truncate">{item.title}</span>
                      </a>
                    ) : (
                      <span className="inline-flex min-h-9 max-w-full items-center rounded-full border border-white/15 bg-white/7 px-3 text-[13px] font-bold">
                        <span className="truncate">{item.title}</span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {missed.length > MISSED_PREVIEW ? (
                <button
                  type="button"
                  onClick={() => setShowAllMissed((value) => !value)}
                  className="mt-2 text-[13px] font-bold text-gold underline underline-offset-4"
                >
                  {showAllMissed ? "Mostrar menos" : `Ver todos (${missed.length})`}
                </button>
              ) : null}
              <p className="mt-1.5 text-[12px] text-white/60">Os itens com ▶ abrem o vídeo.</p>
            </section>
          ) : null}

          <div className="grid gap-2.5">
            {missed.length > 0 ? (
              <GameButton variant="play" size="lg" className="uppercase" onClick={onTrainMissed}>
                Treinar o que errei
              </GameButton>
            ) : null}
            <div className="grid grid-cols-2 gap-2.5">
              <GameButton variant={missed.length > 0 ? "ghost" : "play"} onClick={onRetry}>
                Refazer o desafio
              </GameButton>
              <GameButton variant="plain" onClick={onExit}>
                Voltar ao início
              </GameButton>
            </div>
            <p className="text-center text-[13px] text-white/70">A execução se prova no dojang, com o seu Kyosanim.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
