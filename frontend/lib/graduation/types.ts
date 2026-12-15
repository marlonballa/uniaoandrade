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
  /** Última edição de conteúdo e quem fez (só no banco). */
  editedAt?: string | null;
  editedBy?: string | null;
};

/**
 * Como o treino gamificado lê os itens da categoria:
 * - "auto": deduz pelo conteúdo cadastrado;
 * - "name-meaning": título é o nome e subtítulo, a tradução/significado;
 * - "question-answer": título é a pergunta e subtítulo, a resposta;
 * - "exercise-goal": título é o exercício e subtítulo, a meta da faixa;
 * - "study-only": fica só no Estudar, fora do treino.
 */
export type CategoryAnswerStyle = "auto" | "name-meaning" | "question-answer" | "exercise-goal" | "study-only";

export type GraduationCategory = {
  id: string;
  slug: string;
  name: string;
  description: string;
  order: number;
  visible: boolean;
  cumulative: boolean;
  /** Estilo de resposta no treino; ausente vale "auto". */
  answerStyle?: CategoryAnswerStyle;
  /** Última edição de conteúdo e quem fez (só no banco). */
  editedAt?: string | null;
  editedBy?: string | null;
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
  /** Resposta com vários itens (ex.: juramento, princípios), na ordem certa. */
  answerItems?: string[];
  /** Tipo de resposta escolhido no Construtor; ausente = deduzido pelo conteúdo. */
  answerType?: ItemAnswerType;
  imageUrl: string | null;
  imageAlt: string | null;
  order: number;
  archivedAt: string | null;
  originalOrder: number | null;
  /** Última edição de conteúdo e quem fez (só no banco). */
  editedAt?: string | null;
  editedBy?: string | null;
};

/** Tipo de resposta do item: o que o subtítulo (ou a lista) significa. */
export type ItemAnswerType = "none" | "translation" | "answer" | "goal" | "list" | "set";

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
