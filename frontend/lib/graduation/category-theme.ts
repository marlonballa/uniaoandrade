import type { GraduationBelt, GraduationBeltColor } from "@/lib/graduation/types";

export type CategoryRuleTheme = {
  kind: "cumulative" | "single-belt";
  cardClass: string;
  softCardClass: string;
  headerClass: string;
  swatchClass: string;
  selectedRingClass: string;
  positionBadgeClass: string;
  subtextClass: string;
  dividerClass: string;
  accentNumberClass: string;
  simulationTitle: string;
  simulationBody: string;
};

export type CategoryRuleLegendItem = {
  kind: "cumulative" | "single-belt";
  swatchClass: string;
  label: string;
  description: string;
};

const CUMULATIVE_CATEGORY_THEME: CategoryRuleTheme = {
  kind: "cumulative",
  cardClass: "graduation-card-cumulative",
  softCardClass: "graduation-card-cumulative-soft",
  headerClass: "graduation-card-cumulative-header",
  swatchClass: "graduation-swatch-cumulative",
  selectedRingClass:
    "border-navy-deep ring-2 ring-navy-deep/20 shadow-[0_8px_24px_oklch(0.05_0.02_264/0.16)]",
  positionBadgeClass: "bg-navy-deep text-paper",
  subtextClass: "text-[#394368]",
  dividerClass: "divide-[#9fb0dc]/55",
  accentNumberClass: "text-navy-deep",
  simulationTitle: "Simulação: o que cai para um aluno na Faixa Verde?",
  simulationBody:
    "Em /graduacao, esta categoria aparecerá em card azul e somará todos os itens da Branca, Amarela, Amarela ponta verde e Verde.",
};

const SINGLE_BELT_CATEGORY_THEME: CategoryRuleTheme = {
  kind: "single-belt",
  cardClass: "graduation-card-single",
  softCardClass: "graduation-card-single-soft",
  headerClass: "graduation-card-single-header",
  swatchClass: "graduation-swatch-single",
  selectedRingClass:
    "border-red-deep ring-2 ring-red/20 shadow-[0_8px_24px_oklch(0.42_0.17_25/0.16)]",
  positionBadgeClass: "bg-red-deep text-paper",
  subtextClass: "text-[#6e2b29]",
  dividerClass: "divide-[#e09694]/55",
  accentNumberClass: "text-red-deep",
  simulationTitle: "Simulação: o que cai para um aluno na Faixa Verde?",
  simulationBody:
    "Em /graduacao, esta categoria aparecerá em card carmim e cobrará somente os itens cadastrados na própria Faixa Verde, sem somar faixas anteriores.",
};

export const CATEGORY_RULE_LEGEND_ITEMS: ReadonlyArray<CategoryRuleLegendItem> = [
  {
    kind: "cumulative",
    swatchClass: "graduation-swatch-cumulative",
    label: "Card azul",
    description: "cumulativo (inclui faixas anteriores)",
  },
  {
    kind: "single-belt",
    swatchClass: "graduation-swatch-single",
    label: "Card carmim",
    description: "somente a faixa atual",
  },
];

export function getCategoryRuleTheme(cumulative: boolean): CategoryRuleTheme {
  return cumulative ? CUMULATIVE_CATEGORY_THEME : SINGLE_BELT_CATEGORY_THEME;
}

export function resolveCategoryRowCumulative(params: {
  categoryId: string;
  categoryCumulative: boolean;
  editingId: string | null;
  editCumulative: boolean;
}): boolean {
  if (params.editingId !== null && params.editingId === params.categoryId) {
    return params.editCumulative;
  }
  return params.categoryCumulative;
}

export function formatBeltDisplayTitle(
  belt: Pick<GraduationBelt, "name" | "isCustomDan">,
): string {
  if (belt.isCustomDan) {
    return belt.name;
  }
  return /^faixa\s+/i.test(belt.name) ? belt.name : `Faixa ${belt.name}`;
}

export function getStudyItemRowPresentation(params: {
  cumulative: boolean;
  isNewInTargetBelt: boolean;
  originBelt: Pick<GraduationBelt, "name" | "isCustomDan" | "beltColor">;
  isChecked: boolean;
  insideColoredCard: boolean;
}): {
  showInlineNewLabel: boolean;
  inlineNewText: string;
  beltColor: GraduationBeltColor;
  beltTooltip: string;
  rowSurfaceClass: string;
} {
  const showInlineNewLabel = params.cumulative && params.isNewInTargetBelt;
  const rowSurfaceClass = params.insideColoredCard
    ? params.isChecked
      ? "bg-white/55"
      : "bg-transparent"
    : params.isChecked
      ? "bg-surface/75"
      : "bg-paper";

  return {
    showInlineNewLabel,
    inlineNewText: showInlineNewLabel ? "Novo" : "",
    beltColor: params.originBelt.beltColor,
    beltTooltip: formatBeltDisplayTitle(params.originBelt),
    rowSurfaceClass,
  };
}

export function getEditorEmptyStateCopy(cumulative: boolean): {
  title: string;
  description: string;
} {
  if (cumulative) {
    return {
      title: "Nenhum movimento novo cadastrado nesta faixa e categoria.",
      description:
        "Use o campo acima para cadastrar o primeiro item. Movimentos de faixas anteriores continuam incluídos automaticamente no exame cumulativo.",
    };
  }

  return {
    title: "Nenhum item cadastrado nesta faixa e categoria.",
    description:
      "Use o campo acima para cadastrar o primeiro item. Esta categoria cobra somente os itens cadastrados na própria faixa selecionada.",
  };
}
