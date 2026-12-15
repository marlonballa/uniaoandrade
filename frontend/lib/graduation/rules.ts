import { isCategoryAnswerStyle, isItemAnswerType } from "./answer-style";
import type {
  BeltSlug,
  CategoryAnswerStyle,
  CategoryBeltGroup,
  CumulativeCategoryGroup,
  CumulativeExamSummary,
  CumulativeItemView,
  CumulativeScope,
  GraduationBelt,
  GraduationCategory,
  GraduationCurriculum,
  GraduationItem,
  ItemAnswerType,
} from "./types";

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  "youtu.be",
  "www.youtu.be",
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

export class GraduationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GraduationValidationError";
  }
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function normalizeTitleKey(value: string): string {
  return value.trim().toLocaleLowerCase("pt-BR");
}

function createEntityId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function sortByOrder<T extends { order: number }>(entries: readonly T[]): T[] {
  return [...entries].sort((left, right) => left.order - right.order);
}

function reindexOrder<T extends { order: number }>(entries: readonly T[]): T[] {
  return entries.map((entry, index) => ({
    ...entry,
    order: index,
  }));
}

function moveArrayEntry<T>(entries: readonly T[], fromIndex: number, toIndex: number): T[] {
  const copy = [...entries];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

function clampTargetIndex(targetIndex: number, maxIndex: number): number {
  if (!Number.isFinite(targetIndex)) {
    throw new GraduationValidationError("Posição de ordenação inválida.");
  }
  return Math.max(0, Math.min(maxIndex, Math.trunc(targetIndex)));
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveVideoIdInput(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const extracted = extractYouTubeVideoId(trimmed);
  if (!extracted) {
    throw new GraduationValidationError(
      "Link ou identificador do YouTube inválido. Use um endereço válido do YouTube ou o código de 11 caracteres.",
    );
  }
  return extracted;
}

function assertCategoryExists(categories: readonly GraduationCategory[], categoryId: string): GraduationCategory {
  const category = categories.find((entry) => entry.id === categoryId);
  if (!category) {
    throw new GraduationValidationError("Categoria não encontrada.");
  }
  return category;
}

function assertBeltExists(belts: readonly GraduationBelt[], beltSlug: BeltSlug): GraduationBelt {
  const belt = belts.find((entry) => entry.slug === beltSlug);
  if (!belt) {
    throw new GraduationValidationError("Graduação não encontrada.");
  }
  return belt;
}

function assertUniqueBeltName(
  belts: readonly GraduationBelt[],
  name: string,
  excludeSlug?: BeltSlug,
): void {
  const normalizedName = normalizeTitleKey(name);
  const conflict = belts.find(
    (entry) => entry.slug !== excludeSlug && normalizeTitleKey(entry.name) === normalizedName,
  );
  if (conflict) {
    throw new GraduationValidationError("Já existe uma graduação cadastrada com esse nome.");
  }
}

function resolveUniqueBeltSlug(belts: readonly GraduationBelt[], baseSlug: string): string {
  const existingSlugs = new Set(belts.map((entry) => entry.slug));
  if (!existingSlugs.has(baseSlug)) {
    return baseSlug;
  }

  let suffix = 2;
  while (existingSlugs.has(`${baseSlug}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseSlug}-${suffix}`;
}

function assertUniqueCategory(
  categories: readonly GraduationCategory[],
  name: string,
  slug: string,
  excludeId?: string,
): void {
  const normalizedName = normalizeTitleKey(name);
  const conflict = categories.find(
    (entry) =>
      entry.id !== excludeId &&
      (normalizeTitleKey(entry.name) === normalizedName || entry.slug === slug),
  );
  if (conflict) {
    throw new GraduationValidationError("Já existe uma categoria cadastrada com esse nome.");
  }
}

function assertUniqueActiveItemTitle(
  items: readonly GraduationItem[],
  categoryId: string,
  beltSlug: BeltSlug,
  title: string,
  excludeItemId?: string,
): void {
  const normalizedTitle = normalizeTitleKey(title);
  const conflict = items.find(
    (entry) =>
      entry.id !== excludeItemId &&
      entry.archivedAt === null &&
      entry.categoryId === categoryId &&
      entry.beltSlug === beltSlug &&
      normalizeTitleKey(entry.title) === normalizedTitle,
  );
  if (conflict) {
    throw new GraduationValidationError(
      "Já existe um movimento ativo com esse título nesta categoria e faixa.",
    );
  }
}

function getSortedBucketActiveItems(
  items: readonly GraduationItem[],
  categoryId: string,
  beltSlug: BeltSlug,
): GraduationItem[] {
  return sortByOrder(
    items.filter(
      (entry) =>
        entry.archivedAt === null &&
        entry.categoryId === categoryId &&
        entry.beltSlug === beltSlug,
    ),
  );
}

function replaceBucketActiveItems(
  items: readonly GraduationItem[],
  categoryId: string,
  beltSlug: BeltSlug,
  nextBucket: readonly GraduationItem[],
): GraduationItem[] {
  const normalizedBucket = reindexOrder(nextBucket);
  const remaining = items.filter(
    (entry) =>
      !(
        entry.archivedAt === null &&
        entry.categoryId === categoryId &&
        entry.beltSlug === beltSlug
      ),
  );
  return [...remaining, ...normalizedBucket];
}

export function slugifyGraduationName(value: string): string {
  return normalizeSearchText(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const MAX_EXTRA_VIDEOS = 10;

/** Todos os vídeos do item, principal primeiro, sem repetição. */
export function getItemVideoIds(item: Pick<GraduationItem, "videoId" | "extraVideoIds">): string[] {
  const ids: string[] = [];
  for (const id of [item.videoId, ...(item.extraVideoIds ?? [])]) {
    if (id && !ids.includes(id)) {
      ids.push(id);
    }
  }
  return ids;
}

function resolveExtraVideoIds(input: readonly string[] | undefined): string[] {
  const ids: string[] = [];
  for (const raw of input ?? []) {
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (!trimmed) {
      continue;
    }
    const id = extractYouTubeVideoId(trimmed);
    if (!id) {
      throw new GraduationValidationError(
        "Link ou código do YouTube inválido em um dos vídeos extras.",
      );
    }
    if (!ids.includes(id)) {
      ids.push(id);
    }
  }
  if (ids.length > MAX_EXTRA_VIDEOS) {
    throw new GraduationValidationError(`Use no máximo ${MAX_EXTRA_VIDEOS} vídeos extras por item.`);
  }
  return ids;
}

/** Sem vídeo principal, o primeiro extra assume o lugar dele. */
function normalizeItemVideos(
  videoId: string | null,
  extraVideoIds: string[],
): { videoId: string | null; extraVideoIds: string[]; promoted: boolean } {
  if (videoId === null && extraVideoIds.length > 0) {
    const [first, ...rest] = extraVideoIds;
    return { videoId: first, extraVideoIds: rest, promoted: true };
  }
  return {
    videoId,
    extraVideoIds: extraVideoIds.filter((id) => id !== videoId),
    promoted: false,
  };
}

const MAX_ANSWER_ITEMS = 20;
const MAX_ANSWER_ITEM_LENGTH = 300;

/** Partes da resposta: sem espaços sobrando nem linhas vazias. */
export function normalizeItemAnswerType(value: unknown): ItemAnswerType {
  if (!isItemAnswerType(value)) {
    throw new GraduationValidationError("Tipo de resposta do item inválido.");
  }
  return value;
}

export function normalizeAnswerItems(input: string[] | undefined): string[] {
  const items = (input ?? []).map((entry) => entry.trim().replace(/\s+/g, " ")).filter((entry) => entry !== "");
  if (items.length > MAX_ANSWER_ITEMS) {
    throw new GraduationValidationError(`Use no máximo ${MAX_ANSWER_ITEMS} itens na resposta.`);
  }
  if (items.some((entry) => entry.length > MAX_ANSWER_ITEM_LENGTH)) {
    throw new GraduationValidationError(`Cada item da resposta pode ter até ${MAX_ANSWER_ITEM_LENGTH} caracteres.`);
  }
  return items;
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  if (YOUTUBE_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  const candidateUrl = /^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;

  let parsed: URL;
  try {
    parsed = new URL(candidateUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(hostname)) {
    return null;
  }

  const segments = parsed.pathname.split("/").filter(Boolean);

  if (hostname === "youtu.be" || hostname === "www.youtu.be") {
    const id = segments[0] ?? "";
    return YOUTUBE_ID_PATTERN.test(id) ? id : null;
  }

  if (parsed.pathname === "/watch" || parsed.pathname === "/watch/") {
    const id = parsed.searchParams.get("v") ?? "";
    return YOUTUBE_ID_PATTERN.test(id) ? id : null;
  }

  if (segments.length >= 2 && ["shorts", "embed", "live", "v"].includes(segments[0])) {
    const id = segments[1] ?? "";
    return YOUTUBE_ID_PATTERN.test(id) ? id : null;
  }

  return null;
}

const MAX_PERSISTED_IMAGE_URL_LENGTH = 2048;

export function validatePersistedImageUrl(input: string | null | undefined): string | null {
  if (input === null || input === undefined) {
    return null;
  }

  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.length > MAX_PERSISTED_IMAGE_URL_LENGTH) {
    throw new GraduationValidationError(
      "O endereço da imagem deve ter no máximo 2048 caracteres.",
    );
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("data:") || lower.startsWith("javascript:")) {
    throw new GraduationValidationError(
      "Endereço de imagem inválido. Envie uma imagem ou informe um link começando com https://, http:// ou /.",
    );
  }

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//")) {
      throw new GraduationValidationError(
        "Endereço de imagem inválido. Use um caminho relativo começando com / ou um link https://.",
      );
    }
    return trimmed;
  }

  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new GraduationValidationError(
        "Endereço de imagem inválido. Verifique o link informado.",
      );
    }

    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.hostname) {
      throw new GraduationValidationError(
        "Endereço de imagem inválido. Use um link começando com https://, http:// ou /.",
      );
    }
    return trimmed;
  }

  throw new GraduationValidationError(
    "Endereço de imagem inválido. Use um link começando com https://, http:// ou /.",
  );
}

export function getBeltIndex(belts: readonly GraduationBelt[], slug: BeltSlug): number {
  const sorted = sortByOrder(belts);
  return sorted.findIndex((belt) => belt.slug === slug);
}

export function buildCumulativeExamView(
  curriculum: GraduationCurriculum,
  targetBelt: BeltSlug,
  options?: { scope?: CumulativeScope; categoryId?: string | null; query?: string },
): CumulativeExamSummary {
  const sortedBelts = sortByOrder(curriculum.belts);
  const targetIndex = sortedBelts.findIndex((belt) => belt.slug === targetBelt);
  if (targetIndex === -1) {
    throw new GraduationValidationError("Graduação selecionada não foi encontrada.");
  }

  const targetBeltEntry = sortedBelts[targetIndex];
  const scope: CumulativeScope = options?.scope ?? "cumulative";
  const categoryFilter = options?.categoryId ? options.categoryId : null;
  const normalizedQuery = normalizeSearchText(options?.query ?? "");

  const beltBySlug = new Map<BeltSlug, GraduationBelt>();
  const beltIndexBySlug = new Map<BeltSlug, number>();
  sortedBelts.forEach((belt, index) => {
    beltBySlug.set(belt.slug, belt);
    beltIndexBySlug.set(belt.slug, index);
  });

  const activeItemsByCategory = new Map<string, GraduationItem[]>();
  for (const item of curriculum.items) {
    if (item.archivedAt !== null) {
      continue;
    }
    const beltIndex = beltIndexBySlug.get(item.beltSlug);
    if (beltIndex === undefined || beltIndex > targetIndex) {
      continue;
    }
    const existing = activeItemsByCategory.get(item.categoryId);
    if (existing) {
      existing.push(item);
    } else {
      activeItemsByCategory.set(item.categoryId, [item]);
    }
  }

  let hiddenEmptyVisibleCategoriesCount = 0;
  const groups: CumulativeCategoryGroup[] = [];
  let totalCount = 0;
  let newCount = 0;
  let previousCount = 0;

  for (const category of sortByOrder(curriculum.categories)) {
    if (!category.visible) {
      continue;
    }

    const rawCategoryItems = activeItemsByCategory.get(category.id) ?? [];
    const cumulativeItems =
      category.cumulative === false
        ? rawCategoryItems.filter((item) => beltIndexBySlug.get(item.beltSlug) === targetIndex)
        : rawCategoryItems;
    if (cumulativeItems.length === 0) {
      hiddenEmptyVisibleCategoriesCount += 1;
      continue;
    }

    if (categoryFilter !== null && category.id !== categoryFilter) {
      continue;
    }

    const orderedItems = [...cumulativeItems].sort((left, right) => {
      const leftBeltIndex = beltIndexBySlug.get(left.beltSlug) ?? 0;
      const rightBeltIndex = beltIndexBySlug.get(right.beltSlug) ?? 0;
      if (leftBeltIndex !== rightBeltIndex) {
        return leftBeltIndex - rightBeltIndex;
      }
      return left.order - right.order;
    });

    const filteredItems = orderedItems.filter((item) => {
      const originIndex = beltIndexBySlug.get(item.beltSlug) ?? 0;
      if (scope === "new-only" && originIndex !== targetIndex) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const haystack = [
          normalizeSearchText(item.title),
          normalizeSearchText(item.subtitle),
          normalizeSearchText(item.notes),
        ];
        if (!haystack.some((text) => text.includes(normalizedQuery))) {
          return false;
        }
      }
      return true;
    });

    if (filteredItems.length === 0) {
      continue;
    }

    let groupNewCount = 0;
    let groupPreviousCount = 0;
    const itemViews: CumulativeItemView[] = filteredItems.map((item, index) => {
      const originBelt = beltBySlug.get(item.beltSlug)!;
      const originIndex = beltIndexBySlug.get(item.beltSlug)!;
      const isNewInTargetBelt = originIndex === targetIndex;
      if (isNewInTargetBelt) {
        groupNewCount += 1;
      } else {
        groupPreviousCount += 1;
      }
      return {
        item,
        originBelt,
        isNewInTargetBelt,
        sequenceNumber: index + 1,
      };
    });

    groups.push({
      category,
      items: itemViews,
      newCount: groupNewCount,
      previousCount: groupPreviousCount,
    });

    totalCount += itemViews.length;
    newCount += groupNewCount;
    previousCount += groupPreviousCount;
  }

  return {
    targetBelt: targetBeltEntry,
    scope,
    totalCount,
    newCount,
    previousCount,
    groups,
    hiddenEmptyVisibleCategoriesCount,
  };
}

export function buildCategoryProgressionView(
  curriculum: GraduationCurriculum,
  categoryId: string,
): CategoryBeltGroup[] {
  const sortedBelts = sortByOrder(curriculum.belts);
  const groups: CategoryBeltGroup[] = [];

  for (const belt of sortedBelts) {
    const items = getSortedBucketActiveItems(curriculum.items, categoryId, belt.slug);
    if (items.length > 0) {
      groups.push({ belt, items });
    }
  }

  return groups;
}

export function createDanBelt(
  curriculum: GraduationCurriculum,
  input: { name: string; grade: string },
): { curriculum: GraduationCurriculum; belt: GraduationBelt } {
  const name = input.name.trim();
  const grade = input.grade.trim();
  if (!name) {
    throw new GraduationValidationError("Informe o nome do Dan.");
  }
  if (!grade) {
    throw new GraduationValidationError("Informe o grau do Dan.");
  }

  const baseSlug = slugifyGraduationName(name);
  if (!baseSlug) {
    throw new GraduationValidationError("Informe um nome válido para o Dan.");
  }

  assertUniqueBeltName(curriculum.belts, name);
  const slug = resolveUniqueBeltSlug(curriculum.belts, baseSlug);

  const normalizedBelts = reindexOrder(sortByOrder(curriculum.belts));
  const belt: GraduationBelt = {
    slug,
    name,
    grade,
    beltColor: "black",
    order: normalizedBelts.length,
    isCustomDan: true,
  };

  return {
    curriculum: {
      ...curriculum,
      belts: [...normalizedBelts, belt],
    },
    belt,
  };
}

export function updateDanBelt(
  curriculum: GraduationCurriculum,
  beltSlug: BeltSlug,
  patch: { name?: string; grade?: string },
): GraduationCurriculum {
  const existing = assertBeltExists(curriculum.belts, beltSlug);
  if (!existing.isCustomDan) {
    throw new GraduationValidationError("As faixas coloridas iniciais não podem ser alteradas.");
  }

  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
  const nextGrade = patch.grade !== undefined ? patch.grade.trim() : existing.grade;
  if (!nextName) {
    throw new GraduationValidationError("Informe o nome do Dan.");
  }
  if (!nextGrade) {
    throw new GraduationValidationError("Informe o grau do Dan.");
  }

  const nextSlugCandidate = slugifyGraduationName(nextName);
  if (!nextSlugCandidate) {
    throw new GraduationValidationError("Informe um nome válido para o Dan.");
  }

  assertUniqueBeltName(curriculum.belts, nextName, beltSlug);

  return {
    ...curriculum,
    belts: curriculum.belts.map((belt) =>
      belt.slug === beltSlug
        ? {
            ...belt,
            name: nextName,
            grade: nextGrade,
          }
        : belt,
    ),
  };
}

export function deleteDanBelt(
  curriculum: GraduationCurriculum,
  beltSlug: BeltSlug,
): GraduationCurriculum {
  const existing = assertBeltExists(curriculum.belts, beltSlug);
  if (!existing.isCustomDan) {
    throw new GraduationValidationError("As faixas coloridas iniciais não podem ser excluídas.");
  }

  const hasActiveItems = curriculum.items.some(
    (item) => item.beltSlug === beltSlug && item.archivedAt === null,
  );
  if (hasActiveItems) {
    throw new GraduationValidationError(
      "Não é possível excluir um Dan que possui movimentos ativos. Arquive ou mova os itens antes.",
    );
  }

  const remainingBelts = reindexOrder(
    sortByOrder(curriculum.belts.filter((belt) => belt.slug !== beltSlug)),
  );
  const remainingItems = curriculum.items.filter((item) => item.beltSlug !== beltSlug);

  return {
    ...curriculum,
    belts: remainingBelts,
    items: remainingItems,
  };
}

export function createCategory(
  curriculum: GraduationCurriculum,
  input: {
    name: string;
    description?: string;
    visible?: boolean;
    cumulative?: boolean;
    answerStyle?: CategoryAnswerStyle;
  },
): { curriculum: GraduationCurriculum; category: GraduationCategory } {
  const name = input.name.trim();
  if (!name) {
    throw new GraduationValidationError("Informe o nome da categoria.");
  }

  const slug = slugifyGraduationName(name);
  if (!slug) {
    throw new GraduationValidationError("Informe um nome válido para a categoria.");
  }

  assertUniqueCategory(curriculum.categories, name, slug);
  if (input.answerStyle !== undefined && !isCategoryAnswerStyle(input.answerStyle)) {
    throw new GraduationValidationError("Estilo de resposta da categoria inválido.");
  }

  const normalizedCategories = reindexOrder(sortByOrder(curriculum.categories));
  const category: GraduationCategory = {
    id: createEntityId("cat"),
    slug,
    name,
    description: (input.description ?? "").trim(),
    order: normalizedCategories.length,
    visible: input.visible ?? true,
    cumulative: input.cumulative ?? true,
    answerStyle: input.answerStyle ?? "auto",
  };

  return {
    curriculum: {
      ...curriculum,
      categories: [...normalizedCategories, category],
    },
    category,
  };
}

export function updateCategory(
  curriculum: GraduationCurriculum,
  categoryId: string,
  patch: { name?: string; description?: string; visible?: boolean; cumulative?: boolean; answerStyle?: CategoryAnswerStyle },
): GraduationCurriculum {
  const existing = assertCategoryExists(curriculum.categories, categoryId);

  let nextName = existing.name;
  let nextSlug = existing.slug;
  if (patch.name !== undefined) {
    nextName = patch.name.trim();
    if (!nextName) {
      throw new GraduationValidationError("Informe o nome da categoria.");
    }
    nextSlug = slugifyGraduationName(nextName);
    if (!nextSlug) {
      throw new GraduationValidationError("Informe um nome válido para a categoria.");
    }
    assertUniqueCategory(curriculum.categories, nextName, nextSlug, categoryId);
  }

  const nextDescription =
    patch.description !== undefined ? patch.description.trim() : existing.description;
  const nextVisible = patch.visible !== undefined ? patch.visible : existing.visible;
  const nextCumulative = patch.cumulative !== undefined ? patch.cumulative : existing.cumulative;
  if (patch.answerStyle !== undefined && !isCategoryAnswerStyle(patch.answerStyle)) {
    throw new GraduationValidationError("Estilo de resposta da categoria inválido.");
  }
  const nextAnswerStyle =
    patch.answerStyle !== undefined ? patch.answerStyle : existing.answerStyle ?? "auto";

  return {
    ...curriculum,
    categories: curriculum.categories.map((category) =>
      category.id === categoryId
        ? {
            ...category,
            name: nextName,
            slug: nextSlug,
            description: nextDescription,
            visible: nextVisible,
            cumulative: nextCumulative,
            answerStyle: nextAnswerStyle,
          }
        : category,
    ),
  };
}

export function moveCategoryToIndex(
  curriculum: GraduationCurriculum,
  categoryId: string,
  targetIndex: number,
): GraduationCurriculum {
  const sorted = sortByOrder(curriculum.categories);
  const currentIndex = sorted.findIndex((category) => category.id === categoryId);
  if (currentIndex === -1) {
    throw new GraduationValidationError("Categoria não encontrada.");
  }

  const clampedIndex = clampTargetIndex(targetIndex, sorted.length - 1);
  if (clampedIndex === currentIndex) {
    return {
      ...curriculum,
      categories: reindexOrder(sorted),
    };
  }

  const reordered = reindexOrder(moveArrayEntry(sorted, currentIndex, clampedIndex));
  return {
    ...curriculum,
    categories: reordered,
  };
}

export function reorderCategory(
  curriculum: GraduationCurriculum,
  categoryId: string,
  direction: -1 | 1,
): GraduationCurriculum {
  const sorted = sortByOrder(curriculum.categories);
  const currentIndex = sorted.findIndex((category) => category.id === categoryId);
  if (currentIndex === -1) {
    throw new GraduationValidationError("Categoria não encontrada.");
  }

  const targetIndex = currentIndex + direction;
  if (targetIndex < 0 || targetIndex >= sorted.length) {
    return curriculum;
  }

  return moveCategoryToIndex(curriculum, categoryId, targetIndex);
}

export function deleteCategory(
  curriculum: GraduationCurriculum,
  categoryId: string,
): GraduationCurriculum {
  assertCategoryExists(curriculum.categories, categoryId);

  const hasActiveItems = curriculum.items.some(
    (item) => item.categoryId === categoryId && item.archivedAt === null,
  );
  if (hasActiveItems) {
    throw new GraduationValidationError(
      "Não é possível excluir uma categoria com movimentos ativos. Oculte a categoria ou mova e arquive os itens antes.",
    );
  }

  const remainingCategories = reindexOrder(
    sortByOrder(curriculum.categories.filter((category) => category.id !== categoryId)),
  );
  const remainingItems = curriculum.items.filter((item) => item.categoryId !== categoryId);

  return {
    ...curriculum,
    categories: remainingCategories,
    items: remainingItems,
  };
}

export function createItem(
  curriculum: GraduationCurriculum,
  input: {
    categoryId: string;
    beltSlug: BeltSlug;
    title: string;
    subtitle?: string;
    notes?: string;
    videoId?: string | null;
    videoTitle?: string | null;
    extraVideoIds?: string[];
    answerItems?: string[];
    answerType?: ItemAnswerType;
    imageUrl?: string | null;
    imageAlt?: string | null;
  },
): { curriculum: GraduationCurriculum; item: GraduationItem } {
  assertCategoryExists(curriculum.categories, input.categoryId);
  assertBeltExists(curriculum.belts, input.beltSlug);

  const title = input.title.trim();
  if (!title) {
    throw new GraduationValidationError("Informe o título do movimento ou tópico.");
  }

  assertUniqueActiveItemTitle(curriculum.items, input.categoryId, input.beltSlug, title);

  const videos = normalizeItemVideos(
    resolveVideoIdInput(input.videoId),
    resolveExtraVideoIds(input.extraVideoIds),
  );
  const videoId = videos.videoId;
  const imageUrl = normalizeOptionalText(input.imageUrl);
  const bucket = getSortedBucketActiveItems(curriculum.items, input.categoryId, input.beltSlug);

  const item: GraduationItem = {
    id: createEntityId("item"),
    categoryId: input.categoryId,
    beltSlug: input.beltSlug,
    title,
    subtitle: (input.subtitle ?? "").trim(),
    notes: (input.notes ?? "").trim(),
    videoId,
    videoTitle:
      videoId === null || videos.promoted ? null : normalizeOptionalText(input.videoTitle),
    extraVideoIds: videos.extraVideoIds,
    answerItems: normalizeAnswerItems(input.answerItems),
    ...(input.answerType ? { answerType: normalizeItemAnswerType(input.answerType) } : {}),
    imageUrl,
    imageAlt: imageUrl === null ? null : normalizeOptionalText(input.imageAlt),
    order: bucket.length,
    archivedAt: null,
    originalOrder: null,
  };

  return {
    curriculum: {
      ...curriculum,
      items: replaceBucketActiveItems(curriculum.items, input.categoryId, input.beltSlug, [
        ...bucket,
        item,
      ]),
    },
    item,
  };
}

export function updateItem(
  curriculum: GraduationCurriculum,
  itemId: string,
  patch: {
    beltSlug?: BeltSlug;
    title?: string;
    subtitle?: string;
    notes?: string;
    videoId?: string | null;
    videoTitle?: string | null;
    extraVideoIds?: string[];
    answerItems?: string[];
    answerType?: ItemAnswerType;
    imageUrl?: string | null;
    imageAlt?: string | null;
  },
): GraduationCurriculum {
  const existing = curriculum.items.find((entry) => entry.id === itemId);
  if (!existing) {
    throw new GraduationValidationError("Movimento não encontrado.");
  }
  if (existing.archivedAt !== null) {
    throw new GraduationValidationError("Restaure o item antes de editar.");
  }

  const nextBeltSlug = patch.beltSlug ?? existing.beltSlug;
  assertBeltExists(curriculum.belts, nextBeltSlug);

  const nextTitle = patch.title !== undefined ? patch.title.trim() : existing.title;
  if (!nextTitle) {
    throw new GraduationValidationError("Informe o título do movimento ou tópico.");
  }

  assertUniqueActiveItemTitle(
    curriculum.items,
    existing.categoryId,
    nextBeltSlug,
    nextTitle,
    itemId,
  );

  const nextVideos = normalizeItemVideos(
    patch.videoId !== undefined ? resolveVideoIdInput(patch.videoId) : existing.videoId,
    patch.extraVideoIds !== undefined
      ? resolveExtraVideoIds(patch.extraVideoIds)
      : [...(existing.extraVideoIds ?? [])],
  );
  const nextVideoId = nextVideos.videoId;
  const rawNextVideoTitle =
    patch.videoTitle !== undefined ? normalizeOptionalText(patch.videoTitle) : existing.videoTitle;
  const nextVideoTitle = nextVideoId === null || nextVideos.promoted ? null : rawNextVideoTitle;

  const nextImageUrl =
    patch.imageUrl !== undefined ? normalizeOptionalText(patch.imageUrl) : existing.imageUrl;
  const rawNextImageAlt =
    patch.imageAlt !== undefined ? normalizeOptionalText(patch.imageAlt) : existing.imageAlt;
  const nextImageAlt = nextImageUrl === null ? null : rawNextImageAlt;

  const updatedItem: GraduationItem = {
    ...existing,
    beltSlug: nextBeltSlug,
    title: nextTitle,
    subtitle: patch.subtitle !== undefined ? patch.subtitle.trim() : existing.subtitle,
    notes: patch.notes !== undefined ? patch.notes.trim() : existing.notes,
    videoId: nextVideoId,
    videoTitle: nextVideoTitle,
    extraVideoIds: nextVideos.extraVideoIds,
    answerItems:
      patch.answerItems !== undefined
        ? normalizeAnswerItems(patch.answerItems)
        : [...(existing.answerItems ?? [])],
    ...(patch.answerType !== undefined
      ? { answerType: normalizeItemAnswerType(patch.answerType) }
      : existing.answerType
        ? { answerType: existing.answerType }
        : {}),
    imageUrl: nextImageUrl,
    imageAlt: nextImageAlt,
  };

  if (nextBeltSlug === existing.beltSlug) {
    return {
      ...curriculum,
      items: curriculum.items.map((item) => (item.id === itemId ? updatedItem : item)),
    };
  }

  const oldBucket = getSortedBucketActiveItems(
    curriculum.items,
    existing.categoryId,
    existing.beltSlug,
  ).filter((item) => item.id !== itemId);
  const newBucket = getSortedBucketActiveItems(
    curriculum.items,
    existing.categoryId,
    nextBeltSlug,
  );

  let nextItems = replaceBucketActiveItems(
    curriculum.items,
    existing.categoryId,
    existing.beltSlug,
    oldBucket,
  );
  nextItems = replaceBucketActiveItems(nextItems, existing.categoryId, nextBeltSlug, [
    ...newBucket,
    updatedItem,
  ]);

  return {
    ...curriculum,
    items: nextItems,
  };
}

export function moveItemToIndex(
  curriculum: GraduationCurriculum,
  itemId: string,
  targetIndex: number,
): GraduationCurriculum {
  const existing = curriculum.items.find((entry) => entry.id === itemId);
  if (!existing || existing.archivedAt !== null) {
    throw new GraduationValidationError("Movimento ativo não encontrado.");
  }

  const bucket = getSortedBucketActiveItems(
    curriculum.items,
    existing.categoryId,
    existing.beltSlug,
  );
  const currentIndex = bucket.findIndex((item) => item.id === itemId);
  const clampedIndex = clampTargetIndex(targetIndex, bucket.length - 1);

  const nextBucket =
    clampedIndex === currentIndex
      ? bucket
      : moveArrayEntry(bucket, currentIndex, clampedIndex);

  return {
    ...curriculum,
    items: replaceBucketActiveItems(
      curriculum.items,
      existing.categoryId,
      existing.beltSlug,
      nextBucket,
    ),
  };
}

export function reorderItem(
  curriculum: GraduationCurriculum,
  itemId: string,
  direction: -1 | 1,
): GraduationCurriculum {
  const existing = curriculum.items.find((entry) => entry.id === itemId);
  if (!existing || existing.archivedAt !== null) {
    throw new GraduationValidationError("Movimento ativo não encontrado.");
  }

  const bucket = getSortedBucketActiveItems(
    curriculum.items,
    existing.categoryId,
    existing.beltSlug,
  );
  const currentIndex = bucket.findIndex((item) => item.id === itemId);
  const targetIndex = currentIndex + direction;

  if (targetIndex < 0 || targetIndex >= bucket.length) {
    return curriculum;
  }

  return moveItemToIndex(curriculum, itemId, targetIndex);
}

export function archiveItem(
  curriculum: GraduationCurriculum,
  itemId: string,
  archivedAt?: string,
): GraduationCurriculum {
  const existing = curriculum.items.find((entry) => entry.id === itemId);
  if (!existing) {
    throw new GraduationValidationError("Movimento não encontrado.");
  }
  if (existing.archivedAt !== null) {
    throw new GraduationValidationError("Este movimento já está no arquivo.");
  }

  const bucket = getSortedBucketActiveItems(
    curriculum.items,
    existing.categoryId,
    existing.beltSlug,
  );
  const currentIndex = bucket.findIndex((item) => item.id === itemId);
  const remainingBucket = bucket.filter((item) => item.id !== itemId);

  const archivedEntry: GraduationItem = {
    ...existing,
    archivedAt: archivedAt ?? new Date().toISOString(),
    originalOrder: currentIndex,
  };

  const itemsWithArchived = curriculum.items.map((item) =>
    item.id === itemId ? archivedEntry : item,
  );

  return {
    ...curriculum,
    items: replaceBucketActiveItems(
      itemsWithArchived,
      existing.categoryId,
      existing.beltSlug,
      remainingBucket,
    ),
  };
}

export function restoreItem(
  curriculum: GraduationCurriculum,
  itemId: string,
): GraduationCurriculum {
  const existing = curriculum.items.find((entry) => entry.id === itemId);
  if (!existing) {
    throw new GraduationValidationError("Movimento não encontrado.");
  }
  if (existing.archivedAt === null) {
    throw new GraduationValidationError("Este movimento já está ativo.");
  }

  assertCategoryExists(curriculum.categories, existing.categoryId);
  assertBeltExists(curriculum.belts, existing.beltSlug);
  assertUniqueActiveItemTitle(
    curriculum.items,
    existing.categoryId,
    existing.beltSlug,
    existing.title,
    itemId,
  );

  const bucket = getSortedBucketActiveItems(
    curriculum.items,
    existing.categoryId,
    existing.beltSlug,
  );
  const targetIndex =
    existing.originalOrder !== null
      ? clampTargetIndex(existing.originalOrder, bucket.length)
      : bucket.length;

  const restoredEntry: GraduationItem = {
    ...existing,
    archivedAt: null,
    originalOrder: null,
  };

  const nextBucket = [...bucket];
  nextBucket.splice(targetIndex, 0, restoredEntry);

  const itemsWithoutRestored = curriculum.items.filter((item) => item.id !== itemId);

  return {
    ...curriculum,
    items: replaceBucketActiveItems(
      itemsWithoutRestored,
      existing.categoryId,
      existing.beltSlug,
      nextBucket,
    ),
  };
}

export function permanentlyDeleteItem(
  curriculum: GraduationCurriculum,
  itemId: string,
): GraduationCurriculum {
  const existing = curriculum.items.find((entry) => entry.id === itemId);
  if (!existing) {
    throw new GraduationValidationError("Movimento não encontrado.");
  }

  const remaining = curriculum.items.filter((item) => item.id !== itemId);
  if (existing.archivedAt !== null) {
    return {
      ...curriculum,
      items: remaining,
    };
  }

  const bucket = getSortedBucketActiveItems(remaining, existing.categoryId, existing.beltSlug);
  return {
    ...curriculum,
    items: replaceBucketActiveItems(remaining, existing.categoryId, existing.beltSlug, bucket),
  };
}
