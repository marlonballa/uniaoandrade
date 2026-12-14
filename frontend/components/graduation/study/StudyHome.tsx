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
import type { StudyFormat } from "@/lib/graduation/study-types";
import type { GraduationCurriculum } from "@/lib/graduation/types";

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

  const newCount = pool.filter((entry) => entry.isNew).length;
  const previousCount = pool.length - newCount;
  const questionCount = assessment?.exercises.length ?? 0;
  const minutes = assessment ? Math.max(1, Math.round(assessment.standardMs / 60000)) : 0;
  const testEnabled = assessmentAvailable && assessment !== null;
  const testCategoryNames = useMemo(() => {
    if (!assessment) return [];
    const ids = new Set(assessment.exercises.map((exercise) => exercise.categoryId));
    return curriculum.categories.filter((category) => ids.has(category.id)).map((category) => category.name);
  }, [assessment, curriculum.categories]);
  const questionLabel = questionCount === 1 ? "1 pergunta" : `${questionCount} perguntas`;
  const testScope =
    testCategoryNames.length === 1
      ? `${questionLabel} de ${testCategoryNames[0]}`
      : `${questionLabel} de ${testCategoryNames.length} categorias`;

  return (
    <main>
      <section className="relative overflow-hidden bg-navy-deep px-6 pb-10 pt-32 sm:px-10 sm:pb-12 lg:px-18 lg:pt-36">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-red/12 blur-3xl"
        />
        <div className="relative mx-auto max-w-[1200px]">
          <span className="font-sans text-[13px] font-medium uppercase tracking-[0.18em] text-red">
            Estudar para o exame
          </span>
          <h1 className="mt-4 font-display text-3xl leading-[1.15] text-paper sm:text-[42px]">
            {belt.name}
          </h1>
          <p className="mt-3 font-sans text-base leading-relaxed text-white/80 sm:text-lg">
            {pool.length === 0
              ? belt.grade
              : `${belt.grade} · ${pool.length} itens no exame (${newCount} novos + ${previousCount} de faixas anteriores)`}
          </p>

          <div
            ref={beltRowRef}
            role="group"
            aria-label="Escolha a faixa"
            className="-mx-6 mt-6 flex gap-2 overflow-x-auto px-6 pb-1 sm:mx-0 sm:px-0"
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
                  className={`min-h-[44px] shrink-0 rounded-xl border px-4 py-2.5 font-sans text-sm font-semibold transition-colors ${
                    selected
                      ? "border-paper bg-paper text-navy-deep"
                      : "border-white/20 text-white/80 hover:bg-white/10 hover:text-paper"
                  }`}
                >
                  {option.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bg-paper px-6 py-10 sm:px-10 sm:py-12 lg:px-18">
        <div className="mx-auto max-w-[760px]">
          <div className="rounded-2xl bg-navy p-6 text-paper">
            <span className="font-sans text-[13px] font-medium uppercase tracking-[0.18em] text-white/70">
              Simulado da faixa
            </span>
            <h2 className="mt-2 font-display text-xl leading-tight">Teste de Assimilação</h2>
            {testEnabled ? (
              <p className="mt-3 font-sans text-base leading-relaxed text-white/80">
                {testScope}, tempo padrão de {minutes} min. No fim, seu Grupo de 1 a 4.
              </p>
            ) : (
              <p className="mt-3 font-sans text-base leading-relaxed text-white/80">
                Disponível quando a faixa tiver pelo menos 3 itens
              </p>
            )}
            <button
              type="button"
              disabled={!testEnabled}
              onClick={onStartTest}
              className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-paper px-6 py-3 font-sans text-sm font-semibold text-navy-deep transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              Começar o teste
            </button>
          </div>

          <h2 className="mt-10 font-display text-xl leading-tight text-ink">
            Treinar em blocos curtos
          </h2>
          <p className="mt-2 font-sans text-base text-muted">
            Cerca de 10 exercícios, sem cronômetro, no seu tempo.
          </p>

          {blocks.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-line bg-white p-5 font-sans text-base text-ink">
              Ainda não há itens cadastrados para esta faixa.
            </p>
          ) : (
            <ul className="mt-5 flex flex-col gap-3">
              {blocks.map((block) => (
                <li key={block.categoryId ?? "misturado"}>
                  <button
                    type="button"
                    onClick={() => onStartBlock(block.categoryId)}
                    className="block min-h-[44px] w-full rounded-2xl border border-line bg-white p-5 text-left transition-colors hover:border-navy-light"
                  >
                    <span className="block font-display text-base leading-tight text-ink">
                      {block.title}
                    </span>
                    <span className="mt-1.5 block font-sans text-sm text-muted">
                      {block.categoryId === null
                        ? "Todas as categorias da faixa"
                        : `${block.newCount} novos nesta faixa + ${block.totalCount - block.newCount} anteriores`}
                    </span>
                    <span className="mt-2 block font-sans text-sm text-ink">
                      {block.formats.map((format) => FORMAT_LABELS[format]).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-8 font-sans text-sm leading-relaxed text-muted">
            As categorias aparecem aqui quando a equipe cadastra itens no Construtor. Nada fica
            salvo neste aparelho: cada bloco começa do zero.
          </p>
        </div>
      </section>
    </main>
  );
}
