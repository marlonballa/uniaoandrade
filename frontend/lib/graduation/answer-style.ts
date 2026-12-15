import type { CategoryAnswerStyle, ItemAnswerType } from "@/lib/graduation/types";

export const ITEM_ANSWER_TYPES: readonly ItemAnswerType[] = ["none", "translation", "answer", "goal", "list", "set"];

export const ITEM_ANSWER_TYPE_LABELS: Record<ItemAnswerType, string> = {
  none: "Sem resposta",
  translation: "Tradução ou significado",
  answer: "Resposta curta",
  goal: "Meta (número)",
  list: "Sequência (com ordem)",
  set: "Lista (sem ordem)",
};

export function isItemAnswerType(value: unknown): value is ItemAnswerType {
  return typeof value === "string" && (ITEM_ANSWER_TYPES as readonly string[]).includes(value);
}

/** Estilo de categoria que cada tipo de item pede. */
const STYLE_OF_ITEM_TYPE: Record<Exclude<ItemAnswerType, "none">, DetectedAnswerStyleBase> = {
  translation: "name-meaning",
  answer: "question-answer",
  list: "question-answer",
  set: "question-answer",
  goal: "exercise-goal",
};
type DetectedAnswerStyleBase = "name-meaning" | "question-answer" | "exercise-goal";

/** Estilos que geram perguntas (sem "auto" e "só para estudar"). */
export type DetectedAnswerStyle = Exclude<CategoryAnswerStyle, "auto" | "study-only">;

export const CATEGORY_ANSWER_STYLES: readonly CategoryAnswerStyle[] = [
  "auto",
  "name-meaning",
  "question-answer",
  "exercise-goal",
  "study-only",
];

export type CategoryAnswerStyleCopy = {
  /** Nome curto do estilo, mostrado no Construtor. */
  label: string;
  /** O que o treino faz com os itens desta categoria. */
  description: string;
  /** Exemplo de pergunta gerada. */
  example: string;
  /** Rótulo do campo de subtítulo do item nesta categoria. */
  subtitleLabel: string;
  subtitlePlaceholder: string;
};

export const CATEGORY_ANSWER_STYLE_COPY: Record<CategoryAnswerStyle, CategoryAnswerStyleCopy> = {
  auto: {
    label: "Automático",
    description:
      "O treino olha os itens cadastrados e escolhe sozinho: títulos com \"?\" viram pergunta e resposta; subtítulos que começam com número viram meta; o resto vira nome e significado.",
    example: "Escolha um estilo fixo se as perguntas não ficarem boas.",
    subtitleLabel: "Tradução, resposta ou meta (opcional)",
    subtitlePlaceholder: "Ex.: Chute frontal",
  },
  "name-meaning": {
    label: "Nome e significado",
    description: "Título é o nome (em coreano) e o subtítulo, a tradução ou o significado.",
    example: "\"O que significa Hana?\" · \"Ligue cada nome ao significado\"",
    subtitleLabel: "Tradução ou significado (opcional)",
    subtitlePlaceholder: "Ex.: \"Um\" (1)",
  },
  "question-answer": {
    label: "Pergunta e resposta",
    description:
      "Título é a pergunta. A resposta vai no subtítulo (curta) ou em \"Resposta com vários itens\" (juramento, princípios). Sem resposta, o item fica só para estudar.",
    example: "\"Qual o nome do estilo?\" · \"O que vem depois de Cortesia?\" · \"Coloque o juramento na ordem\"",
    subtitleLabel: "Resposta curta",
    subtitlePlaceholder: "Ex.: Kukkiwon",
  },
  "exercise-goal": {
    label: "Exercício e meta",
    description: "Título é o exercício e o subtítulo, a meta da faixa (repetições, tempo).",
    example: "\"Qual é a meta de Flexão de Braço na faixa Branca?\"",
    subtitleLabel: "Meta da faixa",
    subtitlePlaceholder: "Ex.: 10 repetições",
  },
  "study-only": {
    label: "Só para estudar",
    description: "A categoria aparece no Estudar, mas não entra no treino nem no teste.",
    example: "Use quando o conteúdo não cabe em pergunta de alternativas.",
    subtitleLabel: "Tradução ou resumo curto (opcional)",
    subtitlePlaceholder: "",
  },
};

export function isCategoryAnswerStyle(value: unknown): value is CategoryAnswerStyle {
  return typeof value === "string" && (CATEGORY_ANSWER_STYLES as readonly string[]).includes(value);
}

/** Valor salvo da categoria; ausente ou desconhecido vale "auto". */
export function categoryAnswerStyleOf(category: { answerStyle?: CategoryAnswerStyle | string | null }): CategoryAnswerStyle {
  return isCategoryAnswerStyle(category.answerStyle) ? category.answerStyle : "auto";
}

/** Partes da resposta com vários itens, sem linhas vazias. */
export function answerItemsOf(item: { answerItems?: string[] }): string[] {
  return (item.answerItems ?? []).map((entry) => entry.trim()).filter((entry) => entry !== "");
}

/** Título escrito como pergunta ("Qual o juramento do Taekwondo?"): não é um nome. */
export function isQuestionTitle(title: string): boolean {
  return /\?\s*$/.test(title.trim());
}

/** Subtítulo que começa com número ("10 repetições", "1 minuto") é uma meta, não uma tradução. */
function isGoalSubtitle(subtitle: string): boolean {
  return /^\d/.test(subtitle.trim());
}

/**
 * Como o treino deve ler a categoria, pelo que está cadastrado no Construtor:
 * maioria de títulos em forma de pergunta → pergunta e resposta;
 * maioria dos subtítulos começando com número → exercício e meta;
 * senão → nome e significado.
 */
export function categoryContentKind(
  items: { title: string; subtitle?: string | null; answerItems?: string[]; answerType?: ItemAnswerType }[],
): DetectedAnswerStyle {
  if (items.length === 0) return "name-meaning";
  // Tipos escolhidos no Construtor mandam: vence o estilo pedido pela maioria dos itens com tipo.
  const votes = new Map<DetectedAnswerStyleBase, number>();
  for (const item of items) {
    if (!item.answerType || item.answerType === "none") continue;
    const style = STYLE_OF_ITEM_TYPE[item.answerType];
    votes.set(style, (votes.get(style) ?? 0) + 1);
  }
  if (votes.size > 0) {
    return [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  const questions = items.filter(
    (item) => isQuestionTitle(item.title) || answerItemsOf(item).length >= 2,
  ).length;
  if (questions * 2 >= items.length) return "question-answer";
  const withSubtitle = items.filter((item) => (item.subtitle ?? "").trim() !== "");
  const goals = withSubtitle.filter((item) => isGoalSubtitle(item.subtitle ?? "")).length;
  if (withSubtitle.length > 0 && goals * 2 > withSubtitle.length) return "exercise-goal";
  return "name-meaning";
}
