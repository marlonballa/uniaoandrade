"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  isAssessmentAvailable,
  listStudyBlocks,
  resolveStudyBelt,
} from "@/lib/graduation/study-catalog";
import { buildAssessment } from "@/lib/graduation/study-assessment";
import { buildStudyPool } from "@/lib/graduation/study-pool";
import { createRng } from "@/lib/graduation/study-random";
import { buildCardCatalog, categoryArt } from "@/lib/graduation/study-cards";
import { BLOCK_SIZE, type StudyFormat } from "@/lib/graduation/study-types";
import type { GraduationCurriculum } from "@/lib/graduation/types";
import { BeltBadge } from "@/components/graduation/BeltBadge";
import { CardDeck } from "./game/CardDeck";
import { GameButton } from "./game/GameButton";
import { GameIcon } from "./game/GameIcons";

export const FORMAT_LABELS: Record<StudyFormat, string> = {
  choice: "Escolha",
  "media-to-name": "Vídeo ou imagem para nome",
  "name-to-media": "Nome para vídeo ou imagem",
  match: "Relação",
  memory: "Memória",
  order: "Ordene",
};

// Semente fixa: os números do cartão do Teste são só de exibição.
const DISPLAY_SEED = 7;

// Estimativa honesta: tempo padrão médio de cerca de 15 s por carta.
const SECONDS_PER_CARD = 15;

type StudyHomeProps = {
  curriculum: GraduationCurriculum;
  beltSlug: string;
  onSelectBelt: (slug: string) => void;
  onStartBlock: (categoryId: string | null) => void;
  onStartTest: () => void;
};

export default function StudyHome({
  curriculum,
  beltSlug,
  onSelectBelt,
  onStartBlock,
  onStartTest,
}: StudyHomeProps) {
  const belts = useMemo(
    () => [...curriculum.belts].sort((a, b) => a.order - b.order),
    [curriculum.belts],
  );
  const belt = resolveStudyBelt(curriculum, beltSlug);
  const pool = useMemo(() => buildStudyPool(curriculum, belt.slug), [curriculum, belt.slug]);
  const blocks = useMemo(() => listStudyBlocks(curriculum, belt.slug), [curriculum, belt.slug]);
  const assessmentAvailable = useMemo(
    () => isAssessmentAvailable(curriculum, belt.slug),
    [curriculum, belt.slug],
  );
  const assessment = useMemo(
    () =>
      assessmentAvailable ? buildAssessment(curriculum, belt.slug, createRng(DISPLAY_SEED)) : null,
    [assessmentAvailable, curriculum, belt.slug],
  );

  // Na tela estreita, a faixa escolhida pode ficar fora da fileira rolável: traz o chip para o centro.
  const beltRowRef = useRef<HTMLDivElement>(null);
  const selectedChipRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const row = beltRowRef.current;
    const chip = selectedChipRef.current;
    if (!row || !chip) return;
    const rowBox = row.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();
    row.scrollLeft += chipBox.left - rowBox.left - (rowBox.width - chipBox.width) / 2;
  }, [belt.slug]);

  const deckCards = useMemo(() => {
    const catalog = [...buildCardCatalog(curriculum, belt.slug).values()];
    const ordered = [
      ...catalog.filter((card) => card.art.kind !== "icon"),
      ...catalog.filter((card) => card.art.kind === "icon"),
    ];
    // Uma carta por categoria primeiro (com mídia na frente), depois completa com as demais.
    const picked: typeof ordered = [];
    const seen = new Set<string>();
    for (const card of ordered) {
      if (picked.length >= 3) break;
      if (seen.has(card.categoryId)) continue;
      seen.add(card.categoryId);
      picked.push(card);
    }
    for (const card of ordered) {
      if (picked.length >= 3) break;
      if (!picked.includes(card)) picked.push(card);
    }
    return picked;
  }, [curriculum, belt.slug]);
  const categoryIndex = useMemo(() => {
    const map = new Map<string, number>();
    curriculum.categories.forEach((category, index) => map.set(category.id, index));
    return map;
  }, [curriculum.categories]);
  const categoryById = useMemo(
    () => new Map(curriculum.categories.map((category) => [category.id, category])),
    [curriculum.categories],
  );
  const stops = blocks.filter((block) => block.categoryId !== null);
  const roundSize = Math.min(BLOCK_SIZE, pool.length);
  const roundMinutes = Math.max(1, Math.round((roundSize * SECONDS_PER_CARD) / 60));

  const questionCount = assessment?.exercises.length ?? 0;
  const minutes = assessment ? Math.max(1, Math.round(assessment.standardMs / 60000)) : 0;
  const testEnabled = assessmentAvailable && assessment !== null;
  const testCategoryNames = useMemo(() => {
    if (!assessment) return [];
    const ids = new Set(assessment.exercises.map((exercise) => exercise.categoryId));
    return curriculum.categories.filter((category) => ids.has(category.id)).map((category) => category.name);
  }, [assessment, curriculum.categories]);
  const questionLabel = questionCount === 1 ? "1 pergunta" : `${questionCount} perguntas`;
  const challengeLine = testEnabled
    ? `Teste de assimilação, ${questionLabel}, ${minutes} min`
    : "Disponível quando a faixa tiver pelo menos 3 itens";
  const testScope =
    testCategoryNames.length === 1
      ? `${questionLabel} de ${testCategoryNames[0]}`
      : `${questionLabel} de ${testCategoryNames.length} categorias`;

  return (
    <main className="bg-navy-deep font-sans text-white [background-image:radial-gradient(120%_70%_at_50%_-10%,var(--navy-light),transparent_60%)]">
      <div className="mx-auto max-w-[1240px] px-5 pb-10 pt-24 lg:px-8 lg:pt-28">
        <div className="flex items-center justify-between gap-3">
          <span className="font-display text-[13px] font-bold uppercase tracking-[0.06em] text-white/85">
            Estudar para o exame
          </span>
          <span className="text-[13px] text-white/70">Nada fica salvo neste aparelho</span>
        </div>

        <div
          ref={beltRowRef}
          role="group"
          aria-label="Escolha a faixa"
          className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {belts.map((option) => {
            const selected = option.slug === belt.slug;
            return (
              <button
                key={option.slug}
                ref={selected ? selectedChipRef : undefined}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectBelt(option.slug)}
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] font-bold transition-colors focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-paper! ${
                  selected
                    ? "border-paper bg-paper text-navy-deep"
                    : "border-white/15 bg-white/7 text-white hover:bg-white/12"
                }`}
              >
                <BeltBadge beltColor={option.beltColor} compact />
                {option.name}
              </button>
            );
          })}
        </div>

        {blocks.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-white/15 bg-white/7 p-5 text-base text-white">
            Ainda não há itens cadastrados para esta faixa.
          </p>
        ) : (
          <div className="mt-3 grid gap-6 lg:mt-6 lg:grid-cols-[300px_1fr_300px] lg:items-start lg:gap-8">
            <section className="flex flex-col items-center text-center lg:order-2">
              <div className="flex items-center gap-3.5 self-stretch rounded-[18px] border border-white/15 bg-white/7 px-3.5 py-3 text-left lg:max-w-[420px] lg:self-center">
                <div
                  aria-hidden="true"
                  className="grid size-16 shrink-0 place-items-center rounded-full [background:conic-gradient(var(--gold)_0_0%,rgb(255_255_255/0.13)_0)]"
                >
                  <div className="grid size-[52px] place-items-center rounded-full bg-navy-deep">
                    <BeltBadge beltColor={belt.beltColor} />
                  </div>
                </div>
                <div className="min-w-0">
                  <h1 className="font-display text-lg font-black leading-tight">{belt.name}</h1>
                  <p className="mt-1 text-xs text-white/75">
                    {belt.grade} · {pool.length} itens no exame · {stops.length}{" "}
                    {stops.length === 1 ? "categoria" : "categorias"}
                  </p>
                </div>
              </div>

              <CardDeck cards={deckCards} className="mt-5" />

              <p className="text-sm text-white/75">
                Rodada rápida de {roundSize} {roundSize === 1 ? "carta" : "cartas"}, cerca de {roundMinutes}{" "}
                {roundMinutes === 1 ? "minuto" : "minutos"}
              </p>
              <GameButton
                variant="play"
                size="lg"
                className="mt-3 uppercase lg:max-w-[420px]"
                onClick={() => onStartBlock(null)}
              >
                Treinar agora
              </GameButton>
            </section>

            <section className="lg:order-1">
              <h2 className="font-display text-[13px] font-bold uppercase tracking-[0.06em] text-white/85">
                Jornada da faixa
              </h2>
              <ol className="relative mt-3 py-1.5 before:absolute before:bottom-10 before:left-8 before:top-8 before:border-l-[3px] before:border-dashed before:border-white/15 before:content-['']">
                {stops.map((block, index) => {
                  const category = block.categoryId ? categoryById.get(block.categoryId) : undefined;
                  const art = category
                    ? categoryArt(category, categoryIndex.get(category.id) ?? 0)
                    : { tone: "blue" as const, icon: "cards" as const };
                  return (
                    <li key={block.categoryId} className={index % 2 === 1 ? "pl-5" : undefined}>
                      <button
                        type="button"
                        onClick={() => onStartBlock(block.categoryId)}
                        className="group relative mb-4 flex min-h-11 w-full items-center gap-3.5 rounded-2xl text-left focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-paper!"
                      >
                        <span
                          className={`grid h-[62px] w-[66px] shrink-0 place-items-center rounded-full transition-transform group-active:translate-y-1 ${
                            index === 0
                              ? "bg-red shadow-[0_6px_0_var(--red-deep)]"
                              : "border-2 border-white/15 bg-navy-light shadow-[0_6px_0_rgb(0_0_0/0.45)]"
                          }`}
                        >
                          <GameIcon name={art.icon} className="size-7 text-white" />
                        </span>
                        <span className="min-w-0">
                          <span className="block break-words font-display text-[15px] font-bold leading-tight">
                            {block.title}
                          </span>
                          <span className="mt-1 block text-xs text-white/70">
                            {block.newCount} {block.newCount === 1 ? "novo" : "novos"}
                            {block.totalCount - block.newCount > 0 ? ` + ${block.totalCount - block.newCount} de faixas anteriores` : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
                <li className="lg:hidden">
                  <button
                    type="button"
                    disabled={!testEnabled}
                    onClick={onStartTest}
                    className="group relative flex min-h-11 w-full items-center gap-3.5 rounded-2xl text-left focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-paper! disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="grid h-[62px] w-[66px] shrink-0 place-items-center rounded-[20px] bg-gold shadow-[0_6px_0_var(--gold-deep)] transition-transform group-active:translate-y-1">
                      <GameIcon name="trophy" className="size-7 text-navy-deep" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-display text-[15px] font-bold leading-tight">
                        Desafio da faixa
                      </span>
                      <span className="mt-1 block text-xs text-white/70">{challengeLine}</span>
                    </span>
                  </button>
                </li>
              </ol>
            </section>

            <section className="hidden lg:order-3 lg:block">
              <h2 className="font-display text-[13px] font-bold uppercase tracking-[0.06em] text-white/85">
                Desafio da faixa
              </h2>
              <GameButton
                variant="gold"
                disabled={!testEnabled}
                onClick={onStartTest}
                className="mt-3 w-full !justify-start gap-3.5 text-left"
              >
                <GameIcon name="trophy" className="size-9 shrink-0" />
                <span className="min-w-0">
                  <span className="block font-display text-base font-bold leading-tight">Fazer o desafio</span>
                  <span className="mt-0.5 block text-[13px] font-medium">
                    {testEnabled ? `${testScope}. Descubra seu Grupo, de 1 a 4` : challengeLine}
                  </span>
                </span>
              </GameButton>
              <div className="mt-4 rounded-[18px] border border-white/15 bg-white/7 p-4 text-sm leading-normal">
                <h3 className="font-display font-bold">Como funciona</h3>
                <ul className="mt-1 list-disc pl-[18px] text-white/85">
                  <li className="mt-1.5">Cada técnica do exame vira uma carta</li>
                  <li className="mt-1.5">Acertou, a carta entra na sua coleção da rodada</li>
                  <li className="mt-1.5">Errou, ela volta no fim para você tentar de novo</li>
                  <li className="mt-1.5">O desafio mede acertos e tempo, como no Kumon</li>
                </ul>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
