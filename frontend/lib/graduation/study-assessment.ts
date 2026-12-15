import { buildSingleAnswerExercise } from "@/lib/graduation/study-exercises";
import { buildStudyPool } from "@/lib/graduation/study-pool";
import { shuffle, type Rng } from "@/lib/graduation/study-random";
import {
  TEST_MIN_POOL,
  TEST_SIZE,
  type SingleAnswerExercise,
  type StudyAnswer,
} from "@/lib/graduation/study-types";
import type { GraduationCurriculum } from "@/lib/graduation/types";

export type KumonGroup = 1 | 2 | 3 | 4;

export const KUMON_GROUP_LABELS: Record<KumonGroup, string> = {
  1: "Pronto para o exame",
  2: "Quase lá",
  3: "Continue treinando",
  4: "Vale revisar",
};

/** Divisão proporcional (maior resto), mínimo 1 por categoria com size > 0. */
export function allocateQuestions(
  sizes: { categoryId: string; size: number }[],
  total: number,
): Record<string, number> {
  const active = sizes
    .filter((entry) => entry.size > 0)
    .map((entry, index) => ({ ...entry, index }))
    .sort((a, b) => b.size - a.size || a.index - b.index);
  const result: Record<string, number> = {};
  if (active.length === 0 || total <= 0) return result;

  if (active.length >= total) {
    for (const entry of active.slice(0, total)) result[entry.categoryId] = 1;
    return result;
  }

  const sum = active.reduce((acc, entry) => acc + entry.size, 0);
  const rows = active.map((entry) => {
    const exact = (entry.size * total) / sum;
    return { entry, exact, count: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  let left = total - rows.reduce((acc, row) => acc + row.count, 0);
  const byRemainder = [...rows].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; left > 0; i = (i + 1) % byRemainder.length, left -= 1) byRemainder[i].count += 1;

  // Mínimo 1: tira das maiores alocações (acima de 1) para quem ficou com 0.
  for (const row of rows.filter((r) => r.count === 0)) {
    const donor = [...rows].filter((r) => r.count > 1).sort((a, b) => b.count - a.count)[0];
    if (!donor) break;
    donor.count -= 1;
    row.count = 1;
  }

  for (const row of rows) result[row.entry.categoryId] = row.count;
  return result;
}

const SINGLE_FORMATS = ["choice", "media-to-name", "name-to-media"] as const;
const VARIANT_ATTEMPTS = 8;
/** Teste com 20 perguntas: no máximo 5 de item-to-belt. */
const MAX_ITEM_TO_BELT_DIVISOR = 4;

function questionKey(exercise: SingleAnswerExercise): string {
  return `${exercise.itemId}|${exercise.format}|${exercise.variant ?? ""}`;
}

export function buildAssessment(
  curriculum: GraduationCurriculum,
  beltSlug: string,
  rng: Rng,
): { exercises: SingleAnswerExercise[]; standardMs: number } | null {
  const pool = buildStudyPool(curriculum, beltSlug);
  if (pool.length < TEST_MIN_POOL) return null;
  const size = pool.length >= 10 ? TEST_SIZE : pool.length * 2;

  const categoryIds: string[] = [];
  const poolSizes = new Map<string, number>();
  for (const entry of pool) {
    if (!poolSizes.has(entry.category.id)) categoryIds.push(entry.category.id);
    poolSizes.set(entry.category.id, (poolSizes.get(entry.category.id) ?? 0) + 1);
  }

  // Candidatas por categoria: primeiro uma por item (rodada 1), depois as demais.
  const candidates = new Map<string, SingleAnswerExercise[]>();
  for (const categoryId of categoryIds) {
    const perItem: SingleAnswerExercise[][] = [];
    for (const target of shuffle(pool.filter((entry) => entry.category.id === categoryId), rng)) {
      const seen = new Map<string, SingleAnswerExercise>();
      for (const format of SINGLE_FORMATS) {
        for (let attempt = 0; attempt < VARIANT_ATTEMPTS; attempt += 1) {
          const exercise = buildSingleAnswerExercise(format, target, pool, rng);
          if (!exercise) break;
          const key = questionKey(exercise);
          if (!seen.has(key)) seen.set(key, exercise);
          if (format !== "choice") break;
        }
      }
      perItem.push(shuffle([...seen.values()], rng));
    }
    const ordered: SingleAnswerExercise[] = [];
    const rounds = Math.max(0, ...perItem.map((list) => list.length));
    for (let round = 0; round < rounds; round += 1) {
      for (const list of perItem) if (round < list.length) ordered.push(list[round]);
    }
    candidates.set(categoryId, ordered);
  }

  const quotas = allocateQuestions(
    categoryIds.map((categoryId) => ({ categoryId, size: poolSizes.get(categoryId) ?? 0 })),
    size,
  );
  // item-to-belt é limitado a 1/4 do teste e só completa o que as outras variantes não cobrem.
  const itemToBeltCap = Math.max(1, Math.floor(size / MAX_ITEM_TO_BELT_DIVISOR));
  let itemToBeltUsed = 0;
  const remaining = new Map(categoryIds.map((categoryId) => [categoryId, (candidates.get(categoryId) ?? []).slice()]));
  const picked = new Map<string, SingleAnswerExercise[]>(categoryIds.map((categoryId) => [categoryId, []]));
  let pickedTotal = 0;
  const takeOne = (categoryId: string, allowItemToBelt: boolean): boolean => {
    const list = remaining.get(categoryId) ?? [];
    const index = list.findIndex(
      (exercise) =>
        exercise.variant !== "item-to-belt" || (allowItemToBelt && itemToBeltUsed < itemToBeltCap),
    );
    if (index < 0) return false;
    const [exercise] = list.splice(index, 1);
    if (exercise.variant === "item-to-belt") itemToBeltUsed += 1;
    picked.get(categoryId)?.push(exercise);
    pickedTotal += 1;
    return true;
  };

  for (const allowItemToBelt of [false, true]) {
    for (const categoryId of categoryIds) {
      const want = quotas[categoryId] ?? 0;
      while ((picked.get(categoryId)?.length ?? 0) < want) {
        if (!takeOne(categoryId, allowItemToBelt)) break;
      }
    }
  }
  // Redistribui o que faltou para categorias que ainda têm perguntas.
  for (const allowItemToBelt of [false, true]) {
    let progressed = true;
    while (pickedTotal < size && progressed) {
      progressed = false;
      for (const categoryId of categoryIds) {
        if (pickedTotal >= size) break;
        if (takeOne(categoryId, allowItemToBelt)) progressed = true;
      }
    }
  }

  const chosen: SingleAnswerExercise[] = [];
  const usedIds = new Set<string>();
  for (const categoryId of categoryIds) {
    for (const exercise of picked.get(categoryId) ?? []) {
      // O id base não inclui a variante: desambigua quando o mesmo item/formato repete.
      let id = exercise.id;
      if (usedIds.has(id) && exercise.variant) id = `${exercise.id}#${exercise.variant}`;
      usedIds.add(id);
      chosen.push(id === exercise.id ? exercise : { ...exercise, id });
    }
  }
  if (chosen.length === 0) return null;

  const exercises = shuffle(chosen, rng);
  return { exercises, standardMs: exercises.reduce((sum, exercise) => sum + exercise.standardMs, 0) };
}

/**
 * Curvas que separam os grupos, como na ficha do Kumon: quanto mais tempo, mais acertos são
 * necessários para ficar no mesmo grupo. `timeRatio` = tempo gasto / tempo padrão do desafio.
 * Cada curva começa num patamar e sobe até 100% no seu tempo limite; depois dele, o grupo não é mais
 * alcançável. Abaixo da curva do Grupo 3 fica o Grupo 4.
 */
export const KUMON_CURVES: Record<1 | 2 | 3, { floor: number; limit: number }> = {
  1: { floor: 0.85, limit: 1 },
  2: { floor: 0.7, limit: 1.5 },
  3: { floor: 0.5, limit: 2 },
};
const CURVE_EXPONENT = 4;

/** Fração mínima de acertos para o grupo no tempo dado; Infinity depois do tempo limite da curva. */
export function kumonThreshold(group: 1 | 2 | 3, timeRatio: number): number {
  const { floor, limit } = KUMON_CURVES[group];
  const t = Math.max(0, timeRatio);
  if (t > limit) return Number.POSITIVE_INFINITY;
  return floor + (1 - floor) * (t / limit) ** CURVE_EXPONENT;
}

export function classifyKumonGroup(input: {
  correct: number;
  total: number;
  elapsedMs: number;
  standardMs: number;
}): KumonGroup {
  const { correct, total, elapsedMs, standardMs } = input;
  if (total <= 0) return 4;
  const ratio = correct / total;
  const timeRatio = standardMs > 0 ? elapsedMs / standardMs : Number.POSITIVE_INFINITY;
  // Pequena folga numérica: 18/20 exatamente em cima da curva conta como dentro.
  const EPS = 1e-9;
  for (const group of [1, 2, 3] as const) {
    if (ratio + EPS >= kumonThreshold(group, timeRatio)) return group;
  }
  return 4;
}

export function summarizeAssessment(
  exercises: SingleAnswerExercise[],
  answers: StudyAnswer[],
): {
  correct: number;
  total: number;
  byCategory: { categoryId: string; correct: number; total: number }[];
  missedItemIds: string[];
} {
  const answerById = new Map(answers.map((answer) => [answer.exerciseId, answer]));
  const byCategory: { categoryId: string; correct: number; total: number }[] = [];
  const missed: string[] = [];
  let correct = 0;
  for (const exercise of exercises) {
    let row = byCategory.find((entry) => entry.categoryId === exercise.categoryId);
    if (!row) {
      row = { categoryId: exercise.categoryId, correct: 0, total: 0 };
      byCategory.push(row);
    }
    row.total += 1;
    if (answerById.get(exercise.id)?.correct === true) {
      row.correct += 1;
      correct += 1;
    } else if (!missed.includes(exercise.itemId)) {
      missed.push(exercise.itemId);
    }
  }
  return { correct, total: exercises.length, byCategory, missedItemIds: missed };
}
