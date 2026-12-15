"use client";

import { useEffect, useRef } from "react";
import { SPRITE_ATTACK_ROW, type Biome } from "@/lib/graduation/journey-art";
import { drawSprite, paintWorld, Particles, prefersReducedMotion, type GameArt } from "./gameArt";

type Ctx = CanvasRenderingContext2D;

function useCanvasLoop(
  width: number,
  height: number,
  setup: (g: Ctx) => ((now: number) => void) | void,
  deps: unknown[],
) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    canvas.width = width;
    canvas.height = height;
    g.imageSmoothingEnabled = false;
    const frame = setup(g);
    if (!frame) return;
    let id = 0;
    const loop = (now: number) => {
      frame(now);
      if (!prefersReducedMotion()) id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

/** Paisagem do cartão de cada mundo: o chão da faixa com o aluno no meio. */
export function WorldScenery({ art, biome, seed, belt }: { art: GameArt; biome: Biome; seed: number; belt: string }) {
  const ref = useCanvasLoop(
    128,
    48,
    (g) => {
      g.drawImage(paintWorld(art, biome, seed, { width: 128, height: 48, keep: [[64, 38, 12]], mini: true }), 0, 0);
      g.fillStyle = "#0006";
      g.beginPath();
      g.ellipse(64, 42, 5, 2, 0, 0, Math.PI * 2);
      g.fill();
      drawSprite(g, art.hero, "down", 0, 64, 43);
      g.fillStyle = belt;
      g.fillRect(0, 46, 128, 2);
      if (biome.night) {
        g.fillStyle = "#0a0e3a66";
        g.fillRect(0, 0, 128, 48);
      }
    },
    [art, biome, seed, belt],
  );
  return <canvas ref={ref} aria-hidden="true" className="block aspect-[128/48] h-auto w-full [image-rendering:pixelated]" />;
}

/** Abertura: aluno pulando e o Mestre esperando no bosque. */
export function TitleScene({ art, biome }: { art: GameArt; biome: Biome }) {
  const ref = useCanvasLoop(
    120,
    56,
    (g) => {
      const bg = paintWorld(art, biome, 7, { width: 120, height: 56, keep: [[46, 44, 14], [76, 44, 14], [61, 40, 14]], mini: true });
      const hero = { z: 0, vz: 0 };
      let next = performance.now() + 900;
      return (now) => {
        g.drawImage(bg, 0, 0);
        if (now > next && !prefersReducedMotion()) {
          hero.vz = 2.6;
          next = now + 1800;
        }
        hero.z += hero.vz;
        hero.vz -= 0.16;
        if (hero.z < 0) {
          hero.z = 0;
          hero.vz = 0;
        }
        g.fillStyle = "#0006";
        for (const x of [46, 76]) {
          g.beginPath();
          g.ellipse(x, 48, 5, 2, 0, 0, Math.PI * 2);
          g.fill();
        }
        drawSprite(g, art.hero, "right", hero.z > 0 ? SPRITE_ATTACK_ROW : Math.floor(now / 400) % 2, 46, 49 - hero.z);
        drawSprite(g, art.master, "left", 0, 76, 49);
      };
    },
    [art, biome],
  );
  return <canvas ref={ref} aria-hidden="true" className="mx-auto block aspect-[120/56] h-auto w-[min(360px,80vw)] [image-rendering:pixelated]" />;
}

function paintDojo(g: Ctx, art: GameArt, width: number, height: number, wallRows: number) {
  for (let y = 0; y < height; y += 16) {
    for (let x = 0; x < width; x += 16) {
      const wall = y < wallRows * 16;
      g.drawImage(art.interior, wall ? 176 + ((x / 16) % 4) * 16 : 16 * (1 + ((x / 16) % 4)), wall ? 192 : 16, 16, 16, x, y, 16, 16);
    }
  }
  g.fillStyle = "#0004";
  g.fillRect(0, wallRows * 16 - 2, width, 2);
}

/** Tela de estudo sem vídeo cadastrado: o aluno treinando no dojang. */
export function DojoScene({ art }: { art: GameArt }) {
  const ref = useCanvasLoop(
    128,
    72,
    (g) => {
      const particles = new Particles();
      let lastHit = 0;
      return (now) => {
        paintDojo(g, art, 128, 72, 3);
        const phase = Math.floor(now / 450) % 4;
        const kick = phase === 1 || phase === 2;
        if (kick && now - lastHit > 1200) {
          lastHit = now;
          for (let k = 0; k < 6; k += 1) {
            particles.add({ x: 80, y: 50, vx: 1 + Math.random(), vy: -1 + Math.random() * 1.5, gravity: 0.05, life: 20 });
          }
        }
        g.fillStyle = "#0005";
        g.beginPath();
        g.ellipse(60, 66, 10, 3, 0, 0, Math.PI * 2);
        g.fill();
        drawSprite(g, art.hero, "right", kick ? SPRITE_ATTACK_ROW : 0, 60, 67, 2.4, 2.4);
        particles.step();
        particles.draw(g);
      };
    },
    [art],
  );
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 size-full [image-rendering:pixelated]" />;
}

/** Chefe final: aluno e Mestre trocando golpes no dojang. */
export function DuelScene({ art }: { art: GameArt }) {
  const ref = useCanvasLoop(
    128,
    64,
    (g) => (now) => {
      paintDojo(g, art, 128, 64, 2);
      const beat = Math.floor(now / 500) % 3;
      for (const x of [40, 88]) {
        g.fillStyle = "#0005";
        g.beginPath();
        g.ellipse(x, 57, 9, 3, 0, 0, Math.PI * 2);
        g.fill();
      }
      drawSprite(g, art.hero, "right", beat === 1 ? SPRITE_ATTACK_ROW : 0, 40, 58, 2, 2);
      drawSprite(g, art.master, "left", beat === 2 ? SPRITE_ATTACK_ROW : 0, 88, 58, 2, 2);
    },
    [art],
  );
  return <canvas ref={ref} aria-hidden="true" className="mx-auto my-3 block aspect-[2/1] h-auto w-[min(320px,80%)] [image-rendering:pixelated]" />;
}
