"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { STUDY_CHECKLIST_STORAGE_KEY } from "@/lib/graduation/constants";
import type { GraduationPersistenceMode } from "@/lib/graduation/db";
import {
  buildCategoryProgressionView,
  buildCumulativeExamView,
  getItemVideoIds,
} from "@/lib/graduation/rules";
import {
  clearStudyChecklist,
  loadStoredCurriculum,
  loadStudyChecklist,
  subscribeCurriculumChanges,
  toggleStudyChecklistItem,
} from "@/lib/graduation/storage";
import type {
  BeltSlug,
  CumulativeScope,
  GraduationBelt,
  GraduationCurriculum,
  GraduationItem,
} from "@/lib/graduation/types";
import {
  formatBeltDisplayTitle,
  getCategoryRuleTheme,
  getStudyItemRowPresentation,
} from "@/lib/graduation/category-theme";
import { BeltBadge } from "./BeltBadge";
import { CategoryRuleLegend } from "./CategoryRuleLegend";
import { ImageLightboxModal, YouTubeEmbedModal } from "./MediaModals";

export type StudyMode = "belt" | "category";

export type GraduationHubProps = {
  initialCurriculum: GraduationCurriculum;
  persistenceMode?: GraduationPersistenceMode;
  initialBeltSlug?: string;
  initialMode?: StudyMode;
  initialCategorySlug?: string;
};

type ActiveVideoModal = {
  videoId: string;
  title: string;
};

type ActiveImageModal = {
  src: string;
  alt: string;
};

function renderMovementTitle(title: string) {
  return title.split(/(\s\+\s)/g).map((part, index) =>
    part.trim() === "+" ? (
      <span className="belt-guide-plus" key={`${index}-plus`} aria-label="combinação">
        +
      </span>
    ) : (
      part
    ),
  );
}

function formatBeltHeading(belt: GraduationBelt): string {
  return formatBeltDisplayTitle(belt);
}

function formatItemCount(count: number): string {
  return `${count} ${count === 1 ? "item" : "itens"}`;
}

function formatExamCount(count: number): string {
  return `${count} ${count === 1 ? "item no exame" : "itens no exame"}`;
}

function formatNewCount(count: number): string {
  return `${count} ${count === 1 ? "novo nesta faixa" : "novos nesta faixa"}`;
}

function formatSequenceNumber(value: number): string {
  return String(value).padStart(2, "0");
}

function SearchIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 5.5v13l11-6.5-11-6.5Z" />
    </svg>
  );
}

function NoteIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M5 6h14M5 12h14M5 18h9" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden="true"
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

type StudyItemRowProps = {
  item: GraduationItem;
  sequenceNumber: number;
  isChecked: boolean;
  onToggleChecked: (itemId: string) => void;
  originBadge?: {
    belt: GraduationBelt;
    isNewInTargetBelt: boolean;
    categoryCumulative: boolean;
  };
  insideColoredCard?: boolean;
  onOpenVideo: (modal: ActiveVideoModal) => void;
  onOpenImage: (modal: ActiveImageModal) => void;
};

function StudyItemRow({
  item,
  sequenceNumber,
  isChecked,
  onToggleChecked,
  originBadge,
  insideColoredCard = false,
  onOpenVideo,
  onOpenImage,
}: StudyItemRowProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  const notesPanelId = useId();
  const hasNotes = item.notes.trim().length > 0;
  const videoIds = getItemVideoIds(item);
  const hasVideo = videoIds.length > 0;
  const hasImage = Boolean(item.imageUrl);
  const hasActions = hasNotes || hasVideo || hasImage;

  const videoButtonLabel = item.videoTitle
    ? `Assistir vídeo: ${item.videoTitle}`
    : "Assistir vídeo";

  const presentation = originBadge
    ? getStudyItemRowPresentation({
        cumulative: originBadge.categoryCumulative,
        isNewInTargetBelt: originBadge.isNewInTargetBelt,
        originBelt: originBadge.belt,
        isChecked,
        insideColoredCard,
      })
    : getStudyItemRowPresentation({
        cumulative: false,
        isNewInTargetBelt: false,
        originBelt: { name: "", isCustomDan: false, beltColor: "white" },
        isChecked,
        insideColoredCard: false,
      });

  return (
    <li
      className={`px-4 py-4 transition-colors sm:px-6 ${presentation.rowSurfaceClass}`}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <label className="mt-0.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => onToggleChecked(item.id)}
            aria-label={`Marcar ${item.title} como treinado`}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-red ${
              isChecked
                ? "border-navy bg-navy text-paper"
                : "border-line bg-paper text-transparent hover:border-navy-light"
            }`}
          >
            <CheckIcon />
          </span>
        </label>

        <span
          aria-hidden="true"
          className="w-6 shrink-0 pt-1 font-sans text-xs font-bold tracking-[0.06em] text-red tabular-nums"
        >
          {formatSequenceNumber(sequenceNumber)}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p
              className={`min-w-0 flex-1 font-sans text-[15px] font-semibold leading-snug break-words sm:text-base ${
                isChecked ? "text-muted line-through decoration-line" : "text-ink"
              }`}
            >
              {renderMovementTitle(item.title)}
              {presentation.showInlineNewLabel ? (
                <span className="ml-1.5 font-sans text-xs font-bold text-red-deep">
                  · {presentation.inlineNewText}
                </span>
              ) : null}
            </p>

            {originBadge ? (
              <BeltBadge
                beltColor={presentation.beltColor}
                compact
                title={presentation.beltTooltip}
                className="mt-1 shrink-0"
              />
            ) : null}
          </div>

          {item.subtitle ? (
            <p className="mt-1 font-sans text-sm leading-relaxed text-muted">
              {item.subtitle}
            </p>
          ) : null}

          {(item.answerItems ?? []).length > 0 ? (
            <ol className="mt-2 list-decimal space-y-0.5 pl-5 font-sans text-sm leading-relaxed text-muted">
              {(item.answerItems ?? []).map((entry, index) => (
                <li key={`${index}-${entry}`}>{entry}</li>
              ))}
            </ol>
          ) : null}

          {hasActions ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {videoIds.map((videoId, index) => (
                <button
                  key={videoId}
                  type="button"
                  onClick={() =>
                    onOpenVideo({
                      videoId,
                      title:
                        index === 0
                          ? item.videoTitle || item.title
                          : `${item.title} · vídeo ${index + 1}`,
                    })
                  }
                  className="inline-flex max-w-full items-center gap-2 rounded-full border border-navy/20 bg-navy/5 px-3.5 py-1.5 font-sans text-xs font-semibold text-navy transition-colors hover:border-red hover:bg-red/5 hover:text-red-deep"
                >
                  <span className="shrink-0 text-red">
                    <PlayIcon />
                  </span>
                  <span className="truncate">
                    {index === 0 ? videoButtonLabel : `Vídeo ${index + 1}`}
                  </span>
                </button>
              ))}

              {hasImage && item.imageUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    onOpenImage({
                      src: item.imageUrl as string,
                      alt: item.imageAlt || item.title,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1.5 pr-3.5 font-sans text-xs font-semibold text-ink transition-colors hover:border-navy-light hover:text-navy-deep"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.imageUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-6 w-6 rounded-full border border-line object-cover"
                  />
                  <span>Ver imagem</span>
                </button>
              ) : null}

              {hasNotes ? (
                <button
                  type="button"
                  aria-expanded={notesOpen}
                  aria-controls={notesPanelId}
                  onClick={() => setNotesOpen((current) => !current)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 py-1.5 font-sans text-xs font-semibold text-muted transition-colors hover:border-navy-light hover:text-ink"
                >
                  <NoteIcon />
                  <span>{notesOpen ? "Ocultar observações" : "Ver observações"}</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {hasNotes && notesOpen ? (
            <div
              id={notesPanelId}
              className="mt-3 rounded-xl border border-line bg-surface px-4 py-3 font-sans text-sm leading-relaxed whitespace-pre-line text-muted"
            >
              {item.notes}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export default function GraduationHub({
  initialCurriculum,
  persistenceMode = "database",
  initialBeltSlug,
  initialMode = "belt",
  initialCategorySlug,
}: GraduationHubProps) {
  const [localCurriculum, setLocalCurriculum] =
    useState<GraduationCurriculum>(initialCurriculum);
  const curriculum =
    persistenceMode === "database" ? initialCurriculum : localCurriculum;
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [mode, setMode] = useState<StudyMode>(initialMode);
  const [selectedBeltSlug, setSelectedBeltSlug] = useState<BeltSlug>(
    initialBeltSlug ?? initialCurriculum.belts[0]?.slug ?? "branca",
  );
  const [scope, setScope] = useState<CumulativeScope>("cumulative");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryFilterId, setSelectedCategoryFilterId] = useState<string | null>(
    null,
  );
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>(
    initialCategorySlug ?? "",
  );
  const [videoModal, setVideoModal] = useState<ActiveVideoModal | null>(null);
  const [imageModal, setImageModal] = useState<ActiveImageModal | null>(null);

  const beltTabId = useId();
  const categoryTabId = useId();
  const beltPanelId = useId();
  const categoryPanelId = useId();

  useEffect(() => {
    let active = true;

    const hydrateFromStorage = () => {
      if (!active) return;
      if (persistenceMode === "local") {
        setLocalCurriculum(loadStoredCurriculum(initialCurriculum));
      }
      setCheckedIds(loadStudyChecklist());
    };

    queueMicrotask(hydrateFromStorage);

    const unsubscribe =
      persistenceMode === "local"
        ? subscribeCurriculumChanges(initialCurriculum, (next) => {
            if (active) {
              setLocalCurriculum(next);
            }
          })
        : () => {};

    const handleChecklistStorage = (event: StorageEvent) => {
      if (event.key === STUDY_CHECKLIST_STORAGE_KEY || event.key === null) {
        if (active) {
          setCheckedIds(loadStudyChecklist());
        }
      }
    };

    window.addEventListener("storage", handleChecklistStorage);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("storage", handleChecklistStorage);
    };
  }, [initialCurriculum, persistenceMode]);

  const sortedBelts = useMemo(
    () => [...curriculum.belts].sort((left, right) => left.order - right.order),
    [curriculum.belts],
  );

  const effectiveBeltSlug = useMemo(() => {
    if (sortedBelts.some((belt) => belt.slug === selectedBeltSlug)) {
      return selectedBeltSlug;
    }
    return sortedBelts[0]?.slug ?? "branca";
  }, [sortedBelts, selectedBeltSlug]);

  const checkedIdSet = useMemo(() => new Set(checkedIds), [checkedIds]);

  const beltFullSummary = useMemo(
    () =>
      buildCumulativeExamView(curriculum, effectiveBeltSlug, {
        scope: "cumulative",
      }),
    [curriculum, effectiveBeltSlug],
  );

  const scopedAllCategoriesSummary = useMemo(
    () =>
      buildCumulativeExamView(curriculum, effectiveBeltSlug, {
        scope,
      }),
    [curriculum, effectiveBeltSlug, scope],
  );

  const effectiveCategoryFilterId = useMemo(() => {
    if (
      selectedCategoryFilterId &&
      scopedAllCategoriesSummary.groups.some(
        (group) => group.category.id === selectedCategoryFilterId,
      )
    ) {
      return selectedCategoryFilterId;
    }
    return null;
  }, [selectedCategoryFilterId, scopedAllCategoriesSummary.groups]);

  const filteredSummary = useMemo(
    () =>
      buildCumulativeExamView(curriculum, effectiveBeltSlug, {
        scope,
        categoryId: effectiveCategoryFilterId,
        query: searchQuery,
      }),
    [curriculum, effectiveBeltSlug, scope, effectiveCategoryFilterId, searchQuery],
  );

  const beltCheckedCount = useMemo(() => {
    let count = 0;
    for (const group of beltFullSummary.groups) {
      for (const entry of group.items) {
        if (checkedIdSet.has(entry.item.id)) {
          count += 1;
        }
      }
    }
    return count;
  }, [beltFullSummary.groups, checkedIdSet]);

  const beltProgressPercent =
    beltFullSummary.totalCount > 0
      ? Math.round((beltCheckedCount / beltFullSummary.totalCount) * 100)
      : 0;

  const { activeCategories, hiddenEmptyVisibleCategoriesTotal } = useMemo(() => {
    const sortedCategories = [...curriculum.categories].sort(
      (left, right) => left.order - right.order,
    );
    const active: Array<{
      category: GraduationCurriculum["categories"][number];
      activeCount: number;
    }> = [];
    let hiddenEmpty = 0;

    for (const category of sortedCategories) {
      if (!category.visible) {
        continue;
      }
      const activeCount = curriculum.items.filter(
        (item) => item.archivedAt === null && item.categoryId === category.id,
      ).length;
      if (activeCount > 0) {
        active.push({ category, activeCount });
      } else {
        hiddenEmpty += 1;
      }
    }

    return {
      activeCategories: active,
      hiddenEmptyVisibleCategoriesTotal: hiddenEmpty,
    };
  }, [curriculum.categories, curriculum.items]);

  const effectiveCategoryEntry = useMemo(() => {
    if (activeCategories.length === 0) {
      return null;
    }
    const matched = activeCategories.find(
      (entry) =>
        entry.category.slug === selectedCategorySlug ||
        entry.category.id === selectedCategorySlug,
    );
    return matched ?? activeCategories[0];
  }, [activeCategories, selectedCategorySlug]);

  const categoryProgressionGroups = useMemo(() => {
    if (!effectiveCategoryEntry) {
      return [];
    }
    return buildCategoryProgressionView(curriculum, effectiveCategoryEntry.category.id);
  }, [curriculum, effectiveCategoryEntry]);

  const syncUrlParams = useCallback(
    (next: { mode: StudyMode; beltSlug?: string; categorySlug?: string }) => {
      if (typeof window === "undefined") {
        return;
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("modo");
      url.searchParams.delete("faixa");
      url.searchParams.delete("categoria");

      if (next.mode === "category") {
        url.searchParams.set("modo", "categoria");
        if (next.categorySlug) {
          url.searchParams.set("categoria", next.categorySlug);
        }
      } else if (next.beltSlug) {
        url.searchParams.set("faixa", next.beltSlug);
      }

      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    },
    [],
  );

  const handleModeChange = useCallback(
    (nextMode: StudyMode) => {
      setMode(nextMode);
      syncUrlParams({
        mode: nextMode,
        beltSlug: effectiveBeltSlug,
        categorySlug: effectiveCategoryEntry?.category.slug,
      });
    },
    [effectiveBeltSlug, effectiveCategoryEntry, syncUrlParams],
  );

  const handleSelectBelt = useCallback(
    (slug: BeltSlug) => {
      setSelectedBeltSlug(slug);
      syncUrlParams({ mode: "belt", beltSlug: slug });
    },
    [syncUrlParams],
  );

  const handleSelectCategory = useCallback(
    (slug: string) => {
      setSelectedCategorySlug(slug);
      syncUrlParams({ mode: "category", categorySlug: slug });
    },
    [syncUrlParams],
  );

  const handleToggleChecked = useCallback((itemId: string) => {
    setCheckedIds(toggleStudyChecklistItem(itemId));
  }, []);

  const handleClearChecklist = useCallback(() => {
    setCheckedIds(clearStudyChecklist());
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategoryFilterId(null);
    setScope("cumulative");
  }, []);

  const handleCloseVideo = useCallback(() => setVideoModal(null), []);
  const handleCloseImage = useCallback(() => setImageModal(null), []);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    effectiveCategoryFilterId !== null ||
    scope === "new-only";

  const selectedCategoryTheme = effectiveCategoryEntry
    ? getCategoryRuleTheme(effectiveCategoryEntry.category.cumulative)
    : null;

  return (
    <main>
      <section className="relative overflow-hidden bg-navy-deep px-6 pb-12 pt-32 sm:px-10 sm:pb-14 lg:px-18 lg:pt-36">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-red/12 blur-3xl"
        />

        <div className="relative mx-auto max-w-[1200px]">
          <span className="font-sans text-[13px] font-medium uppercase tracking-[0.18em] text-red">
            Central de Graduação
          </span>
          <h1 className="mt-4 max-w-[820px] font-display text-3xl leading-[1.15] text-paper sm:text-[42px]">
            Conteúdo oficial dos exames de faixa
          </h1>
          <p className="mt-4 max-w-[680px] font-sans text-base leading-relaxed text-white/80 sm:text-lg">
            Consulte com calma os movimentos e tópicos cobrados em cada exame na União
            Andrade. Nas categorias cumulativas, cada graduação soma as técnicas novas com
            tudo o que foi aprendido nas faixas anteriores; nas categorias específicas de
            faixa, aparecem apenas os requisitos da graduação escolhida.
          </p>

          <div
            role="tablist"
            aria-label="Modo de consulta do programa de graduação"
            className="mt-8 inline-flex w-full max-w-md flex-col gap-1.5 rounded-2xl border border-white/15 bg-white/5 p-1.5 sm:w-auto sm:max-w-none sm:flex-row"
            onKeyDown={(event) => {
              if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                event.preventDefault();
                handleModeChange(mode === "belt" ? "category" : "belt");
              }
            }}
          >
            <button
              id={beltTabId}
              type="button"
              role="tab"
              aria-selected={mode === "belt"}
              aria-controls={beltPanelId}
              onClick={() => handleModeChange("belt")}
              className={`rounded-xl px-5 py-3 font-sans text-sm font-semibold transition-all ${
                mode === "belt"
                  ? "bg-paper text-navy-deep shadow-[0_8px_24px_oklch(0.05_0.02_264/0.35)]"
                  : "text-white/80 hover:bg-white/10 hover:text-paper"
              }`}
            >
              Estudar por faixa
            </button>
            <button
              id={categoryTabId}
              type="button"
              role="tab"
              aria-selected={mode === "category"}
              aria-controls={categoryPanelId}
              onClick={() => handleModeChange("category")}
              className={`rounded-xl px-5 py-3 font-sans text-sm font-semibold transition-all ${
                mode === "category"
                  ? "bg-paper text-navy-deep shadow-[0_8px_24px_oklch(0.05_0.02_264/0.35)]"
                  : "text-white/80 hover:bg-white/10 hover:text-paper"
              }`}
            >
              Explorar por categoria
            </button>
          </div>

          <Link
            href={`/graduacao/treinar?faixa=${encodeURIComponent(effectiveBeltSlug)}`}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-xl border border-white/25 px-5 py-3 font-sans text-sm font-semibold text-paper transition-colors hover:bg-white/10 sm:ml-3 sm:mt-0 sm:align-top"
          >
            Treinar e testar
          </Link>
        </div>
      </section>

      {mode === "belt" ? (
        <div id={beltPanelId} role="tabpanel" aria-labelledby={beltTabId}>
          <section
            aria-label="Seleção de graduação"
            className="border-b border-line bg-surface px-6 py-8 sm:px-10 sm:py-10 lg:px-18"
          >
            <div className="mx-auto max-w-[1200px]">
              <p className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                Selecione a graduação do seu exame
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {sortedBelts.map((belt) => {
                  const isSelected = belt.slug === effectiveBeltSlug;
                  return (
                    <button
                      key={belt.slug}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectBelt(belt.slug)}
                      className={`flex min-h-[76px] flex-col items-start justify-between gap-2.5 rounded-xl border p-3.5 text-left transition-all ${
                        isSelected
                          ? "border-navy-deep bg-navy-deep text-paper shadow-[0_8px_24px_oklch(0.05_0.02_264/0.22)]"
                          : "border-line bg-paper text-ink hover:border-navy-light hover:shadow-[0_6px_18px_oklch(0.2_0.03_264/0.06)]"
                      }`}
                    >
                      <BeltBadge beltColor={belt.beltColor} />
                      <div className="min-w-0">
                        <span className="block font-sans text-sm font-semibold leading-tight">
                          {belt.name}
                        </span>
                        <span
                          className={`mt-0.5 block font-sans text-xs ${
                            isSelected ? "text-white/70" : "text-muted"
                          }`}
                        >
                          {belt.grade}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="bg-paper px-6 py-10 sm:px-10 sm:py-14 lg:px-18">
            <div className="mx-auto max-w-[1200px] space-y-8">
              <div
                className={`belt-guide-level--${beltFullSummary.targetBelt.beltColor} overflow-hidden rounded-2xl border border-line bg-paper`}
              >
                <div
                  className="flex flex-col gap-6 border-b border-line px-5 py-6 sm:px-7 lg:flex-row lg:items-center lg:justify-between"
                  style={{ backgroundColor: "var(--belt-guide-belt-wash)" }}
                >
                  <div className="flex items-start gap-4 sm:items-center">
                    <div className="pt-1 sm:pt-0">
                      <BeltBadge beltColor={beltFullSummary.targetBelt.beltColor} />
                    </div>
                    <div>
                      <p className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                        {beltFullSummary.targetBelt.grade}
                      </p>
                      <h2 className="mt-1 font-display text-2xl leading-tight text-ink sm:text-3xl">
                        {formatBeltHeading(beltFullSummary.targetBelt)}
                      </h2>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="rounded-xl border border-line bg-paper px-4 py-2.5">
                      <p className="font-sans text-sm font-bold text-ink tabular-nums">
                        {formatExamCount(beltFullSummary.totalCount)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-red/20 bg-paper px-4 py-2.5">
                      <p className="font-sans text-sm font-semibold text-red-deep tabular-nums">
                        {formatNewCount(beltFullSummary.newCount)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-line bg-paper px-4 py-2.5">
                      <p className="font-sans text-sm font-medium text-muted tabular-nums">
                        {beltFullSummary.previousCount} de faixas anteriores
                      </p>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-4 sm:px-7">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="font-sans text-sm font-medium text-ink tabular-nums">
                      {beltCheckedCount} de {beltFullSummary.totalCount} marcados como
                      treinados neste dispositivo
                    </p>
                    {beltCheckedCount > 0 ? (
                      <button
                        type="button"
                        onClick={handleClearChecklist}
                        className="font-sans text-xs font-semibold text-red underline underline-offset-4 transition-colors hover:text-red-deep"
                      >
                        Zerar marcações
                      </button>
                    ) : null}
                  </div>

                  <div
                    role="progressbar"
                    aria-label="Progresso local de estudo nesta graduação"
                    aria-valuenow={beltCheckedCount}
                    aria-valuemin={0}
                    aria-valuemax={beltFullSummary.totalCount}
                    className="mt-2.5 h-2 w-full overflow-hidden rounded-full border border-line/70 bg-surface"
                  >
                    <div
                      className="h-full rounded-full bg-navy transition-[width] duration-300 ease-out"
                      style={{ width: `${beltProgressPercent}%` }}
                    />
                  </div>
                  <p className="mt-2 font-sans text-xs text-muted">
                    Use as caixas ao lado de cada movimento para acompanhar sua prática no
                    seu ritmo. As marcações ficam salvas apenas neste navegador.
                  </p>
                </div>
              </div>

              <div className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div
                    role="group"
                    aria-label="Escopo do conteúdo exibido"
                    className="inline-flex w-full flex-col gap-1 rounded-xl border border-line bg-paper p-1 sm:w-auto sm:flex-row"
                  >
                    <button
                      type="button"
                      aria-pressed={scope === "cumulative"}
                      onClick={() => setScope("cumulative")}
                      className={`rounded-lg px-4 py-2 font-sans text-sm font-semibold transition-colors ${
                        scope === "cumulative"
                          ? "bg-navy-deep text-paper"
                          : "text-ink hover:bg-surface"
                      }`}
                    >
                      Tudo do exame (cumulativo)
                    </button>
                    <button
                      type="button"
                      aria-pressed={scope === "new-only"}
                      onClick={() => setScope("new-only")}
                      className={`rounded-lg px-4 py-2 font-sans text-sm font-semibold transition-colors ${
                        scope === "new-only"
                          ? "bg-navy-deep text-paper"
                          : "text-ink hover:bg-surface"
                      }`}
                    >
                      Só novidades desta faixa
                    </button>
                  </div>

                  <div className="relative flex-1 lg:max-w-md">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
                      <SearchIcon />
                    </span>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Buscar movimento, tradução ou observação..."
                      aria-label="Buscar movimento, tradução ou observação"
                      className="w-full rounded-xl border border-line bg-paper py-2.5 pl-10 pr-10 font-sans text-sm text-ink placeholder:text-muted focus:border-navy-light"
                    />
                    {searchQuery.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Limpar busca"
                        className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink"
                      >
                        <ClearIcon />
                      </button>
                    ) : null}
                  </div>
                </div>

                {scopedAllCategoriesSummary.groups.length > 0 ? (
                  <div
                    role="group"
                    aria-label="Filtrar por categoria técnica"
                    className="flex flex-wrap items-center gap-2"
                  >
                    <button
                      type="button"
                      aria-pressed={effectiveCategoryFilterId === null}
                      onClick={() => setSelectedCategoryFilterId(null)}
                      className={`rounded-full border px-3.5 py-1.5 font-sans text-xs font-semibold transition-colors sm:text-sm ${
                        effectiveCategoryFilterId === null
                          ? "border-red bg-red/10 text-red-deep"
                          : "border-line bg-paper text-ink hover:border-navy-light"
                      }`}
                    >
                      Todas ({scopedAllCategoriesSummary.totalCount})
                    </button>
                    {scopedAllCategoriesSummary.groups.map((group) => {
                      const isActive = effectiveCategoryFilterId === group.category.id;
                      return (
                        <button
                          key={group.category.id}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => setSelectedCategoryFilterId(group.category.id)}
                          className={`rounded-full border px-3.5 py-1.5 font-sans text-xs font-semibold transition-colors sm:text-sm ${
                            isActive
                              ? "border-red bg-red/10 text-red-deep"
                              : "border-line bg-paper text-ink hover:border-navy-light"
                          }`}
                        >
                          {group.category.name} ({group.items.length})
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              {filteredSummary.groups.length === 0 ? (
                <div className="rounded-2xl border border-line bg-surface px-6 py-10 text-center">
                  <h3 className="font-display text-lg text-ink sm:text-xl">
                    {searchQuery.trim().length > 0
                      ? "Nenhum movimento encontrado para essa busca"
                      : "Nenhum item exibido com os filtros atuais"}
                  </h3>
                  <p className="mx-auto mt-2 max-w-lg font-sans text-sm leading-relaxed text-muted">
                    {searchQuery.trim().length > 0
                      ? "Revise o termo digitado ou limpe os filtros para consultar todo o programa oficial desta faixa."
                      : "Esta graduação ainda possui poucos itens exclusivos publicados. Você pode exibir o programa cumulativo completo para revisar todas as faixas anteriores."}
                  </p>
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="mt-5 rounded-xl bg-navy-deep px-5 py-2.5 font-sans text-sm font-semibold text-paper transition-opacity hover:opacity-90"
                    >
                      Limpar filtros
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-6">
                  <CategoryRuleLegend />
                  {filteredSummary.groups.map((group) => {
                    const theme = getCategoryRuleTheme(group.category.cumulative);
                    return (
                      <section
                        key={group.category.id}
                        aria-labelledby={`cat-heading-${group.category.id}`}
                        className={`${theme.softCardClass} overflow-hidden rounded-2xl border-2`}
                      >
                        <header
                          className={`${theme.headerClass} flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4 sm:px-6`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span
                                aria-hidden="true"
                                className={`rounded-md px-1.5 py-0.5 font-sans text-xs font-bold tracking-[0.08em] tabular-nums ${theme.positionBadgeClass}`}
                              >
                                {formatSequenceNumber(group.category.order + 1)}
                              </span>
                              <h3
                                id={`cat-heading-${group.category.id}`}
                                className="font-display text-lg leading-snug text-ink sm:text-xl"
                              >
                                {group.category.name}
                              </h3>
                            </div>
                            {group.category.description ? (
                              <p
                                className={`mt-1.5 max-w-3xl font-sans text-sm leading-relaxed ${theme.subtextClass}`}
                              >
                                {group.category.description}
                              </p>
                            ) : null}
                          </div>

                          <span className="shrink-0 rounded-full border border-line bg-paper px-3 py-1 font-sans text-xs font-semibold text-muted tabular-nums">
                            {formatItemCount(group.items.length)}
                          </span>
                        </header>

                        <ol
                          aria-label={`Movimentos de ${group.category.name} para ${formatBeltHeading(beltFullSummary.targetBelt)}`}
                          className={`divide-y ${theme.dividerClass}`}
                        >
                          {group.items.map((itemView) => (
                            <StudyItemRow
                              key={itemView.item.id}
                              item={itemView.item}
                              sequenceNumber={itemView.sequenceNumber}
                              isChecked={checkedIdSet.has(itemView.item.id)}
                              onToggleChecked={handleToggleChecked}
                              originBadge={{
                                belt: itemView.originBelt,
                                isNewInTargetBelt: itemView.isNewInTargetBelt,
                                categoryCumulative: group.category.cumulative,
                              }}
                              insideColoredCard
                              onOpenVideo={setVideoModal}
                              onOpenImage={setImageModal}
                            />
                          ))}
                        </ol>
                      </section>
                    );
                  })}
                </div>
              )}

              {beltFullSummary.hiddenEmptyVisibleCategoriesCount > 0 ? (
                <aside
                  role="note"
                  className="rounded-2xl border border-line bg-surface px-5 py-4 font-sans text-sm leading-relaxed text-muted"
                >
                  Outras categorias do programa oficial estão sendo cadastradas pela equipe
                  da escola e aparecerão aqui automaticamente à medida que forem publicadas.
                </aside>
              ) : null}
            </div>
          </section>
        </div>
      ) : (
        <div id={categoryPanelId} role="tabpanel" aria-labelledby={categoryTabId}>
          <section
            aria-label="Seleção de categoria técnica"
            className="border-b border-line bg-surface px-6 py-8 sm:px-10 sm:py-10 lg:px-18"
          >
            <div className="mx-auto max-w-[1200px]">
              <p className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                Escolha uma categoria técnica publicada
              </p>
              <CategoryRuleLegend className="mt-3" />

              {activeCategories.length === 0 ? (
                <p className="mt-4 font-sans text-sm text-muted">
                  Nenhuma categoria publicada com movimentos ativos no momento.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {activeCategories.map(({ category, activeCount }) => {
                    const isSelected = effectiveCategoryEntry?.category.id === category.id;
                    const theme = getCategoryRuleTheme(category.cumulative);
                    return (
                      <button
                        key={category.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectCategory(category.slug)}
                        className={`flex flex-col justify-between gap-3 rounded-2xl p-5 text-left transition-all ${
                          isSelected
                            ? `${theme.cardClass} ${theme.selectedRingClass} border-2`
                            : `${theme.softCardClass} border opacity-90 hover:opacity-100 hover:shadow-[0_6px_18px_oklch(0.2_0.03_264/0.06)]`
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-sans text-xs font-bold tracking-[0.08em] tabular-nums ${theme.accentNumberClass}`}
                            >
                              {formatSequenceNumber(category.order + 1)}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 font-sans text-xs font-semibold tabular-nums ${
                                isSelected
                                  ? "border-line bg-white/60 text-ink"
                                  : "border-line bg-white/60 text-muted"
                              }`}
                            >
                              {formatItemCount(activeCount)}
                            </span>
                          </div>
                          <h2 className="mt-2 font-display text-base leading-snug sm:text-lg">
                            {category.name}
                          </h2>
                          {category.description ? (
                            <p
                              className={`mt-1.5 line-clamp-2 font-sans text-sm leading-relaxed ${
                                theme.subtextClass
                              }`}
                            >
                              {category.description}
                            </p>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <section className="bg-paper px-6 py-10 sm:px-10 sm:py-14 lg:px-18">
            <div className="mx-auto max-w-[1200px] space-y-6">
              {effectiveCategoryEntry && selectedCategoryTheme ? (
                <>
                  <div
                    className={`${selectedCategoryTheme.softCardClass} flex flex-wrap items-end justify-between gap-4 rounded-2xl border-2 p-5`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-red">
                        Progressão por graduação
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3">
                        <h2 className="font-display text-2xl leading-tight text-ink sm:text-3xl">
                          {effectiveCategoryEntry.category.name}
                        </h2>
                      </div>
                      {effectiveCategoryEntry.category.description ? (
                        <p
                          className={`mt-2 max-w-3xl font-sans text-sm leading-relaxed sm:text-base ${selectedCategoryTheme.subtextClass}`}
                        >
                          {effectiveCategoryEntry.category.description}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-full border border-line bg-surface px-4 py-1.5 font-sans text-xs font-semibold text-muted tabular-nums">
                      {formatItemCount(effectiveCategoryEntry.activeCount)}
                    </span>
                  </div>

                  <div className="space-y-6">
                    {categoryProgressionGroups.map(({ belt, items }) => (
                      <section
                        key={belt.slug}
                        aria-labelledby={`prog-${effectiveCategoryEntry.category.id}-${belt.slug}`}
                        className={`belt-guide-level--${belt.beltColor} overflow-hidden rounded-2xl border border-line bg-paper`}
                      >
                        <header
                          className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6"
                          style={{ backgroundColor: "var(--belt-guide-belt-wash)" }}
                        >
                          <div className="flex items-center gap-3.5">
                            <BeltBadge beltColor={belt.beltColor} />
                            <div>
                              <p className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-muted">
                                {belt.grade}
                              </p>
                              <h3
                                id={`prog-${effectiveCategoryEntry.category.id}-${belt.slug}`}
                                className="font-display text-base leading-snug text-ink sm:text-lg"
                              >
                                {formatBeltHeading(belt)}
                              </h3>
                            </div>
                          </div>

                          <span className="shrink-0 rounded-full border border-line bg-paper px-3 py-1 font-sans text-xs font-semibold text-muted tabular-nums">
                            {formatItemCount(items.length)}
                          </span>
                        </header>

                        <ol
                          aria-label={`${effectiveCategoryEntry.category.name} para ${formatBeltHeading(belt)}`}
                          className="divide-y divide-line"
                        >
                          {items.map((item, index) => (
                            <StudyItemRow
                              key={item.id}
                              item={item}
                              sequenceNumber={index + 1}
                              isChecked={checkedIdSet.has(item.id)}
                              onToggleChecked={handleToggleChecked}
                              onOpenVideo={setVideoModal}
                              onOpenImage={setImageModal}
                            />
                          ))}
                        </ol>
                      </section>
                    ))}
                  </div>
                </>
              ) : null}

              {hiddenEmptyVisibleCategoriesTotal > 0 ? (
                <aside
                  role="note"
                  className="rounded-2xl border border-line bg-surface px-5 py-4 font-sans text-sm leading-relaxed text-muted"
                >
                  Outras categorias do programa oficial estão sendo cadastradas pela equipe
                  da escola e aparecerão aqui automaticamente à medida que forem publicadas.
                </aside>
              ) : null}
            </div>
          </section>
        </div>
      )}

      {videoModal ? (
        <YouTubeEmbedModal
          videoId={videoModal.videoId}
          title={videoModal.title}
          onClose={handleCloseVideo}
        />
      ) : null}

      {imageModal ? (
        <ImageLightboxModal
          src={imageModal.src}
          alt={imageModal.alt}
          onClose={handleCloseImage}
        />
      ) : null}
    </main>
  );
}
