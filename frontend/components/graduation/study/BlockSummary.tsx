"use client";

import { useState } from "react";
import { YouTubeEmbedModal } from "@/components/graduation/MediaModals";
import type { StudyFormat } from "@/lib/graduation/study-types";
import { focusOnMount } from "./ExerciseShared";
import { FORMAT_LABELS } from "./StudyHome";

export type WeakItemView = {
  itemId: string;
  title: string;
  format: StudyFormat;
  videoId: string | null;
};

type BlockSummaryProps = {
  categoryName: string;
  beltName: string;
  total: number;
  firstTryCorrect: number;
  redone: number;
  weakItems: WeakItemView[];
  onNewBlock: () => void;
  onStartTest: () => void;
};

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-2 py-4 text-center">
      <p className="font-display text-[26px] leading-none text-navy-deep">{value}</p>
      <p className="mt-2 font-sans text-[12px] leading-tight text-muted">{label}</p>
    </div>
  );
}

export default function BlockSummary({
  categoryName,
  beltName,
  total,
  firstTryCorrect,
  redone,
  weakItems,
  onNewBlock,
  onStartTest,
}: BlockSummaryProps) {
  const [video, setVideo] = useState<{ videoId: string; title: string } | null>(null);

  return (
    <div className="min-h-full bg-paper">
      <header className="bg-navy-deep px-6 pb-8 pt-10 text-center text-paper">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-paper">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </span>
        <h2 ref={focusOnMount} tabIndex={-1} className="mt-4 font-display text-[24px] leading-tight outline-none">
          Bloco concluído
        </h2>
        <p className="mt-2 font-sans text-sm text-white/80">
          {categoryName} · {beltName}
        </p>
      </header>

      <div className="mx-auto max-w-[640px] px-5 pb-10 pt-6">
        <div className="grid grid-cols-3 gap-3">
          <Stat value={total} label="Exercícios" />
          <Stat value={firstTryCorrect} label="Certos de primeira" />
          <Stat value={redone} label="Refeitos até acertar" />
        </div>

        {weakItems.length > 0 ? (
          <section className="mt-8" aria-labelledby="block-weak-title">
            <h3 id="block-weak-title" className="font-display text-[16px] text-ink">
              Vale reforçar
            </h3>
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
              {weakItems.map((weak) => (
                <li key={weak.itemId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-sans text-[15px] font-semibold text-ink">{weak.title}</p>
                    <p className="font-sans text-[13px] text-muted">{FORMAT_LABELS[weak.format]}</p>
                  </div>
                  {weak.videoId ? (
                    <button
                      type="button"
                      onClick={() => setVideo({ videoId: weak.videoId as string, title: weak.title })}
                      aria-label={`Ver vídeo: ${weak.title}`}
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

        <div className="mt-8 flex flex-col gap-3">
          <button
            type="button"
            onClick={onNewBlock}
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-navy-deep px-5 py-3 font-sans text-[15px] font-semibold text-paper"
          >
            Novo bloco
          </button>
          <button
            type="button"
            onClick={onStartTest}
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl border-2 border-navy-deep px-5 py-3 font-sans text-[15px] font-semibold text-navy-deep"
          >
            Fazer o Teste de Assimilação
          </button>
        </div>
      </div>

      {video ? (
        <div className="relative z-[70]">
          <YouTubeEmbedModal videoId={video.videoId} title={video.title} onClose={() => setVideo(null)} />
        </div>
      ) : null}
    </div>
  );
}
