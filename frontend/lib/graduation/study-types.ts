import type { GraduationBelt, GraduationCategory, GraduationItem } from "@/lib/graduation/types";

export type StudyFormat = "choice" | "media-to-name" | "name-to-media" | "match" | "memory" | "order";

export type StudyMedia =
  | { kind: "video"; videoId: string }
  | { kind: "image"; url: string; alt: string };

export type StudyPoolEntry = {
  item: GraduationItem;
  category: GraduationCategory;
  originBelt: GraduationBelt;
  isNew: boolean;
};

export type ChoiceVariant =
  | "title-to-subtitle"
  | "subtitle-to-title"
  | "item-to-belt"
  | "question-to-answer"
  | "exercise-to-goal"
  | "list-next"
  | "list-intruder"
  | "list-member";

/** Como o treino lê os itens de uma categoria (estilo escolhido no Construtor ou detectado). */
export type CategoryContentKind = "name-meaning" | "question-answer" | "exercise-goal";

export type ChoiceOption = { id: string; label: string; media: StudyMedia | null };

export type SingleAnswerExercise = {
  id: string;
  format: "choice" | "media-to-name" | "name-to-media";
  categoryId: string;
  itemId: string;
  itemBeltSlug: string;
  variant: ChoiceVariant | null;
  prompt: string;
  promptMedia: StudyMedia | null;
  options: ChoiceOption[];
  correctOptionId: string;
  /** Vídeo do item cobrado, para o link "Ver vídeo" no feedback. */
  itemVideoId: string | null;
  standardMs: number;
};

export type PairExercise = {
  id: string;
  format: "match" | "memory";
  categoryId: string;
  prompt: string;
  /** Títulos das colunas do jogo de ligar (ex.: "Nome" e "Significado"). */
  leftLabel: string;
  rightLabel: string;
  pairs: { itemId: string; itemBeltSlug: string; left: string; right: string }[];
  standardMs: number;
};

export type OrderExercise = {
  id: string;
  format: "order";
  categoryId: string;
  prompt: string;
  steps: { itemId: string; itemBeltSlug: string; label: string }[];
  standardMs: number;
};

export type StudyExercise = SingleAnswerExercise | PairExercise | OrderExercise;

export type StudyAnswer = {
  exerciseId: string;
  format: StudyFormat;
  categoryId: string;
  /** `correct` por item: ausente, vale o acerto do exercício. */
  items: { itemId: string; itemBeltSlug: string; correct?: boolean }[];
  correct: boolean;
  responseMs: number;
};

export const STUDY_STANDARD_MS: Record<StudyFormat, number> = {
  choice: 12000,
  "media-to-name": 15000,
  "name-to-media": 15000,
  match: 30000,
  memory: 45000,
  order: 30000,
};

export const BLOCK_SIZE = 10;
export const TEST_SIZE = 20;
export const TEST_MIN_POOL = 3;
