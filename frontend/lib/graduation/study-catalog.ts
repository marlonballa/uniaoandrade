import { eligibleFormats } from "@/lib/graduation/study-exercises";
import { buildStudyPool } from "@/lib/graduation/study-pool";
import { TEST_MIN_POOL, type StudyFormat } from "@/lib/graduation/study-types";
import type { GraduationBelt, GraduationCurriculum } from "@/lib/graduation/types";

export type StudyBlockSummary = {
  categoryId: string | null;
  title: string;
  newCount: number;
  totalCount: number;
  formats: StudyFormat[];
};

function sortedBelts(curriculum: GraduationCurriculum): GraduationBelt[] {
  return [...curriculum.belts].sort((a, b) => a.order - b.order);
}

/** Faixa pelo slug; slug inválido ou ausente cai na primeira faixa por ordem. */
export function resolveStudyBelt(
  curriculum: GraduationCurriculum,
  slug: string | undefined,
): GraduationBelt {
  const belts = sortedBelts(curriculum);
  return belts.find((belt) => belt.slug === slug) ?? belts[0];
}

/** "Misturado" primeiro, depois as categorias com ao menos um formato elegível. */
export function listStudyBlocks(
  curriculum: GraduationCurriculum,
  beltSlug: string,
): StudyBlockSummary[] {
  const pool = buildStudyPool(curriculum, beltSlug);
  if (pool.length === 0) return [];

  const blocks: StudyBlockSummary[] = [];
  const seen = new Set<string>();
  for (const entry of pool) {
    if (seen.has(entry.category.id)) continue;
    seen.add(entry.category.id);
    const formats = eligibleFormats(pool, entry.category.id);
    if (formats.length === 0) continue;
    const inCategory = pool.filter((e) => e.category.id === entry.category.id);
    blocks.push({
      categoryId: entry.category.id,
      title: entry.category.name,
      newCount: inCategory.filter((e) => e.isNew).length,
      totalCount: inCategory.length,
      formats,
    });
  }
  if (blocks.length === 0) return [];

  const mixedFormats = [...new Set(blocks.flatMap((b) => b.formats))];
  const order: StudyFormat[] = ["choice", "media-to-name", "name-to-media", "match", "memory", "order"];
  mixedFormats.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return [
    {
      categoryId: null,
      title: "Misturado",
      newCount: pool.filter((e) => e.isNew).length,
      totalCount: pool.length,
      formats: mixedFormats,
    },
    ...blocks,
  ];
}

export function isAssessmentAvailable(
  curriculum: GraduationCurriculum,
  beltSlug: string,
): boolean {
  return buildStudyPool(curriculum, beltSlug).length >= TEST_MIN_POOL;
}
