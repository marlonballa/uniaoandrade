import { buildCumulativeExamView, extractYouTubeVideoId, getItemVideoIds } from "@/lib/graduation/rules";
import type { BeltSlug, GraduationCurriculum, GraduationItem } from "@/lib/graduation/types";
import type { StudyMedia, StudyPoolEntry } from "@/lib/graduation/study-types";

export function itemMedia(item: GraduationItem): StudyMedia | null {
  if (item.videoId) {
    return { kind: "video", videoId: item.videoId };
  }
  if (item.imageUrl) {
    // Link do YouTube colado no campo de imagem: vira vídeo, senão a carta mostra imagem quebrada.
    const youtubeId = /youtu/i.test(item.imageUrl) ? extractYouTubeVideoId(item.imageUrl) : null;
    if (youtubeId) return { kind: "video", videoId: youtubeId };
    const alt = item.imageAlt && item.imageAlt.trim() !== "" ? item.imageAlt : item.title;
    return { kind: "image", url: item.imageUrl, alt };
  }
  return null;
}

/** Todas as mídias de vídeo do item (principal primeiro); sem vídeo, a mídia padrão. */
export function itemMediaVariants(item: GraduationItem): StudyMedia[] {
  const videos = getItemVideoIds(item);
  if (videos.length > 0) {
    return videos.map((videoId) => ({ kind: "video", videoId }));
  }
  const media = itemMedia(item);
  return media ? [media] : [];
}

/** Chave da mídia do item (vídeo, senão imagem): itens com a mesma chave mostram a mesma coisa. */
export function mediaKey(media: StudyMedia | null): string {
  if (!media) return "";
  return media.kind === "video" ? `video:${media.videoId}` : `image:${media.url}`;
}

export function buildStudyPool(
  curriculum: GraduationCurriculum,
  beltSlug: BeltSlug,
  options?: { categoryId?: string | null },
): StudyPoolEntry[] {
  const view = buildCumulativeExamView(curriculum, beltSlug, {
    scope: "cumulative",
    categoryId: options?.categoryId ?? null,
  });
  const pool: StudyPoolEntry[] = [];
  for (const group of view.groups) {
    for (const entry of group.items) {
      pool.push({
        item: entry.item,
        category: group.category,
        originBelt: entry.originBelt,
        isNew: entry.isNewInTargetBelt,
      });
    }
  }
  return pool;
}
