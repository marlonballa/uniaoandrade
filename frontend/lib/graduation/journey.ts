import { buildCumulativeExamView } from "@/lib/graduation/rules";
import { createRng, shuffle } from "@/lib/graduation/study-random";
import type {
  BeltSlug,
  CumulativeItemView,
  GraduationBeltColor,
  GraduationCategory,
  GraduationCurriculum,
} from "@/lib/graduation/types";

/** Cores da faixa em pixel art: corpo e ponta. */
export const BELT_PIXEL_COLORS: Record<GraduationBeltColor, { main: string; tip: string }> = {
  white: { main: "#f4f4f0", tip: "#f4f4f0" },
  yellow: { main: "#ffcc3a", tip: "#ffcc3a" },
  "yellow-green": { main: "#ffcc3a", tip: "#3fa34d" },
  green: { main: "#3fa34d", tip: "#3fa34d" },
  "green-blue": { main: "#3fa34d", tip: "#2f6fd6" },
  blue: { main: "#2f6fd6", tip: "#2f6fd6" },
  "blue-red": { main: "#2f6fd6", tip: "#d8413a" },
  red: { main: "#d8413a", tip: "#d8413a" },
  "red-black": { main: "#d8413a", tip: "#16131c" },
  black: { main: "#16131c", tip: "#16131c" },
};

export type JourneyPhase = {
  category: GraduationCategory;
  items: CumulativeItemView[];
  newCount: number;
};

/** Fases do mapa: as categorias visíveis da faixa, na ordem do Construtor. Nada fixo no código. */
export function buildJourneyPhases(
  curriculum: GraduationCurriculum,
  beltSlug: BeltSlug,
  options?: { onlyNew?: boolean },
): JourneyPhase[] {
  const view = buildCumulativeExamView(curriculum, beltSlug, {
    scope: options?.onlyNew ? "new-only" : "cumulative",
  });
  return view.groups.map((group) => ({
    category: group.category,
    items: group.items,
    newCount: group.newCount,
  }));
}

/** Um desafio relâmpago a cada 3 movimentos (só em fases com mais de 3). */
export const QUICK_CHALLENGE_EVERY = 3;

export type PhaseStep =
  | { kind: "item"; view: CumulativeItemView; position: number }
  | { kind: "challenge"; answer: CumulativeItemView; options: CumulativeItemView[] }
  | { kind: "recall"; view: CumulativeItemView; position: number };

/** Blocos "?" no fim da fase: lembrar o nome antes de revelar. */
export const RECALL_COUNT = 3;
/** Tempo de cada desafio relâmpago. */
export const QUICK_CHALLENGE_MS = 7000;

/** Estrelas da fase pelos acertos no relâmpago (fase sem relâmpago vale 3). */
export function phaseStars(hits: number, tries: number): 1 | 2 | 3 {
  if (tries <= 0) return 3;
  const rate = hits / tries;
  return rate >= 0.9 ? 3 : rate >= 0.6 ? 2 : 1;
}

/**
 * Sequência da fase: os movimentos em ordem e, depois de cada grupo de 3, um desafio
 * com um dos movimentos recém-vistos e duas alternativas da mesma fase.
 */
export function buildPhaseSteps(items: readonly CumulativeItemView[], seed: number): PhaseStep[] {
  const rng = createRng(seed);
  const steps: PhaseStep[] = [];
  const withChallenges = items.length > QUICK_CHALLENGE_EVERY;
  items.forEach((view, index) => {
    steps.push({ kind: "item", view, position: index + 1 });
    const closesGroup = (index + 1) % QUICK_CHALLENGE_EVERY === 0;
    if (!withChallenges || !closesGroup) return;
    const recent = items.slice(index + 1 - QUICK_CHALLENGE_EVERY, index + 1);
    const answer = recent[Math.floor(rng() * recent.length)];
    const answerTitle = normalizeTitle(answer.item.title);
    const distractors = shuffle(
      items.filter((other) => normalizeTitle(other.item.title) !== answerTitle),
      rng,
    )
      .filter((other, i, list) => list.findIndex((x) => normalizeTitle(x.item.title) === normalizeTitle(other.item.title)) === i)
      .slice(0, 2);
    if (distractors.length < 2) return;
    steps.push({ kind: "challenge", answer, options: shuffle([answer, ...distractors], rng) });
  });
  // Fecha a fase com até 3 blocos "?" sorteados entre os itens (só quando há mais de um).
  if (items.length > 1) {
    shuffle([...items], rng)
      .slice(0, Math.min(RECALL_COUNT, items.length))
      .forEach((view, index) => steps.push({ kind: "recall", view, position: index + 1 }));
  }
  return steps;
}

function normalizeTitle(title: string): string {
  return title.trim().toLocaleLowerCase("pt-BR");
}

export type MapLayout = {
  width: number;
  height: number;
  /** Centro de cada parada: as fases e, por último, o simulado. */
  nodes: [number, number][];
};

/**
 * Posições das paradas no mapa (em pixels lógicos do canvas). Caminho em zigue-zague:
 * 4 por linha no computador, 2 no celular, subindo até o simulado no topo.
 */
export function buildMapLayout(stopCount: number, narrow: boolean): MapLayout {
  const width = narrow ? 180 : 400;
  const cols = narrow ? 2 : 4;
  const rowHeight = 58;
  const rows = Math.max(1, Math.ceil(stopCount / cols));
  const height = Math.max(narrow ? 200 : 140, rows * rowHeight + 60);
  const nodes: [number, number][] = [];
  for (let k = 0; k < stopCount; k += 1) {
    const row = Math.floor(k / cols);
    const inRow = k % cols;
    const col = row % 2 ? cols - 1 - inRow : inRow;
    const sway = (row % 2 ? -1 : 1) * (narrow ? 8 : 14);
    const x = Math.round(((col + 0.5) * width) / cols + sway);
    const y = Math.round(height - 30 - row * rowHeight - (inRow % 2) * 12);
    nodes.push([x, y]);
  }
  return { width, height, nodes };
}

/** Pontos da trilha entre as paradas (curvas suaves), cada um com o índice da parada de origem. */
export function buildMapPath(nodes: readonly [number, number][]): [number, number, number][] {
  const points: [number, number, number][] = [];
  for (let k = 0; k < nodes.length - 1; k += 1) {
    const [ax, ay] = nodes[k];
    const [bx, by] = nodes[k + 1];
    const steps = Math.max(8, Math.floor(Math.hypot(bx - ax, by - ay)));
    const mx = (ax + bx) / 2;
    const my = Math.min(ay, by) - 10;
    for (let t = 0; t < steps; t += 1) {
      const u = t / steps;
      const x = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * mx + u * u * bx;
      const y = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * my + u * u * by;
      points.push([x, y, k]);
    }
  }
  const last = nodes[nodes.length - 1];
  if (last) points.push([last[0], last[1], nodes.length - 1]);
  return points;
}
