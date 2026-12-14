import { baseIdOf, isRequeueId, type BlockSession } from "@/lib/graduation/study-block";
import { buildStudyPool, itemMedia } from "@/lib/graduation/study-pool";
import type { GraduationBelt, GraduationCategory, GraduationCurriculum } from "@/lib/graduation/types";

export type CardTone = "blue" | "amber" | "green" | "violet" | "rose";
export type CardIcon = "kick" | "shield" | "form" | "fist" | "hand";

export type CardIconArt = { kind: "icon"; tone: CardTone; icon: CardIcon };
export type CardArt =
  | { kind: "image"; url: string; alt: string }
  | { kind: "video"; videoId: string }
  | CardIconArt;

export type StudyCardInfo = {
  itemId: string;
  title: string;
  categoryId: string;
  categoryName: string;
  art: CardArt;
  fallbackArt: CardIconArt;
  beltName: string;
  beltColor: GraduationBelt["beltColor"];
  videoId: string | null;
};

const TONES: readonly CardTone[] = ["blue", "amber", "green", "violet", "rose"];
const ICONS: readonly CardIcon[] = ["kick", "shield", "form", "fist", "hand"];

const ICON_KEYWORDS: readonly { icon: CardIcon; words: readonly string[] }[] = [
  { icon: "kick", words: ["tchagui", "chute", "bal ki"] },
  { icon: "shield", words: ["makki", "defesa"] },
  { icon: "form", words: ["poomsae", "taegeuk", "forma"] },
  { icon: "fist", words: ["jireugui", "soco", "kibon"] },
  { icon: "hand", words: ["sonnal", "hansonnal", "mao"] },
];

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function categoryArt(category: GraduationCategory, index: number): { tone: CardTone; icon: CardIcon } {
  const safeIndex = Math.max(0, Math.floor(index));
  const tone = TONES[safeIndex % TONES.length];
  const name = normalize(category.name);
  const match = ICON_KEYWORDS.find((entry) => entry.words.some((word) => name.includes(word)));
  return { tone, icon: match ? match.icon : ICONS[safeIndex % ICONS.length] };
}

export function buildCardCatalog(curriculum: GraduationCurriculum, beltSlug: string): Map<string, StudyCardInfo> {
  const pool = buildStudyPool(curriculum, beltSlug);
  // Posição na lista do currículo: a mesma categoria mantém tom e ícone em qualquer faixa.
  const categoryIndex = new Map<string, number>();
  curriculum.categories.forEach((category, index) => categoryIndex.set(category.id, index));
  const catalog = new Map<string, StudyCardInfo>();
  for (const entry of pool) {
    const { item, category, originBelt } = entry;
    const fallbackArt: CardIconArt = { kind: "icon", ...categoryArt(category, categoryIndex.get(category.id) ?? 0) };
    const media = itemMedia(item);
    let art: CardArt = fallbackArt;
    if (item.imageUrl) {
      art = { kind: "image", url: item.imageUrl, alt: item.imageAlt && item.imageAlt.trim() !== "" ? item.imageAlt : item.title };
    } else if (media?.kind === "video") {
      art = { kind: "video", videoId: media.videoId };
    }
    catalog.set(item.id, {
      itemId: item.id,
      title: item.title,
      categoryId: category.id,
      categoryName: category.name,
      art,
      fallbackArt,
      beltName: originBelt.name,
      beltColor: originBelt.beltColor,
      videoId: item.videoId ?? null,
    });
  }
  return catalog;
}

/**
 * Progresso do bloco que só avança. `total` conta só os exercícios originais.
 * Um original está liberado quando já foi acertado (na primeira ou ao refazer)
 * ou quando o seu refazer já foi respondido.
 */
export function blockProgress(session: BlockSession): { cleared: number; total: number; ratio: number } {
  const originals = new Set(session.queue.filter((exercise) => !isRequeueId(exercise.id)).map((exercise) => exercise.id));
  const cleared = new Set<string>();
  for (const answer of session.answers) {
    const baseId = baseIdOf(answer.exerciseId);
    if (!originals.has(baseId)) continue;
    if (answer.correct || isRequeueId(answer.exerciseId)) cleared.add(baseId);
  }
  const total = originals.size;
  return { cleared: cleared.size, total, ratio: total === 0 ? 0 : cleared.size / total };
}
