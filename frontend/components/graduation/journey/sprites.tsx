/**
 * Aluno de dobok em pixel art (personagem original da União Andrade), 12x18.
 * o contorno, h cabelo, s pele, e olho, d sombra da pele, w dobok, g dobra do dobok,
 * b faixa, c ponta/sombra da faixa.
 */
const BODY = [
  "....oooo....",
  "...ohhhho...",
  "..ohhhhhho..",
  "..ohssssho..",
  "..osesseso..",
  "..osssssso..",
  "...osdsso...",
  "..owwwwwwo..",
  ".owwwgwwwwo.",
  "oswwwgwwwwso",
  "oswbbbbbbwso",
  ".owwwbcwwwo.",
  "..owwwwwwo..",
  "..owwgwwwo..",
];
const LEGS_IDLE = ["..owwo.owwo.", "..owwo.owwo.", "..osso.osso.", "..oooo.oooo."];
const LEGS_A = ["..owwo.owwo.", ".owwo...owo.", ".osso...oso.", ".ooo....ooo."];
const LEGS_B = [".owwo.owwo..", ".owo...owwo.", ".oso...osso.", ".ooo....ooo."];

type BeltColors = { main: string; tip: string };

function palette(belt: BeltColors): Record<string, string> {
  return {
    o: "#1a1020",
    h: "#3a2418",
    s: "#f2c29b",
    e: "#1a1020",
    d: "#cf8f6c",
    w: "#fbfbf6",
    g: "#c3c6d8",
    b: belt.main,
    c: belt.tip,
  };
}

/** Desenha o personagem com os pés em (x, y). frame 0 parado, 1 e 2 andando. */
export function drawHeroSprite(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  frame: number,
  flip: boolean,
  belt: BeltColors,
) {
  const colors = palette(belt);
  const rows = BODY.concat(frame === 1 ? LEGS_A : frame === 2 ? LEGS_B : LEGS_IDLE);
  rows.forEach((row, j) => {
    for (let k = 0; k < row.length; k += 1) {
      const ch = row[k];
      if (ch === ".") continue;
      g.fillStyle = colors[ch];
      g.fillRect(x + (flip ? 11 - k : k) - 6, y + j - 18, 1, 1);
    }
  });
}

/** O mesmo personagem em SVG, para telas fora do mapa (fase completa). */
export function HeroSprite({ belt, className = "" }: { belt: BeltColors; className?: string }) {
  const colors = palette(belt);
  const rows = BODY.concat(LEGS_IDLE);
  const rects: React.ReactElement[] = [];
  rows.forEach((row, j) => {
    for (let k = 0; k < row.length; k += 1) {
      const ch = row[k];
      if (ch !== ".") rects.push(<rect key={`${j}-${k}`} x={k} y={j} width={1} height={1} fill={colors[ch]} />);
    }
  });
  return (
    <svg viewBox="0 0 12 18" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      {rects}
    </svg>
  );
}
