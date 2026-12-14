import type { StudyFormat } from "./study-types";
import type { GraduationCurriculum } from "./types";

export const LEARNING_MIN_ANSWERS = 10;
const LEARNING_MAX_ITEMS = 20;
const REMOVED_ITEM_TITLE = "Item removido";

export type LearningItemRow = {
  itemId: string;
  title: string;
  categoryName: string;
  beltName: string;
  answers: number;
  errorRate: number;
  hardestFormat: StudyFormat | null;
  lowSample: boolean;
};

export type LearningSummary = {
  blocksCompleted: number;
  testsTaken: number;
  answersRecorded: number;
  averageAccuracy: number | null;
  groups: { group: 1 | 2 | 3 | 4; count: number }[];
  items: LearningItemRow[];
};

export type LearningRawData = {
  sessions: { mode: string; total: number; correct: number; resultGroup: number | null }[];
  itemStats: {
    itemId: string;
    itemBeltSlug: string;
    format: string;
    answers: number;
    errors: number;
  }[];
};

const STUDY_FORMATS: readonly string[] = [
  "choice",
  "media-to-name",
  "name-to-media",
  "match",
  "memory",
  "order",
];

export function buildLearningSummary(
  raw: LearningRawData,
  curriculum: GraduationCurriculum,
): LearningSummary {
  let blocksCompleted = 0;
  let testsTaken = 0;
  const groupCounts = new Map<number, number>();
  for (const session of raw.sessions) {
    if (session.mode === "block") {
      blocksCompleted += 1;
    } else if (session.mode === "test") {
      testsTaken += 1;
      if (session.resultGroup !== null) {
        groupCounts.set(session.resultGroup, (groupCounts.get(session.resultGroup) ?? 0) + 1);
      }
    }
  }

  let answersRecorded = 0;
  let errorsRecorded = 0;
  const byItem = new Map<
    string,
    { answers: number; errors: number; formats: Map<string, { answers: number; errors: number }> }
  >();
  for (const stat of raw.itemStats) {
    answersRecorded += stat.answers;
    errorsRecorded += stat.errors;
    let entry = byItem.get(stat.itemId);
    if (!entry) {
      entry = { answers: 0, errors: 0, formats: new Map() };
      byItem.set(stat.itemId, entry);
    }
    entry.answers += stat.answers;
    entry.errors += stat.errors;
    const format = entry.formats.get(stat.format) ?? { answers: 0, errors: 0 };
    format.answers += stat.answers;
    format.errors += stat.errors;
    entry.formats.set(stat.format, format);
  }

  const itemById = new Map(curriculum.items.map((item) => [item.id, item]));
  const categoryById = new Map(curriculum.categories.map((category) => [category.id, category]));
  const beltBySlug = new Map(curriculum.belts.map((belt) => [belt.slug, belt]));

  const rows: LearningItemRow[] = [];
  for (const [itemId, entry] of byItem) {
    if (entry.answers <= 0) {
      continue;
    }
    const item = itemById.get(itemId);
    let hardestFormat: StudyFormat | null = null;
    let hardestRate = -1;
    for (const [format, stat] of entry.formats) {
      if (stat.answers <= 0 || !STUDY_FORMATS.includes(format)) {
        continue;
      }
      const rate = stat.errors / stat.answers;
      if (rate > hardestRate) {
        hardestRate = rate;
        hardestFormat = format as StudyFormat;
      }
    }
    rows.push({
      itemId,
      title: item ? item.title : REMOVED_ITEM_TITLE,
      categoryName: (item && categoryById.get(item.categoryId)?.name) || "-",
      beltName: (item && beltBySlug.get(item.beltSlug)?.name) || "-",
      answers: entry.answers,
      errorRate: entry.errors / entry.answers,
      hardestFormat,
      lowSample: entry.answers < LEARNING_MIN_ANSWERS,
    });
  }

  rows.sort((left, right) => {
    if (left.lowSample !== right.lowSample) {
      return left.lowSample ? 1 : -1;
    }
    return right.errorRate - left.errorRate;
  });

  return {
    blocksCompleted,
    testsTaken,
    answersRecorded,
    averageAccuracy: answersRecorded > 0 ? (answersRecorded - errorsRecorded) / answersRecorded : null,
    groups: ([1, 2, 3, 4] as const).map((group) => ({ group, count: groupCounts.get(group) ?? 0 })),
    items: rows.slice(0, LEARNING_MAX_ITEMS),
  };
}
