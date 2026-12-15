"use client";

import { useState } from "react";
import { YouTubeEmbedModal } from "@/components/graduation/MediaModals";
import { KUMON_GROUP_LABELS, type KumonGroup } from "@/lib/graduation/study-assessment";
import { focusOnMount } from "./ExerciseShared";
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
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function Card({ label, value, note, dark }: { label: string; value: string; note?: string; dark?: boolean }) {
  return (
    <div
      className={`rounded-xl border px-2 py-4 text-center ${
        dark ? "border-navy bg-navy text-paper" : "border-line bg-surface text-ink"
      }`}
    >
      <p className={`font-sans text-[12px] ${dark ? "text-white/80" : "text-muted"}`}>{label}</p>
      <p className={`mt-1 font-display text-[22px] leading-none ${dark ? "text-paper" : "text-navy-deep"}`}>{value}</p>
      <p className={`mt-1 min-h-[16px] font-sans text-[11px] ${dark ? "text-white/80" : "text-muted"}`}>{note ?? ""}</p>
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
  const [video, setVideo] = useState<{ videoId: string; title: string } | null>(null);

  return (
    <div className="min-h-full bg-paper">
      <header className="bg-navy-deep px-6 pb-8 pt-10 text-paper">
        <div className="mx-auto max-w-[640px]">
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80">
            Teste de Assimilação · {beltName}
          </p>
          <h1 ref={focusOnMount} tabIndex={-1} className="mt-3 font-display text-[34px] leading-tight outline-none focus-visible:outline-none!">
            Grupo {group}
          </h1>
          <p className="mt-2 font-sans text-base text-white/90">{KUMON_GROUP_LABELS[group]}</p>
        </div>
      </header>

      <div className="mx-auto max-w-[640px] px-5 pb-12 pt-6">
        <div className="grid grid-cols-3 gap-3">
          <Card label="Acertos" value={`${correct}/${total}`} />
          <Card label="Tempo" value={formatClock(elapsedMs)} note={`padrão ${formatClock(standardMs)}`} />
          <Card label="Resultado" value={`Grupo ${group}`} dark />
        </div>

        <div className="mt-6 rounded-xl border border-line bg-white p-3">
          <KumonChart correct={correct} total={total} elapsedMs={elapsedMs} standardMs={standardMs} />
        </div>

        <section className="mt-8" aria-labelledby="assessment-cat-title">
          <h2 id="assessment-cat-title" className="font-display text-[16px] text-ink">
            Acertos por categoria
          </h2>
          <table className="mt-3 w-full overflow-hidden rounded-xl border border-line bg-surface font-sans text-[15px]">
            <thead>
              <tr className="border-b border-line text-left text-[13px] text-muted">
                <th scope="col" className="px-4 py-2 font-semibold">Categoria</th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">Acertos</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.categoryId} className="border-b border-line last:border-b-0">
                  <th scope="row" className="px-4 py-3 text-left font-semibold text-ink">{row.name}</th>
                  <td className="px-4 py-3 text-right tabular-nums text-ink">
                    {row.correct}/{row.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {missed.length > 0 ? (
          <section className="mt-8" aria-labelledby="assessment-missed-title">
            <h2 id="assessment-missed-title" className="font-display text-[16px] text-ink">
              Para rever
            </h2>
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
              {missed.map((item) => (
                <li key={item.itemId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <p className="min-w-0 font-sans text-[15px] font-semibold text-ink">{item.title}</p>
                  {item.videoId ? (
                    <button
                      type="button"
                      onClick={() => setVideo({ videoId: item.videoId as string, title: item.title })}
                      aria-label={`Ver vídeo: ${item.title}`}
                      className="inline-flex min-h-[44px] shrink-0 items-center font-sans text-sm font-semibold text-navy underline underline-offset-4"
                    >
                      ver vídeo
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="mt-8 font-sans text-[15px] text-ink">A execução se prova no dojang, com o seu Kyosanim.</p>

        <div className="mt-6 flex flex-col gap-3">
          {missed.length > 0 ? (
            <button
              type="button"
              onClick={onTrainMissed}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-navy-deep px-5 py-3 font-sans text-[15px] font-semibold text-paper"
            >
              Treinar o que errei
            </button>
          ) : null}
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl border-2 border-navy-deep px-5 py-3 font-sans text-[15px] font-semibold text-navy-deep"
          >
            Refazer o teste
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[44px] items-center justify-center font-sans text-sm font-semibold text-navy underline underline-offset-4"
          >
            Voltar ao treino
          </button>
        </div>

        <p className="mt-8 font-sans text-[13px] leading-relaxed text-muted">
          Grupo 1: 90% ou mais dentro do tempo. Grupo 2: 90% ou mais fora do tempo, ou 75% a 89% dentro do tempo.
          Grupo 3: 60% a 89% nos demais casos. Grupo 4: abaixo de 60%. Nada fica salvo neste aparelho.
        </p>
      </div>

      {video ? (
        <div className="relative z-[70]">
          <YouTubeEmbedModal videoId={video.videoId} title={video.title} onClose={() => setVideo(null)} />
        </div>
      ) : null}
    </div>
  );
}
