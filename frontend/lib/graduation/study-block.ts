import {
  buildOrderExercise,
  buildPairExercise,
  buildSingleAnswerExercise,
  eligibleFormats,
} from "@/lib/graduation/study-exercises";
import { buildStudyPool } from "@/lib/graduation/study-pool";
import { createRng, shuffle, type Rng } from "@/lib/graduation/study-random";
import {
  BLOCK_SIZE,
  type StudyAnswer,
  type StudyExercise,
  type StudyFormat,
  type StudyPoolEntry,
} from "@/lib/graduation/study-types";
import type { GraduationCurriculum } from "@/lib/graduation/types";

export const BLOCK_FORMAT_SEQUENCE: readonly StudyFormat[] = [
  "choice",
  "media-to-name",
  "choice",
  "match",
  "name-to-media",
  "choice",
  "memory",
  "media-to-name",
  "choice",
  "order",
];

const OTHER_ATTEMPTS = 8;
const MAX_ORDER_PER_BLOCK = 3;
export const MAX_ITEM_TO_BELT_PER_BLOCK = 2;

type SingleFormat = "choice" | "media-to-name" | "name-to-media";

function isSingleFormat(format: StudyFormat): format is SingleFormat {
  return format === "choice" || format === "media-to-name" || format === "name-to-media";
}

/** Alvos em ordem de prioridade: novos livres, demais livres, depois já usados. */
function orderedTargets(entries: StudyPoolEntry[], usedItemIds: Set<string>, rng: Rng): StudyPoolEntry[] {
  const freshNew = shuffle(entries.filter((e) => !usedItemIds.has(e.item.id) && e.isNew), rng);
  const freshOld = shuffle(entries.filter((e) => !usedItemIds.has(e.item.id) && !e.isNew), rng);
  const reused = shuffle(entries.filter((e) => usedItemIds.has(e.item.id)), rng);
  return [...freshNew, ...freshOld, ...reused];
}

export function buildStudyBlock(
  curriculum: GraduationCurriculum,
  beltSlug: string,
  options: { categoryId: string | null; rng: Rng; onlyItemIds?: string[] },
): StudyExercise[] {
  const { rng, categoryId, onlyItemIds } = options;
  const pool = buildStudyPool(curriculum, beltSlug, { categoryId });
  const onlySet = onlyItemIds ? new Set(onlyItemIds) : null;

  const formatsByCategory = new Map<string, StudyFormat[]>();
  const categoryOrder = new Map<string, number>();
  for (const entry of pool) {
    if (!categoryOrder.has(entry.category.id)) categoryOrder.set(entry.category.id, entry.category.order);
  }
  for (const id of categoryOrder.keys()) formatsByCategory.set(id, eligibleFormats(pool, id));

  const categories = [...categoryOrder.keys()]
    .filter((id) => (formatsByCategory.get(id) ?? []).length > 0)
    .sort((a, b) => (categoryOrder.get(a) ?? 0) - (categoryOrder.get(b) ?? 0));
  if (categories.length === 0) return [];

  const slotCategory = (index: number): string =>
    categoryId !== null && categories.includes(categoryId) ? categoryId : categories[index % categories.length];

  const size = Math.min(BLOCK_SIZE, BLOCK_FORMAT_SEQUENCE.length);
  const slots: (StudyExercise | null)[] = new Array(size).fill(null);
  const usedItemIds = new Set<string>();
  const usedExerciseIds = new Set<string>();
  let orderCount = 0;
  let itemToBeltCount = 0;

  const accept = (index: number, exercise: StudyExercise | null): boolean => {
    if (!exercise || usedExerciseIds.has(exercise.id)) return false;
    usedExerciseIds.add(exercise.id);
    if (exercise.format === "order") orderCount += 1;
    if ("variant" in exercise && exercise.variant === "item-to-belt") itemToBeltCount += 1;
    slots[index] = exercise;
    return true;
  };

  const trySingle = (index: number, format: SingleFormat, category: string, freshOnly: boolean): boolean => {
    if (!(formatsByCategory.get(category) ?? []).includes(format)) return false;
    let entries = pool.filter((e) => e.category.id === category);
    if (onlySet) entries = entries.filter((e) => onlySet.has(e.item.id));
    if (freshOnly) entries = entries.filter((e) => !usedItemIds.has(e.item.id));
    for (const target of orderedTargets(entries, usedItemIds, rng)) {
      const exercise = buildSingleAnswerExercise(format, target, pool, rng, {
        allowItemToBelt: itemToBeltCount < MAX_ITEM_TO_BELT_PER_BLOCK,
      });
      if (exercise && accept(index, exercise)) {
        usedItemIds.add(target.item.id);
        return true;
      }
    }
    return false;
  };

  const tryOther = (index: number, format: StudyFormat, category: string): boolean => {
    if (!(formatsByCategory.get(category) ?? []).includes(format)) return false;
    // Com itens específicos (revisão de fracos) só há formatos de resposta única.
    if (onlySet) return false;
    if (format === "order" && orderCount >= MAX_ORDER_PER_BLOCK) return false;
    const prefer =
      format === "match" || format === "memory"
        ? pool.filter((e) => e.category.id === category && e.isNew).map((e) => e.item.id)
        : [];
    // Os construtores sorteiam o conjunto de itens; algumas tentativas evitam ids repetidos.
    for (let attempt = 0; attempt < OTHER_ATTEMPTS; attempt += 1) {
      if (format === "match" || format === "memory") {
        if (accept(index, buildPairExercise(format, pool, category, rng, prefer))) return true;
      } else if (format === "order") {
        if (accept(index, buildOrderExercise(pool, category, rng))) return true;
      } else {
        return false;
      }
    }
    return false;
  };

  const sequence = BLOCK_FORMAT_SEQUENCE.slice(0, size);
  const passes: SingleFormat[] = ["name-to-media", "media-to-name"];
  // Formatos pedidos, com mídia primeiro, para não disputar os alvos novos com o choice.
  for (const format of passes) {
    sequence.forEach((slotFormat, index) => {
      if (slotFormat === format) trySingle(index, format, slotCategory(index), false);
    });
  }
  sequence.forEach((slotFormat, index) => {
    if (!isSingleFormat(slotFormat)) tryOther(index, slotFormat, slotCategory(index));
  });
  sequence.forEach((slotFormat, index) => {
    if (slotFormat === "choice") trySingle(index, "choice", slotCategory(index), false);
  });

  // Cadeia de fallback para os slots vazios: formatos de resposta única livres,
  // depois pares/ordem, e por fim a próxima categoria do rodízio (bloco misto).
  const fallbackSingles: SingleFormat[] = ["media-to-name", "name-to-media", "choice"];
  const fallbackOthers: StudyFormat[] = ["match", "memory", "order"];
  for (let index = 0; index < size; index += 1) {
    if (slots[index] !== null) continue;
    const first = categories.indexOf(slotCategory(index));
    const span = categoryId !== null && categories.includes(categoryId) ? 1 : categories.length;
    let filled = false;
    for (let offset = 0; offset < span && !filled; offset += 1) {
      const category = categories[(first + offset) % categories.length];
      filled =
        fallbackSingles.some((format) => trySingle(index, format, category, true)) ||
        fallbackOthers.some((format) => tryOther(index, format, category));
    }
  }

  return slots.filter((slot): slot is StudyExercise => slot !== null);
}

export type BlockSession = {
  queue: StudyExercise[];
  position: number;
  answers: StudyAnswer[];
  requeueCount: Record<string, number>;
};

export const REQUEUE_SUFFIX = /#r\d+$/;

/** Ids de cópias para refazer terminam em `#r<n>`. */
export function isRequeueId(id: string): boolean {
  return REQUEUE_SUFFIX.test(id);
}

export function baseIdOf(id: string): string {
  return id.replace(REQUEUE_SUFFIX, "");
}

function seedOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/** Cópia para refazer: nas perguntas de alternativas, a posição da resposta muda. */
function requeuedCopy(exercise: StudyExercise, id: string): StudyExercise {
  if (!("options" in exercise) || exercise.options.length < 2) return { ...exercise, id };
  const before = exercise.options.map((option) => option.id).join("|");
  let options = shuffle(exercise.options, createRng(seedOf(id)));
  if (options.map((option) => option.id).join("|") === before) options = [...options.slice(1), options[0]];
  return { ...exercise, id, options };
}

/** O item conta como errado quando a resposta marca o item (ou o exercício) como errado. */
export function itemWasWrong(answer: StudyAnswer, item: StudyAnswer["items"][number]): boolean {
  return (item.correct ?? answer.correct) === false;
}

export function createBlockSession(exercises: StudyExercise[]): BlockSession {
  return { queue: exercises.slice(), position: 0, answers: [], requeueCount: {} };
}

export function currentExercise(session: BlockSession): StudyExercise | null {
  return session.queue[session.position] ?? null;
}

export function answerBlockExercise(session: BlockSession, answer: StudyAnswer): BlockSession {
  const current = currentExercise(session);
  if (!current) return session;
  const queue = session.queue.slice();
  const requeueCount = { ...session.requeueCount };
  if (!answer.correct) {
    const baseId = baseIdOf(current.id);
    const next = (requeueCount[baseId] ?? 0) + 1;
    requeueCount[baseId] = next;
    queue.push(requeuedCopy(current, `${baseId}#r${next}`));
  }
  return {
    queue,
    position: session.position + 1,
    answers: [...session.answers, answer],
    requeueCount,
  };
}

export function getBlockSummary(session: BlockSession): {
  total: number;
  firstTryCorrect: number;
  redone: number;
  weakItemIds: string[];
  finished: boolean;
} {
  const total = session.queue.filter((exercise) => !REQUEUE_SUFFIX.test(exercise.id)).length;
  const firstTryCorrect = session.answers.filter(
    (answer) => answer.correct && !REQUEUE_SUFFIX.test(answer.exerciseId),
  ).length;
  const weak: string[] = [];
  const seen = new Set<string>();
  for (const answer of session.answers) {
    for (const item of answer.items) {
      if (!itemWasWrong(answer, item)) continue;
      const { itemId } = item;
      if (!seen.has(itemId)) {
        seen.add(itemId);
        weak.push(itemId);
      }
    }
  }
  return {
    total,
    firstTryCorrect,
    redone: Object.keys(session.requeueCount).length,
    weakItemIds: weak,
    finished: session.position >= session.queue.length,
  };
}
