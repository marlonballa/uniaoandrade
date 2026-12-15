"use client";

import type { StudyCardInfo } from "@/lib/graduation/study-cards";
import type { StudyFormat } from "@/lib/graduation/study-types";
import { focusOnMount } from "./ExerciseShared";
import { CardFan } from "./game/CardFan";
import { Confetti } from "./game/Confetti";
import { GameButton } from "./game/GameButton";
import { GameIcon } from "./game/GameIcons";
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
  /** Cartas distintas acertadas ao menos uma vez no bloco. */
  cards: readonly StudyCardInfo[];
  /** Itens do bloco acertados na primeira tentativa. */
  firstTryCorrect: number;
  /** Total de itens do bloco. */
  total: number;
  elapsedMs: number;
  bestCombo: number;
  weakItems: WeakItemView[];
  onNewBlock: () => void;
  onStartTest: () => void;
  onExit: () => void;
};

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const seconds = total % 60;
  return `${Math.floor(total / 60)}:${seconds < 10 ? "0" : ""}${seconds}`;
}

function Kpi({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-white/15 bg-white/7 p-3">
      <b className="block font-display text-[22px] font-black tabular-nums">{value}</b>
      <span className="block text-xs leading-tight opacity-75">{label}</span>
    </div>
  );
}

export default function BlockSummary({
  categoryName,
  beltName,
  cards,
  firstTryCorrect,
  total,
  elapsedMs,
  bestCombo,
  weakItems,
  onNewBlock,
  onStartTest,
  onExit,
}: BlockSummaryProps) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[760px] flex-col items-center justify-center gap-2.5 px-[18px] py-7 text-center">
      <Confetti />
      <p className="font-sans text-[13px] font-bold uppercase tracking-[0.14em] text-gold">
        {categoryName} · {beltName}
      </p>
      <h2 ref={focusOnMount} tabIndex={-1} className="font-display text-[28px] font-black leading-tight outline-none focus-visible:outline-none!">
        Coleção completa
      </h2>
      <p className="text-white/80">
        {cards.length === 1 ? "1 carta" : `${cards.length} cartas`} da rodada {cards.length === 1 ? "é sua" : "são suas"}.
      </p>

      {cards.length > 0 ? <CardFan cards={cards} /> : null}

      <div className="my-1.5 mb-3.5 grid w-full grid-cols-3 gap-2.5">
        <Kpi value={`${firstTryCorrect}/${total}`} label="acertos de primeira" />
        <Kpi value={formatElapsed(elapsedMs)} label="tempo" />
        <Kpi value={String(bestCombo)} label="maior combo" />
      </div>

      {weakItems.length > 0 ? (
        <section className="w-full text-left" aria-labelledby="block-weak-title">
          <h3 id="block-weak-title" className="font-display text-base font-black">
            Vale reforçar
          </h3>
          <ul className="mt-2.5 divide-y divide-white/10 rounded-2xl border border-white/15 bg-white/7">
            {weakItems.map((weak) => (
              <li key={weak.itemId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="break-words text-[15px] font-bold">{weak.title}</p>
                  <p className="text-[13px] text-white/70">{FORMAT_LABELS[weak.format]}</p>
                </div>
                {weak.videoId ? (
                  <a
                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(weak.videoId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Ver vídeo: ${weak.title}`}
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

      <div className="mt-3 grid w-full max-w-[420px] gap-2.5">
        <GameButton variant="play" size="lg" className="uppercase" onClick={onNewBlock}>
          Mais uma rodada
        </GameButton>
        <GameButton variant="ghost" onClick={onStartTest}>
          Encarar o desafio da faixa
        </GameButton>
        <GameButton variant="plain" onClick={onExit}>
          Voltar ao início
        </GameButton>
      </div>
    </div>
  );
}
