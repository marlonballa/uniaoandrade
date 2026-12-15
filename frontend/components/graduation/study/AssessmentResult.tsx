"use client";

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
  1: "90%+ no tempo",
  2: "quase lá",
  3: "continue treinando",
  4: "vale revisar",
};

function Kpi({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-white/15 bg-white/7 p-3">
      <b className="block font-display text-[22px] font-black tabular-nums">{value}</b>
      <span className="text-xs opacity-75">{label}</span>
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
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[640px] flex-col items-center justify-center gap-2.5 px-[18px] py-7 text-center">
      {group <= 2 ? <Confetti /> : null}
      <p className="font-sans text-[13px] font-bold uppercase tracking-[0.14em] text-gold">
        Resultado do desafio · {beltName}
      </p>
      <h2
        ref={focusOnMount}
        tabIndex={-1}
        className="font-display text-[34px] font-black leading-tight outline-none focus-visible:outline-none!"
      >
        Grupo {group}
      </h2>
      <p className="text-white/80">{KUMON_GROUP_LABELS[group]}</p>

      <ol className="my-2 grid w-full grid-cols-4 gap-1.5" aria-label="Grupos">
        {GROUPS.map((g) => {
          const me = g === group;
          return (
            <li
              key={g}
              aria-current={me ? "true" : undefined}
              className={`rounded-xl border px-1 py-2.5 text-xs ${
                me ? "border-gold bg-gold text-navy-deep" : "border-white/15 bg-white/7"
              }`}
            >
              <b className="block font-display text-base font-black">G{g}</b>
              {GROUP_NOTES[g]}
            </li>
          );
        })}
      </ol>

      <div className="mb-1 grid w-full grid-cols-3 gap-2.5">
        <Kpi value={`${correct}/${total}`} label="acertos" />
        <Kpi value={formatClock(elapsedMs)} label="tempo" />
        <Kpi value={formatClock(standardMs)} label="tempo padrão" />
      </div>

      <div className="w-full rounded-2xl border border-white/15 bg-white/7 p-3">
        <KumonChart correct={correct} total={total} elapsedMs={elapsedMs} standardMs={standardMs} />
      </div>

      <section className="mt-3 w-full text-left" aria-labelledby="assessment-cat-title">
        <h3 id="assessment-cat-title" className="font-display text-base font-black">
          Acertos por assunto
        </h3>
        <table className="mt-2.5 w-full overflow-hidden rounded-2xl border border-white/15 bg-white/7 text-[15px]">
          <thead>
            <tr className="border-b border-white/10 text-left text-[13px] text-white/70">
              <th scope="col" className="px-4 py-2 font-bold">Assunto</th>
              <th scope="col" className="px-4 py-2 text-right font-bold">Acertos</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.categoryId} className="border-b border-white/10 last:border-b-0">
                <th scope="row" className="break-words px-4 py-2.5 text-left font-bold">{row.name}</th>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {row.correct}/{row.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {missed.length > 0 ? (
        <section className="mt-3 w-full text-left" aria-labelledby="assessment-missed-title">
          <h3 id="assessment-missed-title" className="font-display text-base font-black">
            Para rever
          </h3>
          <ul className="mt-2.5 divide-y divide-white/10 rounded-2xl border border-white/15 bg-white/7">
            {missed.map((item) => (
              <li key={item.itemId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <p className="min-w-0 break-words text-[15px] font-bold">{item.title}</p>
                {item.videoId ? (
                  <a
                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(item.videoId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Ver vídeo: ${item.title}`}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-gold underline underline-offset-4 focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-paper!"
                  >
                    <GameIcon name="play" className="size-4" />
                    ver vídeo
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="mt-3 text-[15px] text-white/80">A execução se prova no dojang, com o seu Kyosanim.</p>

      <div className="mt-1 grid w-full max-w-[420px] gap-2.5">
        {missed.length > 0 ? (
          <GameButton variant="play" size="lg" className="uppercase" onClick={onTrainMissed}>
            Treinar o que errei
          </GameButton>
        ) : null}
        <GameButton variant={missed.length > 0 ? "ghost" : "play"} size={missed.length > 0 ? "md" : "lg"} className={missed.length > 0 ? "" : "uppercase"} onClick={onRetry}>
          Refazer o desafio
        </GameButton>
        <GameButton variant="plain" onClick={onExit}>
          Voltar ao início
        </GameButton>
      </div>

      <p className="mt-4 text-[13px] leading-relaxed text-white/70">
        Grupo 1: 90% ou mais dentro do tempo. Grupo 2: 90% ou mais fora do tempo, ou 75% a 89% dentro do tempo.
        Grupo 3: 60% a 89% nos demais casos. Grupo 4: abaixo de 60%. Nada fica salvo neste aparelho.
      </p>
    </div>
  );
}
