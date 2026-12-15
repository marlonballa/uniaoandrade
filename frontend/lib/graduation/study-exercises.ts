import {
  answerItemsOf,
  categoryAnswerStyleOf,
  categoryContentKind,
  isQuestionTitle,
} from "@/lib/graduation/answer-style";
import { itemMedia, itemMediaVariants, mediaKey } from "@/lib/graduation/study-pool";
import { createRng, shuffle, type Rng } from "@/lib/graduation/study-random";
import {
  STUDY_STANDARD_MS,
  type CategoryContentKind,
  type ChoiceOption,
  type ChoiceVariant,
  type OrderExercise,
  type PairExercise,
  type SingleAnswerExercise,
  type StudyFormat,
  type StudyPoolEntry,
} from "@/lib/graduation/study-types";
import type { GraduationBelt } from "@/lib/graduation/types";

const ELIGIBILITY_SEED = 1;
const CHOICE_OPTIONS = 4;
const ORDER_STEPS = 4;

/** Normaliza rótulos para comparar: trim, minúsculas e espaços colapsados. */
export function normalizeLabel(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function subtitleOf(entry: StudyPoolEntry): string {
  return (entry.item.subtitle ?? "").trim();
}

function titleOf(entry: StudyPoolEntry): string {
  return entry.item.title.trim();
}

function mediaKeyOf(entry: StudyPoolEntry): string {
  return mediaKey(itemMedia(entry.item));
}

function inCategory(pool: StudyPoolEntry[], categoryId: string): StudyPoolEntry[] {
  return pool.filter((entry) => entry.category.id === categoryId);
}

type CategoryView = { kind: CategoryContentKind; entries: StudyPoolEntry[] };

/** Itens da categoria que fazem sentido no jogo, conforme o tipo de conteúdo. */
function categoryView(pool: StudyPoolEntry[], categoryId: string): CategoryView {
  const all = inCategory(pool, categoryId);
  if (all.length === 0) return { kind: "name-meaning", entries: [] };
  // O estilo escolhido no Construtor manda; "auto" deduz pelo conteúdo.
  const style = categoryAnswerStyleOf(all[0].category);
  if (style === "study-only") return { kind: "name-meaning", entries: [] };
  const kind = style === "auto" ? categoryContentKind(all.map((entry) => entry.item)) : style;
  if (kind === "question-answer") {
    // Sem resposta cadastrada (curta ou com vários itens) não há o que perguntar.
    return { kind, entries: all.filter((entry) => subtitleOf(entry) !== "" || isListEntry(entry)) };
  }
  if (kind === "exercise-goal") {
    // A meta muda de faixa para faixa: vale só a da faixa mais recente da categoria.
    const latest = Math.max(...all.map((entry) => entry.originBelt.order));
    return { kind, entries: all.filter((entry) => entry.originBelt.order === latest) };
  }
  return { kind, entries: all.filter((entry) => !isQuestionTitle(titleOf(entry))) };
}

function partsOf(entry: StudyPoolEntry): string[] {
  return answerItemsOf(entry.item);
}

/** Lista sem ordem ("Lista" no Construtor): não gera "o que vem depois" nem "coloque na ordem". */
function isUnorderedList(entry: StudyPoolEntry): boolean {
  return entry.item.answerType === "set";
}

/** Item com resposta de vários itens (juramento, princípios...). */
function isListEntry(entry: StudyPoolEntry): boolean {
  return partsOf(entry).length >= 2;
}

/** Respostas de outras perguntas da categoria, para servir de alternativa errada. */
function foreignAnswers(target: StudyPoolEntry, categoryEntries: StudyPoolEntry[], rng: Rng): string[] {
  const own = new Set(partsOf(target).map(normalizeLabel));
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const entry of shuffle(categoryEntries, rng)) {
    if (entry.item.id === target.item.id) continue;
    for (const label of [...partsOf(entry), subtitleOf(entry)]) {
      const key = normalizeLabel(label);
      if (key === "" || own.has(key) || seen.has(key)) continue;
      seen.add(key);
      labels.push(label);
    }
  }
  return shuffle(labels, rng);
}

/** Perguntas sobre uma resposta de vários itens: o que vem depois e qual não faz parte. */
function buildListChoices(target: StudyPoolEntry, categoryEntries: StudyPoolEntry[], rng: Rng): ChoiceBuild[] {
  const parts = partsOf(target);
  const needed = CHOICE_OPTIONS - 1;
  const foreign = foreignAnswers(target, categoryEntries, rng);
  const title = titleOf(target);
  const builds: ChoiceBuild[] = [];

  if (isUnorderedList(target)) {
    // Sem ordem: "qual destes faz parte" (alternativas erradas vêm de outras respostas da categoria).
    const member = parts[Math.floor(rng() * parts.length)];
    const others = foreign.slice(0, needed);
    if (others.length === needed) {
      builds.push({
        variant: "list-member",
        prompt: `${title} Qual destes faz parte da resposta?`,
        options: shuffleOptions(
          [
            { id: target.item.id, label: member, media: null },
            ...others.map((label, index) => ({ id: `wrong:${index}`, label, media: null })),
          ],
          rng,
        ),
        correctOptionId: target.item.id,
      });
    }
  }

  const at = Math.floor(rng() * (parts.length - 1));
  const correct = parts[at + 1];
  const used = new Set([normalizeLabel(parts[at]), normalizeLabel(correct)]);
  const wrong: string[] = [];
  for (const label of [...shuffle(parts, rng), ...foreign]) {
    if (wrong.length >= needed) break;
    const key = normalizeLabel(label);
    if (used.has(key)) continue;
    used.add(key);
    wrong.push(label);
  }
  if (wrong.length === needed && !isUnorderedList(target)) {
    builds.push({
      variant: "list-next",
      prompt: `${title} O que vem depois de ${quoted(parts[at])}?`,
      options: shuffleOptions(
        [
          { id: target.item.id, label: correct, media: null },
          ...wrong.map((label, index) => ({ id: `wrong:${index}`, label, media: null })),
        ],
        rng,
      ),
      correctOptionId: target.item.id,
    });
  }

  if (parts.length >= needed && foreign.length > 0) {
    const kept = shuffle(parts, rng).slice(0, needed);
    builds.push({
      variant: "list-intruder",
      prompt: `${title} Qual destes NÃO faz parte da resposta?`,
      options: shuffleOptions(
        [
          { id: target.item.id, label: foreign[0], media: null },
          ...kept.map((label, index) => ({ id: `part:${index}`, label, media: null })),
        ],
        rng,
      ),
      correctOptionId: target.item.id,
    });
  }
  return builds;
}

/** Põe aspas só quando o texto ainda não tem. */
function quoted(text: string): string {
  return /["“”]/.test(text) ? text : `"${text}"`;
}

/** Metas próximas da certa, na mesma unidade, para completar as alternativas. */
function nearbyGoals(goal: string): string[] {
  const match = /^(\d+)(.*)$/.exec(goal.trim());
  if (!match) return [];
  const value = Number(match[1]);
  let unit = match[2];
  if (value === 1 && unit.trim() !== "" && !/s$/i.test(unit.trim())) unit = `${unit}s`;
  const candidates = [value + 5, value - 5, value + 10, value * 2, value + 15, value + 20];
  const seen = new Set<number>();
  const result: string[] = [];
  for (const candidate of candidates) {
    if (candidate < 2 || candidate === value || seen.has(candidate)) continue;
    seen.add(candidate);
    result.push(`${candidate}${unit}`);
  }
  return result;
}

function beltDistance(a: StudyPoolEntry, b: StudyPoolEntry): number {
  return Math.abs(a.originBelt.order - b.originBelt.order);
}

/**
 * Alternativas erradas: mesma categoria, rótulo diferente do alvo e entre si
 * (comparação normalizada), ordenadas por proximidade de faixa; o empate é sorteado.
 */
export function pickDistractors(
  target: StudyPoolEntry,
  candidates: StudyPoolEntry[],
  count: number,
  rng: Rng,
  labelOf: (entry: StudyPoolEntry) => string = titleOf,
): StudyPoolEntry[] {
  const used = new Set<string>([normalizeLabel(labelOf(target))]);
  const eligible = shuffle(
    candidates.filter((entry) => entry.category.id === target.category.id && entry.item.id !== target.item.id),
    rng,
  );
  eligible.sort((a, b) => beltDistance(target, a) - beltDistance(target, b));
  const picked: StudyPoolEntry[] = [];
  for (const entry of eligible) {
    if (picked.length >= count) break;
    const label = normalizeLabel(labelOf(entry));
    if (label === "" || used.has(label)) continue;
    used.add(label);
    picked.push(entry);
  }
  return picked;
}

function distinctTitleCount(entries: StudyPoolEntry[]): number {
  return new Set(entries.map((entry) => normalizeLabel(titleOf(entry)))).size;
}

type ChoiceBuild = {
  variant: ChoiceVariant;
  prompt: string;
  options: ChoiceOption[];
  correctOptionId: string;
};

function shuffleOptions(options: ChoiceOption[], rng: Rng): ChoiceOption[] {
  return shuffle(options, rng);
}

function buildQuestionAnswer(target: StudyPoolEntry, categoryEntries: StudyPoolEntry[], rng: Rng): ChoiceBuild[] {
  const needed = CHOICE_OPTIONS - 1;
  const answer = subtitleOf(target);
  // Primeiro as respostas curtas das outras perguntas; faltando, partes de respostas com vários itens.
  const short = pickDistractors(target, categoryEntries, needed, rng, subtitleOf).map(subtitleOf);
  const used = new Set([answer, ...short].map(normalizeLabel));
  const wrong = [...short];
  for (const label of foreignAnswers(target, categoryEntries, rng)) {
    if (wrong.length >= needed) break;
    if (used.has(normalizeLabel(label))) continue;
    used.add(normalizeLabel(label));
    wrong.push(label);
  }
  if (wrong.length < needed) return [];
  return [
    {
      variant: "question-to-answer",
      prompt: titleOf(target),
      options: shuffleOptions(
        [
          { id: target.item.id, label: answer, media: null },
          ...wrong.map((label, index) => ({ id: `wrong:${index}`, label, media: null })),
        ],
        rng,
      ),
      correctOptionId: target.item.id,
    },
  ];
}

function buildExerciseGoal(target: StudyPoolEntry, categoryEntries: StudyPoolEntry[], rng: Rng): ChoiceBuild[] {
  const goal = subtitleOf(target);
  if (goal === "") return [];
  const needed = CHOICE_OPTIONS - 1;
  // Primeiro as metas reais dos outros exercícios; depois metas vizinhas na mesma unidade.
  const real = pickDistractors(
    target,
    categoryEntries.filter((entry) => subtitleOf(entry) !== ""),
    needed,
    rng,
    subtitleOf,
  ).map((entry) => ({ id: entry.item.id, label: subtitleOf(entry), media: null }));
  const used = new Set([goal, ...real.map((option) => option.label)].map(normalizeLabel));
  const options: ChoiceOption[] = [...real];
  for (const label of shuffle(nearbyGoals(goal), rng)) {
    if (options.length >= needed) break;
    if (used.has(normalizeLabel(label))) continue;
    used.add(normalizeLabel(label));
    options.push({ id: `goal:${label}`, label, media: null });
  }
  if (options.length < needed) return [];
  return [
    {
      variant: "exercise-to-goal",
      prompt: `Qual é a meta de ${titleOf(target)} na faixa ${target.originBelt.name}?`,
      options: shuffleOptions([{ id: target.item.id, label: goal, media: null }, ...options], rng),
      correctOptionId: target.item.id,
    },
  ];
}

function buildChoiceVariants(
  target: StudyPoolEntry,
  categoryEntries: StudyPoolEntry[],
  kind: CategoryContentKind,
  rng: Rng,
): ChoiceBuild[] {
  if (kind === "question-answer") {
    return isListEntry(target)
      ? buildListChoices(target, categoryEntries, rng)
      : buildQuestionAnswer(target, categoryEntries, rng);
  }
  if (kind === "exercise-goal") return buildExerciseGoal(target, categoryEntries, rng);
  const builds: ChoiceBuild[] = [];
  const needed = CHOICE_OPTIONS - 1;
  const title = titleOf(target);
  const subtitle = subtitleOf(target);
  const withSubtitle = categoryEntries.filter((entry) => subtitleOf(entry) !== "");

  if (subtitle !== "") {
    // Alternativas com o mesmo título do alvo seriam ambíguas.
    const sameTitleFree = withSubtitle.filter(
      (entry) => normalizeLabel(titleOf(entry)) !== normalizeLabel(title),
    );
    const distractors = pickDistractors(target, sameTitleFree, needed, rng, subtitleOf);
    if (distractors.length === needed) {
      builds.push({
        variant: "title-to-subtitle",
        prompt: `O que significa ${title}?`,
        options: shuffleOptions(
          [target, ...distractors].map((entry) => ({ id: entry.item.id, label: subtitleOf(entry), media: null })),
          rng,
        ),
        correctOptionId: target.item.id,
      });
    }

    const sameSubtitleFree = withSubtitle.filter(
      (entry) => normalizeLabel(subtitleOf(entry)) !== normalizeLabel(subtitle),
    );
    const titleDistractors = pickDistractors(target, sameSubtitleFree, needed, rng, titleOf);
    if (titleDistractors.length === needed) {
      builds.push({
        variant: "subtitle-to-title",
        prompt: `Qual destes significa ${quoted(subtitle)}?`,
        options: shuffleOptions(
          [target, ...titleDistractors].map((entry) => ({ id: entry.item.id, label: titleOf(entry), media: null })),
          rng,
        ),
        correctOptionId: target.item.id,
      });
    }
  }

  if (target.category.cumulative) {
    const titleIsUnique =
      categoryEntries.filter((entry) => normalizeLabel(titleOf(entry)) === normalizeLabel(title)).length === 1;
    const belts = new Map<string, GraduationBelt>();
    for (const entry of categoryEntries) belts.set(entry.originBelt.slug, entry.originBelt);
    if (titleIsUnique && belts.size >= 2) {
      const others = shuffle(
        [...belts.values()].filter((belt) => belt.slug !== target.originBelt.slug),
        rng,
      ).sort(
        (a, b) =>
          Math.abs(a.order - target.originBelt.order) - Math.abs(b.order - target.originBelt.order),
      );
      const chosen = [target.originBelt, ...others.slice(0, needed)];
      const names = new Set(chosen.map((belt) => normalizeLabel(belt.name)));
      if (names.size === chosen.length) {
        builds.push({
          variant: "item-to-belt",
          prompt: `Em que faixa ${title} passa a ser cobrado?`,
          options: shuffleOptions(
            chosen.map((belt) => ({ id: belt.slug, label: belt.name, media: null })),
            rng,
          ),
          correctOptionId: target.originBelt.slug,
        });
      }
    }
  }
  return builds;
}

export type SingleAnswerOptions = {
  /** false impede a variante item-to-belt (limite por bloco ou teste). */
  allowItemToBelt?: boolean;
};

export function buildSingleAnswerExercise(
  format: "choice" | "media-to-name" | "name-to-media",
  target: StudyPoolEntry,
  pool: StudyPoolEntry[],
  rng: Rng,
  options: SingleAnswerOptions = {},
): SingleAnswerExercise | null {
  const { kind, entries: categoryEntries } = categoryView(pool, target.category.id);
  if (!categoryEntries.some((entry) => entry.item.id === target.item.id)) return null;
  const base = {
    id: `${format}:${target.item.id}`,
    format,
    categoryId: target.category.id,
    itemId: target.item.id,
    itemBeltSlug: target.originBelt.slug,
    itemVideoId: target.item.videoId ?? null,
    standardMs: STUDY_STANDARD_MS[format],
  };

  if (format === "choice") {
    if (kind === "name-meaning" && distinctTitleCount(categoryEntries) < CHOICE_OPTIONS) return null;
    const all = buildChoiceVariants(target, categoryEntries, kind, rng);
    // item-to-belt só entra quando o item não tem outra variante.
    const others = all.filter((build) => build.variant !== "item-to-belt");
    const builds = others.length > 0 ? others : options.allowItemToBelt === false ? [] : all;
    if (builds.length === 0) return null;
    const build = builds[Math.floor(rng() * builds.length)];
    return {
      ...base,
      variant: build.variant,
      prompt: build.prompt,
      promptMedia: null,
      options: build.options,
      correctOptionId: build.correctOptionId,
    };
  }

  // Pergunta e resposta não tem "nome" para ligar a um vídeo.
  if (kind === "question-answer") return null;
  const media = itemMedia(target.item);
  if (!media) return null;

  const targetKey = mediaKey(media);
  if (format === "media-to-name") {
    // Com vários vídeos, cada pergunta sorteia um deles.
    const variants = itemMediaVariants(target.item);
    const promptMedia = variants.length > 1 ? variants[Math.floor(rng() * variants.length)] : media;
    // Alternativa que mostra algum vídeo do alvo deixaria duas respostas certas.
    const targetKeys = new Set(variants.map(mediaKey));
    const otherMedia = categoryEntries.filter(
      (entry) =>
        mediaKeyOf(entry) !== targetKey &&
        !itemMediaVariants(entry.item).some((variant) => targetKeys.has(mediaKey(variant))),
    );
    const distractors = pickDistractors(target, otherMedia, CHOICE_OPTIONS - 1, rng, titleOf);
    if (distractors.length < CHOICE_OPTIONS - 1) return null;
    return {
      ...base,
      variant: null,
      prompt: promptMedia.kind === "video" ? "Qual destes aparece no vídeo?" : "Qual destes aparece na imagem?",
      promptMedia,
      options: shuffleOptions(
        [target, ...distractors].map((entry) => ({ id: entry.item.id, label: titleOf(entry), media: null })),
        rng,
      ),
      correctOptionId: target.item.id,
    };
  }

  // As 4 opções precisam mostrar mídias diferentes entre si e do alvo.
  // Um distrator com o mesmo nome do alvo também seria uma resposta certa.
  const sameKind = categoryEntries.filter(
    (entry) =>
      itemMedia(entry.item)?.kind === media.kind &&
      (entry.item.id === target.item.id || normalizeLabel(titleOf(entry)) !== normalizeLabel(titleOf(target))),
  );
  const distractors = pickDistractors(target, sameKind, CHOICE_OPTIONS - 1, rng, mediaKeyOf);
  if (distractors.length < CHOICE_OPTIONS - 1) return null;
  return {
    ...base,
    variant: null,
    prompt: `Qual opção mostra ${titleOf(target)}?`,
    promptMedia: null,
    options: shuffleOptions(
      [target, ...distractors].map((entry) => ({
        id: entry.item.id,
        label: titleOf(entry),
        media: itemMedia(entry.item),
      })),
      rng,
    ),
    correctOptionId: target.item.id,
  };
}

const PAIR_TEXT: Record<
  CategoryContentKind,
  Record<"match" | "memory", { prompt: string; leftLabel: string; rightLabel: string }>
> = {
  "name-meaning": {
    match: { prompt: "Ligue cada nome ao significado", leftLabel: "Nome", rightLabel: "Significado" },
    memory: { prompt: "Encontre os pares: nome e significado", leftLabel: "Nome", rightLabel: "Significado" },
  },
  "question-answer": {
    match: { prompt: "Ligue cada pergunta à resposta", leftLabel: "Pergunta", rightLabel: "Resposta" },
    memory: { prompt: "Encontre os pares: pergunta e resposta", leftLabel: "Pergunta", rightLabel: "Resposta" },
  },
  "exercise-goal": {
    match: { prompt: "Ligue cada exercício à meta", leftLabel: "Exercício", rightLabel: "Meta" },
    memory: { prompt: "Encontre os pares: exercício e meta", leftLabel: "Exercício", rightLabel: "Meta" },
  },
};

export function buildPairExercise(
  format: "match" | "memory",
  pool: StudyPoolEntry[],
  categoryId: string,
  rng: Rng,
  preferItemIds: string[] = [],
): PairExercise | null {
  const { kind, entries } = categoryView(pool, categoryId);
  // Perguntas e respostas são textos longos demais para cartas viradas.
  if (kind === "question-answer" && format === "memory") return null;
  // Só entram itens com subtítulo; títulos e subtítulos repetidos são descartados.
  const usedTitles = new Set<string>();
  const usedSubtitles = new Set<string>();
  const candidates: StudyPoolEntry[] = [];
  for (const entry of shuffle(entries, rng)) {
    const title = normalizeLabel(titleOf(entry));
    const subtitle = normalizeLabel(subtitleOf(entry));
    if (subtitle === "" || usedTitles.has(title) || usedSubtitles.has(subtitle)) continue;
    usedTitles.add(title);
    usedSubtitles.add(subtitle);
    candidates.push(entry);
  }

  const wanted = format === "memory" ? 4 : candidates.length >= 4 ? 4 : 3;
  if (candidates.length < wanted) return null;

  const preferred = new Set(preferItemIds);
  const ordered = [
    ...candidates.filter((entry) => preferred.has(entry.item.id)),
    ...candidates.filter((entry) => !preferred.has(entry.item.id)),
  ];
  const chosen = ordered.slice(0, wanted);
  // Id pelos itens ordenados: o mesmo conjunto embaralhado gera o mesmo id.
  const itemIds = chosen.map((entry) => entry.item.id).sort();

  return {
    id: `${format}:${categoryId}:${itemIds.join(",")}`,
    format,
    categoryId,
    ...PAIR_TEXT[kind][format],
    pairs: chosen.map((entry) => ({
      itemId: entry.item.id,
      itemBeltSlug: entry.originBelt.slug,
      left: titleOf(entry),
      right: subtitleOf(entry),
    })),
    standardMs: STUDY_STANDARD_MS[format],
  };
}

function hasDistinctTitles(entries: StudyPoolEntry[]): boolean {
  return distinctTitleCount(entries) === entries.length;
}

export function buildOrderExercise(
  pool: StudyPoolEntry[],
  categoryId: string,
  rng: Rng,
): OrderExercise | null {
  const { kind, entries } = categoryView(pool, categoryId);
  if (kind === "question-answer") return buildListOrderExercise(entries, categoryId, rng);
  // Ordem só faz sentido em técnicas que se acumulam de faixa em faixa;
  // em exercícios físicos, perguntas ou categorias de uma faixa só, a lista não é uma sequência.
  if (kind !== "name-meaning" || entries.length === 0 || !entries[0].category.cumulative) return null;

  const byBelt = new Map<string, StudyPoolEntry[]>();
  for (const entry of entries) {
    const list = byBelt.get(entry.originBelt.slug) ?? [];
    list.push(entry);
    byBelt.set(entry.originBelt.slug, list);
  }

  // Janelas contínuas de 4 itens dentro de uma faixa, na ordem de execução.
  const windows: StudyPoolEntry[][] = [];
  for (const list of byBelt.values()) {
    const sorted = list.slice().sort((a, b) => a.item.order - b.item.order);
    for (let start = 0; start + ORDER_STEPS <= sorted.length; start += 1) {
      const window = sorted.slice(start, start + ORDER_STEPS);
      if (hasDistinctTitles(window)) windows.push(window);
    }
  }
  if (windows.length > 0) {
    const window = windows[Math.floor(rng() * windows.length)];
    const belt = window[0].originBelt;
    return {
      id: `order:${categoryId}:${window.map((entry) => entry.item.id).join(",")}`,
      format: "order",
      categoryId,
      prompt: `Monte a sequência da ${belt.name} na ordem de execução`,
      steps: window.map((entry) => ({
        itemId: entry.item.id,
        itemBeltSlug: entry.originBelt.slug,
        label: titleOf(entry),
      })),
      standardMs: STUDY_STANDARD_MS.order,
    };
  }

  // Sem faixa com 4 itens: um item por faixa, na ordem das faixas.
  const usedTitles = new Set<string>();
  const perBelt: StudyPoolEntry[] = [];
  for (const list of shuffle([...byBelt.values()], rng)) {
    const options = shuffle(list, rng).filter((entry) => !usedTitles.has(normalizeLabel(titleOf(entry))));
    if (options.length === 0) continue;
    usedTitles.add(normalizeLabel(titleOf(options[0])));
    perBelt.push(options[0]);
  }
  if (perBelt.length < 3) return null;
  const chosen = shuffle(perBelt, rng)
    .slice(0, ORDER_STEPS)
    .sort((a, b) => a.originBelt.order - b.originBelt.order);
  return {
    id: `order:${categoryId}:${chosen.map((entry) => entry.item.id).join(",")}`,
    format: "order",
    categoryId,
    prompt: "Coloque na ordem das faixas",
    steps: chosen.map((entry) => ({
      itemId: entry.item.id,
      itemBeltSlug: entry.originBelt.slug,
      label: titleOf(entry),
    })),
    standardMs: STUDY_STANDARD_MS.order,
  };
}

const MAX_LIST_STEPS = 6;
const LIST_WINDOW = 5;

/** Monta na ordem as partes de uma resposta de vários itens (ex.: o juramento). */
function buildListOrderExercise(entries: StudyPoolEntry[], categoryId: string, rng: Rng): OrderExercise | null {
  const lists = entries.filter(
    (entry) => !isUnorderedList(entry) && new Set(partsOf(entry).map(normalizeLabel)).size >= 3,
  );
  if (lists.length === 0) return null;
  const target = lists[Math.floor(rng() * lists.length)];
  const parts = partsOf(target);
  let start = 0;
  let steps = parts;
  if (parts.length > MAX_LIST_STEPS) {
    start = Math.floor(rng() * (parts.length - LIST_WINDOW + 1));
    steps = parts.slice(start, start + LIST_WINDOW);
  }
  if (new Set(steps.map(normalizeLabel)).size !== steps.length) return null;
  return {
    id: `order:${categoryId}:${target.item.id}:${start}`,
    format: "order",
    categoryId,
    prompt: `Coloque na ordem: ${titleOf(target)}`,
    steps: steps.map((label) => ({ itemId: target.item.id, itemBeltSlug: target.originBelt.slug, label })),
    standardMs: STUDY_STANDARD_MS.order,
  };
}

const FORMAT_ORDER: StudyFormat[] = ["choice", "media-to-name", "name-to-media", "match", "memory", "order"];

/** Formatos que a categoria consegue gerar, conforme a elegibilidade do spec. */
export function eligibleFormats(pool: StudyPoolEntry[], categoryId: string): StudyFormat[] {
  const { entries } = categoryView(pool, categoryId);
  if (entries.length === 0) return [];
  const rng = createRng(ELIGIBILITY_SEED);
  const result: StudyFormat[] = [];
  for (const format of FORMAT_ORDER) {
    let ok = false;
    if (format === "choice" || format === "media-to-name" || format === "name-to-media") {
      ok = entries.some((entry) => buildSingleAnswerExercise(format, entry, pool, rng) !== null);
    } else if (format === "match" || format === "memory") {
      ok = buildPairExercise(format, pool, categoryId, rng) !== null;
    } else {
      ok = buildOrderExercise(pool, categoryId, rng) !== null;
    }
    if (ok) result.push(format);
  }
  return result;
}
