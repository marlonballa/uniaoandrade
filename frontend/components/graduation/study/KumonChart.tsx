import { classifyKumonGroup } from "@/lib/graduation/study-assessment";

type KumonChartProps = {
  correct: number;
  total: number;
  elapsedMs: number;
  standardMs: number;
};

const W = 340;
const H = 240;
const PAD = { left: 40, right: 12, top: 14, bottom: 40 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function KumonChart({ correct, total, elapsedMs, standardMs }: KumonChartProps) {
  const group = classifyKumonGroup({ correct, total, elapsedMs, standardMs });
  const safeTotal = Math.max(1, total);
  const xMaxMs = Math.max(1, standardMs * 2);
  const xOf = (ms: number) => PAD.left + (Math.min(Math.max(ms, 0), xMaxMs) / xMaxMs) * PLOT_W;
  const yOf = (hits: number) => PAD.top + PLOT_H - (Math.min(Math.max(hits, 0), safeTotal) / safeTotal) * PLOT_H;

  const xStd = xOf(standardMs);
  const xLeft = PAD.left;
  const xRight = PAD.left + PLOT_W;
  const y90 = yOf(safeTotal * 0.9);
  const y75 = yOf(safeTotal * 0.75);
  const y60 = yOf(safeTotal * 0.6);
  const yTop = PAD.top;
  const yBottom = PAD.top + PLOT_H;

  const rect = (x1: number, x2: number, y1: number, y2: number, opacity: number, key: string) => (
    <rect
      key={key}
      x={x1}
      y={y1}
      width={Math.max(0, x2 - x1)}
      height={Math.max(0, y2 - y1)}
      className={key === "g1" ? "fill-gold" : "fill-white"}
      fillOpacity={key === "g1" ? opacity + 0.15 : opacity}
    />
  );

  const px = xOf(elapsedMs);
  const py = yOf(correct);
  const labelOnLeft = px > W - 70;
  const labelBelow = py < PAD.top + 22;

  const xTicks = [0, 0.5, 1, 1.5, 2].map((factor) => factor * standardMs);
  const yTicks = [0, 0.5, 1].map((factor) => Math.round(factor * safeTotal));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Resultado no Grupo ${group}: ${correct} acertos de ${total} em ${formatClock(elapsedMs)}`}
      className="h-auto w-full"
    >
      {rect(xLeft, xStd, yTop, y90, 0.3, "g1")}
      {rect(xStd, xRight, yTop, y90, 0.2, "g2r")}
      {rect(xLeft, xStd, y90, y75, 0.2, "g2l")}
      {rect(xLeft, xStd, y75, y60, 0.1, "g3l")}
      {rect(xStd, xRight, y90, y60, 0.1, "g3r")}
      {rect(xLeft, xRight, y60, yBottom, 0.04, "g4")}

      <g className="fill-white font-sans" fontSize="11" fontWeight="600" aria-hidden="true">
        <text x={xLeft + 6} y={yTop + 14}>G1</text>
        <text x={xRight - 6} y={yTop + 14} textAnchor="end">G2</text>
        <text x={xRight - 6} y={(y90 + y60) / 2 + 4} textAnchor="end">G3</text>
        <text x={xRight - 6} y={(y60 + yBottom) / 2 + 4} textAnchor="end">G4</text>
      </g>

      <rect x={xLeft} y={yTop} width={PLOT_W} height={PLOT_H} fill="none" className="stroke-white/25" />
      <line
        x1={xStd}
        x2={xStd}
        y1={yTop}
        y2={yBottom}
        className="stroke-gold"
        strokeWidth="1.5"
        strokeDasharray="5 4"
      />

      <g className="fill-white/70 font-sans" fontSize="10" aria-hidden="true">
        {xTicks.map((ms) => (
          <text key={ms} x={xOf(ms)} y={yBottom + 14} textAnchor="middle">
            {formatClock(ms)}
          </text>
        ))}
        {yTicks.map((hits) => (
          <text key={hits} x={xLeft - 6} y={yOf(hits) + 3} textAnchor="end">
            {hits}
          </text>
        ))}
        <text x={xLeft + PLOT_W / 2} y={H - 6} textAnchor="middle">
          Tempo (min:s) · linha tracejada: tempo padrão
        </text>
      </g>

      <g aria-hidden="true">
        <circle cx={px} cy={py} r="6" className="fill-white stroke-navy-deep" strokeWidth="2" />
        <text
          x={labelOnLeft ? px - 10 : px + 10}
          y={labelBelow ? py + 16 : py - 8}
          textAnchor={labelOnLeft ? "end" : "start"}
          className="fill-white font-sans"
          fontSize="12"
          fontWeight="700"
        >
          você
        </text>
      </g>
    </svg>
  );
}
