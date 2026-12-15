"use client";

import { useEffect, useState } from "react";
import {
  DECO,
  GAME_ART_FILES,
  SPRITE_DIRS,
  type Biome,
  type DecoKind,
  type SpriteDir,
  type Tile,
} from "@/lib/graduation/journey-art";

export type GameArt = Record<keyof typeof GAME_ART_FILES, HTMLImageElement>;

let artPromise: Promise<GameArt | null> | null = null;

function loadArt(): Promise<GameArt | null> {
  if (!artPromise) {
    artPromise = Promise.all(
      Object.entries(GAME_ART_FILES).map(
        ([key, src]) =>
          new Promise<[string, HTMLImageElement]>((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve([key, image]);
            image.onerror = reject;
            image.src = src;
          }),
      ),
    )
      .then((entries) => Object.fromEntries(entries) as GameArt)
      .catch(() => {
        artPromise = null;
        return null;
      });
  }
  return artPromise;
}

/** Arte do pack carregada uma vez por página. Enquanto carrega (ou se falhar), devolve null. */
export function useGameArt(): GameArt | null {
  const [art, setArt] = useState<GameArt | null>(null);
  useEffect(() => {
    let alive = true;
    loadArt().then((loaded) => {
      if (alive) setArt(loaded);
    });
    return () => {
      alive = false;
    };
  }, []);
  return art;
}

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Gerador determinístico: o mesmo mundo sai sempre igual. */
export function seededRandom(seed: number) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x ^ (x >>> 15), 2246822507) + 0x6d2b79f5) >>> 0;
    return (x % 100000) / 100000;
  };
}

export function hashText(text: string) {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619) >>> 0;
  return h;
}

type Ctx = CanvasRenderingContext2D;

export function drawTile(g: Ctx, art: GameArt, [col, row]: Tile, x: number, y: number) {
  g.drawImage(art.floor, col * 16, row * 16, 16, 16, x, y, 16, 16);
}

/** Desenha um enfeite do village.png com a base apoiada em (x, y). */
export function drawDeco(g: Ctx, art: GameArt, kind: DecoKind, x: number, y: number, filter?: string) {
  const [sx, sy, w, h] = DECO[kind];
  if (filter) g.filter = filter;
  g.drawImage(art.village, sx, sy, w, h, Math.round(x - w / 2), Math.round(y - h), w, h);
  g.filter = "none";
}

/** Personagem 16x16 com os pés em (x, y); sx/sy esticam para amassar e esticar no pulo. */
export function drawSprite(
  g: Ctx,
  sheet: HTMLImageElement,
  dir: SpriteDir,
  row: number,
  x: number,
  y: number,
  sx = 1,
  sy = 1,
) {
  const w = 16 * sx;
  const h = 16 * sy;
  g.drawImage(sheet, SPRITE_DIRS[dir] * 16, row * 16, 16, 16, Math.round(x - w / 2), Math.round(y - h), Math.round(w), Math.round(h));
}

function tilePattern(g: Ctx, art: GameArt, tile: Tile) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const tg = canvas.getContext("2d");
  if (tg) drawTile(tg, art, tile, 0, 0);
  return g.createPattern(canvas, "repeat");
}

export type WorldScene = {
  width: number;
  height: number;
  /** Paradas do mapa (ficam livres de árvores). */
  nodes?: readonly (readonly [number, number])[];
  /** Pontos da trilha. */
  path?: readonly (readonly [number, number, number])[];
  /** Áreas extras sem enfeites: [x, y, raio]. */
  keep?: readonly (readonly [number, number, number])[];
  /** Cena pequena (cartões, título): menos lagos e enfeites. */
  mini?: boolean;
};

/** Pinta o fundo fixo do mundo (chão, lagos, trilha e enfeites) num canvas à parte. */
export function paintWorld(art: GameArt, biome: Biome, seed: number, scene: WorldScene): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const { width: W, height: H, path, mini } = scene;
  const nodes = scene.nodes ?? [];
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return canvas;
  g.imageSmoothingEnabled = false;
  const rnd = seededRandom(seed);

  for (let y = 0; y < H; y += 16) {
    for (let x = 0; x < W; x += 16) {
      drawTile(g, art, rnd() < 0.2 ? biome.tufts[Math.floor(rnd() * biome.tufts.length)] : biome.ground, x, y);
    }
  }

  const ponds: [number, number, number, number][] = biome.lake
    ? [[W * 0.5, H * 0.5, W * 0.18, H * 0.1], [W * 0.12, H * 0.12, 24, 12]]
    : [[W * 0.08, H * 0.14, 22, 12], [W * 0.9, H * 0.9, 30, 14]];
  if (mini) ponds.length = 1;
  const water = tilePattern(g, art, biome.water);
  for (const [x, y, rx, ry] of ponds) {
    g.fillStyle = "#0005";
    g.beginPath();
    g.ellipse(x, y + 2, rx + 3, ry + 3, 0, 0, Math.PI * 2);
    g.fill();
    if (water) g.fillStyle = water;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#ffffff55";
    g.beginPath();
    g.ellipse(x, y, Math.max(1, rx - 1), Math.max(1, ry - 1), 0, 0, Math.PI * 2);
    g.stroke();
  }

  if (path?.length) {
    const ground = tilePattern(g, art, biome.path);
    // Borda da trilha num canvas à parte, para a sombra não escurecer onde os círculos se sobrepõem.
    const edge = document.createElement("canvas");
    edge.width = W;
    edge.height = H;
    const eg = edge.getContext("2d");
    if (eg) {
      eg.fillStyle = "#000";
      for (const [x, y] of path) {
        eg.beginPath();
        eg.arc(x, y, 7.5, 0, Math.PI * 2);
        eg.fill();
      }
      g.globalAlpha = 0.22;
      g.drawImage(edge, 0, 0);
      g.globalAlpha = 1;
    }
    if (ground) g.fillStyle = ground;
    for (const [x, y] of path) {
      g.beginPath();
      g.arc(x, y, 6, 0, Math.PI * 2);
      g.fill();
    }
    for (const [x, y] of nodes) {
      g.fillStyle = "#0005";
      g.beginPath();
      g.ellipse(x, y + 2, 13, 7, 0, 0, Math.PI * 2);
      g.fill();
      if (ground) g.fillStyle = ground;
      g.beginPath();
      g.ellipse(x, y, 12, 6, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  const keep = [...(scene.keep ?? []), ...nodes.map(([x, y]) => [x, y - 4, 24] as const)];
  const free = (x: number, y: number, d: number) =>
    (!path || path.every(([px, py]) => Math.hypot(px - x, py - y) > d)) &&
    keep.every(([kx, ky, kr]) => Math.hypot(kx - x, ky - y) > kr + d * 0.6) &&
    ponds.every(([px, py, rx, ry]) => Math.hypot((px - x) / (rx + 8), (py - y) / (ry + 8)) > 1);
  const freeTall = (x: number, y: number, d: number, h: number) =>
    free(x, y, d) && (!h || (free(x, y - h / 2, d) && free(x, y - h + 8, d)));

  const items: { x: number; y: number; kind: DecoKind }[] = [];
  const tries = mini ? 40 : (W * H) / 260;
  for (let t = 0; t < tries; t += 1) {
    const x = rnd() * W;
    const y = rnd() * (H + 20);
    const k = rnd();
    const kind: DecoKind = k < 0.25 ? "big" : k < 0.6 ? "small" : k < 0.8 ? "bush1" : k < 0.92 ? "bush2" : "rock";
    const need = kind === "big" ? 26 : kind === "small" ? 14 : 10;
    const tall = kind === "big" ? 48 : kind === "small" ? 32 : 0;
    const spaced = items.every((it) => Math.hypot(it.x - x, it.y - y) > (kind === "big" || it.kind === "big" ? 34 : 16));
    if (spaced && freeTall(x, y - 4, need, tall)) items.push({ x, y, kind });
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) drawDeco(g, art, it.kind, it.x, it.y, it.kind === "big" || it.kind === "small" ? biome.trees : undefined);
  return canvas;
}

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  life: number;
  size: number;
  color: string;
  bounce: number;
  floor: number;
  sway: number;
  phase: number;
  age: number;
  leaf?: number;
};

/** Partículas com física simples: gravidade, arrasto, balanço e quique no chão. */
export class Particles {
  list: Particle[] = [];

  add(p: Partial<Particle> & { x: number; y: number }) {
    this.list.push({
      vx: 0,
      vy: 0,
      gravity: 0,
      drag: 1,
      life: 60,
      size: 2,
      color: "#fff",
      bounce: 0,
      floor: Number.POSITIVE_INFINITY,
      sway: 0,
      phase: Math.random() * 9,
      age: 0,
      ...p,
    });
  }

  step() {
    for (const p of this.list) {
      p.age += 1;
      p.vy += p.gravity;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.x += p.vx + (p.sway ? Math.sin(p.age * 0.08 + p.phase) * p.sway : 0);
      p.y += p.vy;
      if (p.y > p.floor) {
        p.y = p.floor;
        p.vy *= -p.bounce;
        p.vx *= 0.7;
      }
      p.life -= 1;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  draw(g: Ctx, art?: GameArt | null) {
    for (const p of this.list) {
      g.globalAlpha = Math.min(1, p.life / 20);
      if (p.leaf !== undefined && art) {
        g.drawImage(art.leaf, p.leaf * 8, 0, 8, 7, Math.round(p.x), Math.round(p.y), 8, 7);
      } else {
        g.fillStyle = p.color;
        g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    }
    g.globalAlpha = 1;
  }
}
