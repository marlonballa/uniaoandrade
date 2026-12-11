import { getPostBySlug, type BeltLevel } from "@/lib/blog";
import { DEFAULT_GRADUATION_BELTS, INITIAL_CATEGORY_NAMES } from "./constants";
import { slugifyGraduationName } from "./rules";
import type {
  BeltSlug,
  GraduationCategory,
  GraduationCurriculum,
  GraduationItem,
} from "./types";

export type DonjakArchivedOverride = {
  id: string;
  levelSlug: string;
  originalIndex: number;
  name: string;
  videos?: Array<{ title: string; videoId: string }>;
  archivedAt: string;
};

export type DonjakSeedOverride = {
  levels: BeltLevel[];
  archive?: DonjakArchivedOverride[];
};

function createSeededItem(params: {
  categoryId: string;
  categorySlug: string;
  beltSlug: BeltSlug;
  title: string;
  subtitle?: string;
  order: number;
}): GraduationItem {
  return {
    id: `item-${params.categorySlug}-${params.beltSlug}-${params.order}`,
    categoryId: params.categoryId,
    beltSlug: params.beltSlug,
    title: params.title,
    subtitle: params.subtitle ?? "",
    notes: "",
    videoId: null,
    videoTitle: null,
    imageUrl: null,
    imageAlt: null,
    order: params.order,
    archivedAt: null,
    originalOrder: null,
  };
}

function attachKibonDonjakTutorialVideos(
  kibonItems: GraduationItem[],
  donjakLevels: readonly BeltLevel[],
): void {
  for (const level of donjakLevels) {
    for (const video of level.tutorialVideos ?? []) {
      for (const movement of video.movements) {
        const sameBeltMatches = kibonItems.filter(
          (item) => item.beltSlug === level.slug && item.title === movement,
        );
        const targets =
          sameBeltMatches.length > 0
            ? sameBeltMatches
            : kibonItems.filter((item) => item.title === movement);

        for (const target of targets) {
          target.videoId = video.videoId;
          target.videoTitle = video.title;
        }
      }
    }
  }
}

export function buildInitialGraduationCurriculum(options?: {
  donjakOverride?: DonjakSeedOverride;
}): GraduationCurriculum {
  const kibonPost = getPostBySlug("kibon-donjak-faixas-coloridas");
  if (!kibonPost) {
    throw new Error("Artigo base kibon-donjak-faixas-coloridas não encontrado.");
  }

  const balKiSulPost = getPostBySlug("bal-ki-sul-tecnicas-de-chutes");
  if (!balKiSulPost) {
    throw new Error("Artigo base bal-ki-sul-tecnicas-de-chutes não encontrado.");
  }

  const belts = DEFAULT_GRADUATION_BELTS.map((belt) => ({ ...belt }));
  const categories: GraduationCategory[] = INITIAL_CATEGORY_NAMES.map((name, order) => {
    const slug = slugifyGraduationName(name);
    return {
      id: `cat-${slug}`,
      slug,
      name,
      description: "",
      order,
      visible: true,
      cumulative: slug !== "fisico",
    };
  });

  const categoryIdBySlug = new Map(categories.map((category) => [category.slug, category.id]));
  const kibonCategoryId = categoryIdBySlug.get("kibon-donjak") ?? "cat-kibon-donjak";
  const balKiSulCategoryId = categoryIdBySlug.get("bal-ki-sul") ?? "cat-bal-ki-sul";
  const poomsaeCategoryId = categoryIdBySlug.get("poomsae") ?? "cat-poomsae";

  const overrideLevels =
    options?.donjakOverride?.levels && options.donjakOverride.levels.length > 0
      ? options.donjakOverride.levels
      : null;
  const donjakLevels = overrideLevels ?? kibonPost.donjakLevels;

  const kibonItems: GraduationItem[] = [];
  for (const level of donjakLevels) {
    level.sequences.forEach((sequenceTitle, index) => {
      kibonItems.push(
        createSeededItem({
          categoryId: kibonCategoryId,
          categorySlug: "kibon-donjak",
          beltSlug: level.slug,
          title: sequenceTitle,
          order: index,
        }),
      );
    });
  }
  attachKibonDonjakTutorialVideos(kibonItems, donjakLevels);

  const archivedKibonItems: GraduationItem[] = (options?.donjakOverride?.archive ?? []).map(
    (entry) => ({
      id: `item-donjak-archived-${entry.id}`,
      categoryId: kibonCategoryId,
      beltSlug: entry.levelSlug,
      title: entry.name,
      subtitle: "",
      notes: "",
      videoId: entry.videos?.[0]?.videoId ?? null,
      videoTitle: entry.videos?.[0]?.title ?? null,
      imageUrl: null,
      imageAlt: null,
      order: entry.originalIndex,
      archivedAt: entry.archivedAt,
      originalOrder: entry.originalIndex,
    }),
  );

  const balKiSulItems: GraduationItem[] = [];
  for (const level of balKiSulPost.balKiSulLevels) {
    level.sequences.forEach((sequenceTitle, index) => {
      balKiSulItems.push(
        createSeededItem({
          categoryId: balKiSulCategoryId,
          categorySlug: "bal-ki-sul",
          beltSlug: level.slug,
          title: sequenceTitle,
          order: index,
        }),
      );
    });
  }

  const markdownDonjakBySlug = new Map(
    kibonPost.donjakLevels.map((level) => [level.slug, level]),
  );
  const poomsaeItems: GraduationItem[] = [];
  for (const level of donjakLevels) {
    const markdownLevel = markdownDonjakBySlug.get(level.slug);
    const trimmedForm = level.form?.trim();
    const form = trimmedForm ? trimmedForm : markdownLevel?.form;
    if (!form) {
      continue;
    }

    const subtitle = trimmedForm
      ? (level.formNote ?? (trimmedForm === markdownLevel?.form ? markdownLevel?.formNote : undefined) ?? "")
      : (markdownLevel?.formNote ?? level.formNote ?? "");

    poomsaeItems.push(
      createSeededItem({
        categoryId: poomsaeCategoryId,
        categorySlug: "poomsae",
        beltSlug: level.slug,
        title: form,
        subtitle,
        order: 0,
      }),
    );
  }

  return {
    schemaVersion: 1,
    belts,
    categories,
    items: [...kibonItems, ...archivedKibonItems, ...balKiSulItems, ...poomsaeItems],
  };
}
