import { KUMON_CURVES, classifyKumonGroup, kumonThreshold } from "@/lib/graduation/study-assessment";

type KumonChartProps = {
  correct: number;
  total: number;
  elapsedMs: number;
  standardMs: number;
  className?: string;
};

const W = 360;
const H = 230;
const PAD = { left: 30, right: 10, top: 10, bottom: 30 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;
/** Eixo do tempo vai até 2,2x o tempo padrão: mostra a subida da curva do Grupo 3 e o Grupo 4 depois dela. */
const X_MAX_RATIO = 2.2;
/** Eixo de acertos começa em 30%, como a ficha começa perto de zero mas sem desperdiçar a área de baixo. */
const Y_MIN_FRACTION = 0.3;
const SAMPLES = 48;

const BAND_STYLE: Record<1 | 2 | 3, { className: string; opacity: number }> = {
  1: { className: "fill-gold", opacity: 0.42 },
  2: { className: "fill-white", opacity: 0.16 },
  3: { className: "fill-white", opacity: 0.08 },
};

function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function KumonChart({ correct, total, elapsedMs, standardMs, className = "h-auto w-full" }: KumonChartProps) {
  const group = classifyKumonGroup({ correct, total, elapsedMs, standardMs });
  const safeTotal = Math.max(1, total);
  const xOf = (ratio: number) => PAD.left + (Math.min(Math.max(ratio, 0), X_MAX_RATIO) / X_MAX_RATIO) * PLOT_W;
  const yOf = (fraction: number) => {
    const clamped = Math.min(Math.max(fraction, Y_MIN_FRACTION), 1);
    return PAD.top + PLOT_H - ((clamped - Y_MIN_FRACTION) / (1 - Y_MIN_FRACTION)) * PLOT_H;
  };

  const xLeft = PAD.left;
  const xRight = PAD.left + PLOT_W;
  const yTop = PAD.top;
  const yBottom = PAD.top + PLOT_H;

  const curvePoints = (g: 1 | 2 | 3): [number, number][] => {
    const { limit } = KUMON_CURVES[g];
    return Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const t = (limit * i) / SAMPLES;
      return [xOf(t), yOf(kumonThreshold(g, t))] as [number, number];
    });
  };
  const toPath = (points: [number, number][]) =>
    points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

  const curves = ([3, 2, 1] as const).map((g) => {
    const points = curvePoints(g);
    const last = points[points.length - 1];
    // Área do grupo: acima da curva, até o topo, do início até o tempo limite da curva.
    const area = `M${xLeft} ${yTop} ${points.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")} L${last[0].toFixed(1)} ${yTop} Z`;
    return { g, area, line: toPath(points) };
  });

  const ratio = total > 0 ? correct / total : 0;
  const timeRatio = standardMs > 0 ? elapsedMs / standardMs : X_MAX_RATIO;
  const px = xOf(timeRatio);
  const py = yOf(ratio);
  const labelOnLeft = px > W - 90;
  const labelBelow = py < PAD.top + 24;

  // Rótulo de cada grupo na faixa entre as curvas, logo no começo do eixo do tempo.
  const bandLabelY = (upper: number, lower: number) => (yOf(upper) + yOf(lower)) / 2 + 4;
  const floors = { 1: KUMON_CURVES[1].floor, 2: KUMON_CURVES[2].floor, 3: KUMON_CURVES[3].floor };

  const yTicks = [...new Set([Y_MIN_FRACTION, 0.5, 0.7, 0.85, 1].map((f) => Math.round(f * safeTotal)))];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Ficha de resultado: Grupo ${group}, ${correct} acertos de ${total} em ${formatClock(elapsedMs)}`}
      className={className}
    >
      <rect x={xLeft} y={yTop} width={PLOT_W} height={PLOT_H} className="fill-white" fillOpacity={0.03} />
      {curves.map(({ g, area }) => (
        <path key={`area-${g}`} d={area} className={BAND_STYLE[g].className} fillOpacity={BAND_STYLE[g].opacity} />
      ))}

      {/* Grade leve, como o papel quadriculado da ficha. */}
      <g className="stroke-white/10" strokeWidth="1" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => {
          const x = xLeft + ((i + 1) * PLOT_W) / 11;
          return <line key={`vx-${i}`} x1={x} x2={x} y1={yTop} y2={yBottom} />;
        })}
        {yTicks.map((hits) => (
          <line key={`hy-${hits}`} x1={xLeft} x2={xRight} y1={yOf(hits / safeTotal)} y2={yOf(hits / safeTotal)} />
        ))}
      </g>

      {curves.map(({ g, line }) => (
        <path
          key={`line-${g}`}
          d={line}
          fill="none"
          className={g === 1 ? "stroke-gold" : "stroke-white/70"}
          strokeWidth={g === 1 ? 2 : 1.5}
          strokeLinecap="round"
        />
      ))}
      <rect x={xLeft} y={yTop} width={PLOT_W} height={PLOT_H} fill="none" className="stroke-white/30" />

      <g className="fill-white font-sans" fontSize="10.5" fontWeight="700" aria-hidden="true">
        <text x={xLeft + 6} y={bandLabelY(1, floors[1])}>Grupo 1</text>
        <text x={xLeft + 6} y={bandLabelY(floors[1], floors[2])}>Grupo 2</text>
        <text x={xLeft + 6} y={bandLabelY(floors[2], floors[3])}>Grupo 3</text>
        <text x={xLeft + 6} y={bandLabelY(floors[3], Y_MIN_FRACTION)} className="fill-white/70">
          Grupo 4
        </text>
      </g>

      <g className="fill-white/65 font-sans" fontSize="9.5" aria-hidden="true">
        {yTicks.map((hits) => (
          <text key={hits} x={xLeft - 5} y={yOf(hits / safeTotal) + 3} textAnchor="end">
            {hits}
          </text>
        ))}
        <text x={xLeft} y={yBottom + 13}>0:00</text>
        <text x={xRight} y={yBottom + 13} textAnchor="end">
          Tempo gasto →
        </text>
        <text
          x={11}
          y={yTop + PLOT_H / 2}
          textAnchor="middle"
          transform={`rotate(-90 11 ${yTop + PLOT_H / 2})`}
        >
          Acertos
        </text>
      </g>

      <g aria-hidden="true">
        <circle cx={px} cy={py} r="6.5" className="fill-red stroke-white" strokeWidth="2.5" />
        <text
          x={labelOnLeft ? px - 11 : px + 11}
          y={labelBelow ? py + 17 : py - 9}
          textAnchor={labelOnLeft ? "end" : "start"}
          className="fill-white font-sans"
          fontSize="11.5"
          fontWeight="800"
        >
          você · {formatClock(elapsedMs)}
        </text>
      </g>
    </svg>
  );
}
