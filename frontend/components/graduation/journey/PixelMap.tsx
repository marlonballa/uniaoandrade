"use client";

import { useEffect, useMemo, useRef } from "react";
import { buildMapLayout, buildMapPath, type MapLayout } from "@/lib/graduation/journey";
import { drawHeroSprite } from "./sprites";

export type MapStop = { key: string; label: string; ariaLabel: string; done: boolean; boss?: boolean };

type PixelMapProps = {
  stops: MapStop[];
  current: number;
  narrow: boolean;
  belt: { main: string; tip: string };
  onSelect: (index: number) => void;
};

/** Gerador simples e determinístico: o mapa da mesma faixa sai sempre igual. */
function seeded(seed: number) {
  let x = seed;
  return () => (x = (x * 9301 + 49297) % 233280) / 233280;
}

type Pond = [number, number, number, number];

/** Fundo estático (grama, lagos, trilha, árvores e flores), desenhado uma vez por layout. */
function paintBackground(layout: MapLayout, path: [number, number, number][], seed: number, narrow: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  const g = canvas.getContext("2d");
  if (!g) return { canvas, ponds: [] as Pond[] };
  const rnd = seeded(seed);
  const { width: W, height: H } = layout;

  for (let y = 0; y < H; y += 4) {
    for (let x = 0; x < W; x += 4) {
      const v = rnd();
      g.fillStyle = v < 0.5 ? "#3f9a4a" : v < 0.8 ? "#46a652" : v < 0.95 ? "#378a42" : "#56b862";
      g.fillRect(x, y, 4, 4);
    }
  }

  const ponds: Pond[] = narrow
    ? [[-10, H * 0.42, 44, 40], [W - 40, H - 150, 60, 44]]
    : [[-14, H * 0.1, 70, 46], [W - 90, H - 40, 110, 60]];
  for (const [x, y, w, h] of ponds) {
    const ellipse = (dx: number, dy: number, rx: number, ry: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(x + w / 2 + dx, y + h / 2 + dy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    };
    ellipse(0, 2, w / 2 + 3, h / 2 + 3, "#2a6e34");
    ellipse(0, 0, w / 2, h / 2, "#2f6fd6");
    ellipse(-3, -3, Math.max(1, w / 2 - 6), Math.max(1, h / 2 - 6), "#3f86ea");
  }

  for (const [x, y] of path) {
    g.fillStyle = "#b08850";
    g.fillRect(x - 5, y - 3, 10, 8);
  }
  for (const [x, y] of path) {
    g.fillStyle = "#e3c48a";
    g.fillRect(x - 4, y - 3, 8, 6);
  }
  path.forEach(([x, y], k) => {
    if (k % 5 === 0) {
      g.fillStyle = "#c9a868";
      g.fillRect(Math.round(x - 1), Math.round(y), 2, 1);
    }
  });

  const clear = (x: number, y: number, distance: number) =>
    path.every(([px, py]) => Math.hypot(px - x, py - y) > distance) &&
    ponds.every(([px, py, w, h]) => Math.hypot(px + w / 2 - x, py + h / 2 - y) > Math.max(w, h) / 2 + 8);

  for (let t = 0; t < 90; t += 1) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * H);
    if (!clear(x, y, 10)) continue;
    g.fillStyle = ["#ffffff", "#ffd23a", "#ff7aa2"][t % 3];
    g.fillRect(x, y, 1, 1);
    g.fillRect(x + 1, y + 1, 1, 1);
  }

  const trees: [number, number][] = [];
  const treeCount = Math.round((W * H) / (narrow ? 1500 : 2300));
  for (let t = 0; t < treeCount; t += 1) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * H);
    if (clear(x, y, 22)) trees.push([x, y]);
  }
  trees.sort((a, b) => a[1] - b[1]);
  const circle = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  for (const [x, y] of trees) {
    g.fillStyle = "#0006";
    g.beginPath();
    g.ellipse(x + 2, y + 9, 9, 3, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#6b4226";
    g.fillRect(x - 1, y + 2, 3, 7);
    circle(x, y - 2, 9, "#1f5e2a");
    circle(x - 1, y - 3, 7, "#2c7a36");
    circle(x - 3, y - 5, 3, "#4aa152");
  }

  for (const [x, y] of layout.nodes) {
    g.fillStyle = "#0005";
    g.beginPath();
    g.ellipse(x, y + 9, 15, 5, 0, 0, Math.PI * 2);
    g.fill();
  }
  return { canvas, ponds };
}

/**
 * Mapa de fases em pixel art. O canvas desenha o cenário e o personagem andando pela trilha;
 * as paradas são botões de verdade por cima (teclado, leitor de tela e toque).
 */
export function PixelMap({ stops, current, narrow, belt, onSelect }: PixelMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heroRef = useRef<number | null>(null);
  const layout = useMemo(() => buildMapLayout(stops.length, narrow), [stops.length, narrow]);
  const path = useMemo(() => buildMapPath(layout.nodes), [layout]);
  const targetIndex = useMemo(() => {
    if (current >= layout.nodes.length - 1) return path.length - 1;
    return Math.max(0, path.findIndex((point) => point[2] === current));
  }, [current, layout.nodes.length, path]);

  useEffect(() => {
    // Layout novo (mudou o tamanho da tela ou o número de fases): o personagem recomeça no ponto certo.
    heroRef.current = null;
  }, [layout]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const { canvas: background, ponds } = paintBackground(layout, path, 7 + stops.length, narrow);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (heroRef.current === null || reduce) heroRef.current = targetIndex;
    const clouds: [number, number][] = [[20, 30], [layout.width * 0.6, layout.height * 0.55], [layout.width * 0.3, layout.height * 0.8]];
    let last = performance.now();
    let walked = 0;
    let frameId = 0;

    const draw = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      let hero = heroRef.current ?? targetIndex;
      const delta = targetIndex - hero;
      const moving = Math.abs(delta) > 0.5;
      if (moving) {
        hero += Math.sign(delta) * Math.min(Math.abs(delta), dt * 0.06);
        walked += dt;
        heroRef.current = hero;
      }
      g.drawImage(background, 0, 0);
      if (!reduce) {
        ponds.forEach(([x, y, w, h], k) => {
          g.fillStyle = "#cfe6ff";
          for (let i = 0; i < 3; i += 1) {
            const ox = ((now / 40 + i * 23 + k * 11) % Math.max(1, w - 14)) + x + 7;
            g.fillRect(Math.round(ox), Math.round(y + h / 2 - 4 + i * 5), 4, 1);
          }
        });
        for (const [cx, cy] of clouds) {
          const x = ((cx + now / 120) % (layout.width + 60)) - 30;
          g.fillStyle = "#0002";
          g.beginPath();
          g.ellipse(x, cy, 26, 7, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      const point = path[Math.round(hero)] ?? path[0];
      if (point) {
        const bob = moving || reduce ? 0 : Math.round(Math.sin(now / 300));
        const frame = moving ? (Math.floor(walked / 110) % 2 ? 1 : 2) : 0;
        g.fillStyle = "#0006";
        g.beginPath();
        g.ellipse(point[0], point[1] - 13, 6, 2, 0, 0, Math.PI * 2);
        g.fill();
        drawHeroSprite(g, Math.round(point[0]), Math.round(point[1]) + bob - 16, frame, moving && delta < 0, belt);
      }
      frameId = requestAnimationFrame(draw);
    };
    frameId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frameId);
  }, [layout, path, targetIndex, belt, narrow, stops.length]);

  return (
    <div className="px-box relative w-full overflow-hidden bg-[#2f8f43] leading-none">
      <canvas
        ref={canvasRef}
        width={layout.width}
        height={layout.height}
        aria-hidden="true"
        className="block h-auto w-full [image-rendering:pixelated]"
      />
      {stops.map((stop, index) => {
        const [x, y] = layout.nodes[index];
        return (
          <button
            key={stop.key}
            type="button"
            className={`px-node ${stop.boss ? "px-node--boss" : ""}`}
            data-done={stop.done || undefined}
            data-current={index === current || undefined}
            style={{ left: `${(x / layout.width) * 100}%`, top: `${(y / layout.height) * 100}%` }}
            aria-label={stop.ariaLabel}
            aria-current={index === current ? "location" : undefined}
            onClick={() => onSelect(index)}
          >
            {stop.boss ? (
              <svg width="26" height="20" viewBox="0 0 10 8" shapeRendering="crispEdges" fill="#ffcc3a" aria-hidden="true">
                <path d="M0 1h2v2h1V1h1v2h2V1h1v2h1V1h2v7H0z" />
              </svg>
            ) : stop.done ? (
              "★"
            ) : (
              index + 1
            )}
            <span className="px-node__label">{stop.label}</span>
          </button>
        );
      })}
    </div>
  );
}
