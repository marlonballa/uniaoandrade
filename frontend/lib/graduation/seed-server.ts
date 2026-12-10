import { getPostBySlug, type BeltLevel } from "@/lib/blog";
import { DEFAULT_GRADUATION_BELTS, INITIAL_CATEGORY_NAMES } from "./constants";
import { slugifyGraduationName } from "./rules";
import type {
  BeltSlug,
  GraduationCategory,
  GraduationCurriculum,
  GraduationItem,
} from "./types";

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

export function buildInitialGraduationCurriculum(): GraduationCurriculum {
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
    };
  });

  const categoryIdBySlug = new Map(categories.map((category) => [category.slug, category.id]));
  const kibonCategoryId = categoryIdBySlug.get("kibon-donjak") ?? "cat-kibon-donjak";
  const balKiSulCategoryId = categoryIdBySlug.get("bal-ki-sul") ?? "cat-bal-ki-sul";
  const poomsaeCategoryId = categoryIdBySlug.get("poomsae") ?? "cat-poomsae";

  const kibonItems: GraduationItem[] = [];
  for (const level of kibonPost.donjakLevels) {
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
  attachKibonDonjakTutorialVideos(kibonItems, kibonPost.donjakLevels);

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

  const poomsaeItems: GraduationItem[] = [];
  for (const level of kibonPost.donjakLevels) {
    if (!level.form) {
      continue;
    }
    poomsaeItems.push(
      createSeededItem({
        categoryId: poomsaeCategoryId,
        categorySlug: "poomsae",
        beltSlug: level.slug,
        title: level.form,
        subtitle: level.formNote ?? "",
        order: 0,
      }),
    );
  }

  return {
    schemaVersion: 1,
    belts,
    categories,
    items: [...kibonItems, ...balKiSulItems, ...poomsaeItems],
  };
}
