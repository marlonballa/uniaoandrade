import {
  buildOrderExercise,
  buildPairExercise,
  buildSingleAnswerExercise,
  eligibleFormats,
} from "@/lib/graduation/study-exercises";
import { buildStudyPool } from "@/lib/graduation/study-pool";
import { shuffle, type Rng } from "@/lib/graduation/study-random";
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

  const accept = (index: number, exercise: StudyExercise | null): boolean => {
    if (!exercise || usedExerciseIds.has(exercise.id)) return false;
    usedExerciseIds.add(exercise.id);
    slots[index] = exercise;
    return true;
  };

  const trySingle = (index: number, format: SingleFormat): boolean => {
    const category = slotCategory(index);
    if (!(formatsByCategory.get(category) ?? []).includes(format)) return false;
    let entries = pool.filter((e) => e.category.id === category);
    if (onlySet) entries = entries.filter((e) => onlySet.has(e.item.id));
    for (const target of orderedTargets(entries, usedItemIds, rng)) {
      const exercise = buildSingleAnswerExercise(format, target, pool, rng);
      if (exercise && accept(index, exercise)) {
        usedItemIds.add(target.item.id);
        return true;
      }
    }
    return false;
  };

  const tryOther = (index: number, format: StudyFormat): boolean => {
    const category = slotCategory(index);
    if (!(formatsByCategory.get(category) ?? []).includes(format)) return false;
    if (format === "match" || format === "memory") {
      const prefer = onlySet
        ? [...onlySet]
        : pool.filter((e) => e.category.id === category && e.isNew).map((e) => e.item.id);
      return accept(index, buildPairExercise(format, pool, category, rng, prefer));
    }
    if (format === "order") return accept(index, buildOrderExercise(pool, category, rng));
    return false;
  };

  const needsChoice: number[] = [];
  const passes: SingleFormat[] = ["name-to-media", "media-to-name"];
  // Formatos com mídia primeiro, para não disputar os alvos novos com o choice.
  for (const format of passes) {
    BLOCK_FORMAT_SEQUENCE.slice(0, size).forEach((slotFormat, index) => {
      if (slotFormat === format && !trySingle(index, format)) needsChoice.push(index);
    });
  }
  BLOCK_FORMAT_SEQUENCE.slice(0, size).forEach((slotFormat, index) => {
    if (isSingleFormat(slotFormat)) return;
    if (!tryOther(index, slotFormat)) needsChoice.push(index);
  });
  BLOCK_FORMAT_SEQUENCE.slice(0, size).forEach((slotFormat, index) => {
    if (slotFormat === "choice") needsChoice.push(index);
  });
  needsChoice.sort((a, b) => a - b);
  for (const index of needsChoice) trySingle(index, "choice");

  return slots.filter((slot): slot is StudyExercise => slot !== null);
}

export type BlockSession = {
  queue: StudyExercise[];
  position: number;
  answers: StudyAnswer[];
  requeueCount: Record<string, number>;
};

const REQUEUE_SUFFIX = /#r\d+$/;

function baseIdOf(id: string): string {
  return id.replace(REQUEUE_SUFFIX, "");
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
    queue.push({ ...current, id: `${baseId}#r${next}` });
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
    if (answer.correct) continue;
    for (const { itemId } of answer.items) {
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
