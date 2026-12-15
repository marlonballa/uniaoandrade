import type { BeltColor } from "@/lib/blog";

export type BeltSlug = string;

export type GraduationBeltColor = BeltColor | "black";

export type GraduationBelt = {
  slug: BeltSlug;
  name: string;
  grade: string;
  beltColor: GraduationBeltColor;
  order: number;
  isCustomDan: boolean;
};

export type GraduationCategory = {
  id: string;
  slug: string;
  name: string;
  description: string;
  order: number;
  visible: boolean;
  cumulative: boolean;
};

export type GraduationItem = {
  id: string;
  categoryId: string;
  beltSlug: BeltSlug;
  title: string;
  subtitle: string;
  notes: string;
  videoId: string | null;
  videoTitle: string | null;
  /** Vídeos adicionais do item, além de `videoId` (o principal). */
  extraVideoIds?: string[];
  imageUrl: string | null;
  imageAlt: string | null;
  order: number;
  archivedAt: string | null;
  originalOrder: number | null;
};

export type GraduationCurriculum = {
  schemaVersion: 1;
  belts: GraduationBelt[];
  categories: GraduationCategory[];
  items: GraduationItem[];
};

export type CumulativeScope = "cumulative" | "new-only";

export type CumulativeItemView = {
  item: GraduationItem;
  originBelt: GraduationBelt;
  isNewInTargetBelt: boolean;
  sequenceNumber: number;
};

export type CumulativeCategoryGroup = {
  category: GraduationCategory;
  items: CumulativeItemView[];
  newCount: number;
  previousCount: number;
};

export type CumulativeExamSummary = {
  targetBelt: GraduationBelt;
  scope: CumulativeScope;
  totalCount: number;
  newCount: number;
  previousCount: number;
  groups: CumulativeCategoryGroup[];
  hiddenEmptyVisibleCategoriesCount: number;
};

export type CategoryBeltGroup = {
  belt: GraduationBelt;
  items: GraduationItem[];
};
