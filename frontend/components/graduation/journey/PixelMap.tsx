"use client";

import { useEffect, useMemo, useRef } from "react";
import { buildMapLayout, buildMapPath } from "@/lib/graduation/journey";
import type { Biome, SpriteDir } from "@/lib/graduation/journey-art";
import { SPRITE_ATTACK_ROW } from "@/lib/graduation/journey-art";
import { drawDeco, drawSprite, paintWorld, Particles, prefersReducedMotion, type GameArt } from "./gameArt";
import { sfx } from "./gameSound";

export type MapStop = { key: string; label: string; ariaLabel: string; done: boolean; boss?: boolean };

type PixelMapProps = {
  art: GameArt;
  biome: Biome;
  seed: number;
  stops: MapStop[];
  current: number;
  narrow: boolean;
  /** Cor da bandeira das fases concluídas (a faixa do mundo). */
  flag: string;
  /** Fase recém-concluída: faíscas e a trilha acendendo até a próxima. */
  justCleared: number | null;
  onSelect: (index: number) => void;
};

const STEP_MS = 1000 / 60;

/**
 * Mapa de fases com ladrilhos do pack. O canvas desenha cenário, fases, o aluno e o clima;
 * as paradas são botões de verdade por cima (teclado, leitor de tela e toque).
 */
export function PixelMap({ art, biome, seed, stops, current, narrow, flag, justCleared, onSelect }: PixelMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layout = useMemo(() => buildMapLayout(stops.length, narrow), [stops.length, narrow]);
  const path = useMemo(() => buildMapPath(layout.nodes), [layout]);
  const background = useMemo(
    () => (typeof document === "undefined" ? null : paintWorld(art, biome, seed, { width: layout.width, height: layout.height, nodes: layout.nodes, path })),
    [art, biome, seed, layout, path],
  );
  const pointOf = useMemo(() => {
    return layout.nodes.map(([nx, ny]) => {
      let best = 0;
      let distance = Number.POSITIVE_INFINITY;
      path.forEach(([x, y], k) => {
        const d = Math.hypot(x - nx, y - ny);
        if (d < distance) {
          distance = d;
          best = k;
        }
      });
      return best;
    });
  }, [layout, path]);

  /** Estado do aluno fora do React: sobrevive às trocas de fase sem reiniciar a animação. */
  const hero = useRef({ s: -1, v: 0, dir: "down" as SpriteDir, z: 0, vz: 0, squash: 0, stepAcc: 0, frame: 0 });
  const targetRef = useRef(0);
  const stopsRef = useRef(stops);
  useEffect(() => {
    targetRef.current = pointOf[Math.min(current, pointOf.length - 1)] ?? 0;
    stopsRef.current = stops;
  }, [current, pointOf, stops]);

  useEffect(() => {
    // Mapa novo (tamanho da tela ou número de fases): o aluno recomeça no ponto escolhido.
    hero.current.s = -1;
  }, [layout]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g || !background) return;
    g.imageSmoothingEnabled = false;
    const reduce = prefersReducedMotion();
    const W = layout.width;
    const H = layout.height;
    const last = layout.nodes.length - 1;
    const particles = new Particles();
    const h = hero.current;
    if (h.s < 0) h.s = justCleared !== null ? pointOf[justCleared] ?? targetRef.current : targetRef.current;
    const fireflies: { x: number; y: number; a: number }[] = [];
    const clouds = [0, 1, 2].map((i) => ({ x: (i * W) / 2.2, y: 20 + (i * H) / 3.3, v: 0.05 + i * 0.02 }));
    const sweepStart = justCleared !== null && !reduce ? performance.now() : 0;
    const sweepFrom = justCleared !== null ? pointOf[justCleared] ?? 0 : 0;

    if (justCleared !== null && !reduce) {
      const [cx, cy] = layout.nodes[justCleared] ?? [0, 0];
      for (let k = 0; k < 34; k += 1) {
        const a = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 2.2;
        particles.add({
          x: cx,
          y: cy - 6,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed - 2.2,
          gravity: 0.12,
          drag: 0.985,
          life: 70 + Math.random() * 30,
          color: k % 3 ? "#ffcc3a" : "#fff",
          floor: cy + 6,
          bounce: 0.45,
        });
      }
    }

    function weather() {
      if (reduce) return;
      const r = Math.random();
      switch (biome.weather) {
        case "snow":
          if (r < 0.5) particles.add({ x: Math.random() * W, y: -4, vx: -0.1, vy: 0.25 + Math.random() * 0.25, sway: 0.3, life: H * 3, size: Math.random() < 0.3 ? 2 : 1 });
          break;
        case "leaf":
          if (r < 0.06) particles.add({ x: Math.random() * W, y: -6, vx: 0.25, vy: 0.35, sway: 0.6, life: H * 2.2, leaf: Math.floor(Math.random() * 9) });
          break;
        case "ember":
          if (r < 0.25) particles.add({ x: Math.random() * W, y: H + 2, vy: -0.35 - Math.random() * 0.4, sway: 0.25, life: H * 1.6, color: Math.random() < 0.5 ? "#ff8a2a" : "#ffcc3a", size: 1 });
          break;
        case "dust":
          if (r < 0.08) particles.add({ x: -2, y: Math.random() * H, vx: 0.5 + Math.random() * 0.3, sway: 0.2, life: W * 1.4, color: "#ffffff88", size: 1 });
          break;
        case "firefly":
          if (fireflies.length < 14) fireflies.push({ x: Math.random() * W, y: Math.random() * H, a: Math.random() * 9 });
          break;
      }
    }

    function update() {
      const target = targetRef.current;
      const dist = target - h.s;
      if (dist !== 0) {
        // Acelera, limita a velocidade e freia perto da fase.
        const dirS = Math.sign(dist);
        const brake = Math.min(1, Math.abs(dist) / 18);
        h.v = Math.max(-1.7, Math.min(1.7, h.v + dirS * 0.09)) * (0.6 + 0.4 * brake);
        if (reduce) h.s = target;
        else h.s += h.v;
        if (Math.sign(target - h.s) !== dirS || Math.abs(target - h.s) < 0.5) {
          h.s = target;
          h.v = 0;
          if (!reduce) {
            h.vz = 2.3;
            sfx.jump();
          }
        }
        const i = Math.round(h.s);
        const a = path[Math.max(0, i - 2)];
        const b = path[Math.min(path.length - 1, i + 2)];
        const dx = (b[0] - a[0]) * dirS;
        const dy = (b[1] - a[1]) * dirS;
        h.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
        h.stepAcc += Math.abs(h.v);
        if (h.stepAcc > 7) {
          h.stepAcc = 0;
          h.frame = (h.frame + 1) % 4;
          sfx.step();
          const p = path[Math.round(h.s)];
          particles.add({ x: p[0] - 1, y: p[1] - 1, vx: -h.v * 0.2, vy: -0.2, gravity: 0.02, life: 18, color: "#0004" });
        }
      } else if (!h.vz && !h.z) {
        h.frame = 0;
      }
      // Pulo com gravidade; no pouso, amassa e solta poeira.
      if (h.vz || h.z > 0) {
        h.z += h.vz;
        h.vz -= 0.16;
        if (h.z <= 0) {
          h.z = 0;
          h.vz = 0;
          h.squash = 1;
          sfx.land();
          const p = path[Math.round(h.s)];
          for (let k = 0; k < 8; k += 1) {
            particles.add({ x: p[0], y: p[1], vx: (k - 3.5) * 0.35, vy: -0.4 - Math.random() * 0.4, gravity: 0.05, drag: 0.95, life: 22, color: "#ffffffaa" });
          }
        }
      }
      h.squash *= 0.82;
      for (const cloud of clouds) {
        cloud.x += cloud.v;
        if (cloud.x > W + 40) cloud.x = -90;
      }
      for (const f of fireflies) {
        f.a += 0.03;
        f.x += Math.cos(f.a * 1.3) * 0.25;
        f.y += Math.sin(f.a) * 0.2;
      }
      weather();
      particles.step();
    }

    let previous = performance.now();
    let acc = 0;
    let frameId = 0;
    const draw = (now: number) => {
      acc += Math.min(100, now - previous);
      previous = now;
      while (acc >= STEP_MS) {
        update();
        acc -= STEP_MS;
      }
      const t = now / 1000;
      const list = stopsRef.current;
      const doneCount = list.filter((s) => !s.boss && s.done).length;
      const phaseCount = list.filter((s) => !s.boss).length;
      g.drawImage(background!, 0, 0);

      // Trilha acesa até a fase seguinte à última concluída.
      let lastDone = -1;
      list.forEach((s, i) => {
        if (!s.boss && s.done) lastDone = Math.max(lastDone, i);
      });
      if (lastDone >= 0) {
        const litTo = pointOf[Math.min(lastDone + 1, last)];
        const sweep = sweepStart ? Math.min(1, (now - sweepStart) / 1400) : 1;
        const upTo = sweepStart ? sweepFrom + (litTo - sweepFrom) * sweep : litTo;
        for (let k = 0; k < upTo && k < path.length; k += 4) {
          const [x, y] = path[k];
          g.fillStyle = (Math.floor(t * 8) - k / 4) % 10 < 2 && !reduce ? "#fff" : "#ffe58a";
          g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
        }
      }

      layout.nodes.forEach(([x, y], i) => {
        const stop = list[i];
        if (!stop) return;
        const on = pointOf[i] === targetRef.current;
        if (stop.boss) {
          const open = phaseCount > 0 && doneCount >= phaseCount;
          if (!open) g.filter = "grayscale(.7) brightness(.8)";
          drawDeco(g, art, "dojang", x, y + 6);
          g.filter = "none";
          const strike = open && !reduce && Math.floor(t * 1.5) % 3 === 2;
          drawSprite(g, art.master, "left", strike ? SPRITE_ATTACK_ROW : 0, x + 22, y + 6);
          g.fillStyle = "#000";
          g.fillRect(x - 20, y + 9, 40, 4);
          g.fillStyle = open ? "#ffcc3a" : "#c77dff";
          g.fillRect(x - 19, y + 10, phaseCount ? (38 * doneCount) / phaseCount : 0, 2);
          if (open && !reduce && Math.random() < 0.2) {
            particles.add({ x: x - 24 + Math.random() * 48, y: y - 50 + Math.random() * 50, vy: -0.3, life: 30, color: "#ffcc3a", size: 1 });
          }
          if (on) {
            g.strokeStyle = Math.floor(t * 4) % 2 ? "#fff" : "#ffcc3a";
            g.strokeRect(x - 33.5, y - 75.5, 67, 83);
          }
          return;
        }
        const bob = on && !reduce ? Math.round(Math.sin(t * 5)) : 0;
        g.fillStyle = stop.done ? "#ffcc3a" : "#d8413a";
        g.fillRect(x - 7, y - 5 + bob, 14, 9);
        g.fillStyle = stop.done ? "#fff3a0" : "#ff7a6a";
        g.fillRect(x - 7, y - 5 + bob, 14, 2);
        g.fillStyle = "#14101e";
        g.fillRect(x - 8, y - 6 + bob, 16, 1);
        g.fillRect(x - 8, y + 4 + bob, 16, 1);
        g.fillRect(x - 8, y - 5 + bob, 1, 9);
        g.fillRect(x + 7, y - 5 + bob, 1, 9);
        g.fillStyle = stop.done ? "#14101e" : "#fff";
        g.font = '8px "Press Start 2P", monospace';
        g.textAlign = "center";
        g.fillText(String(i + 1), x, y + 3 + bob);
        if (stop.done) {
          g.fillStyle = "#14101e";
          g.fillRect(x + 8, y - 18, 1, 14);
          const wave = reduce ? 0 : Math.sin(t * 6 + i) > 0 ? 1 : 0;
          g.fillStyle = flag;
          g.fillRect(x + 9, y - 18 + wave, 7, 4);
          g.fillStyle = "#0005";
          g.fillRect(x + 9, y - 15 + wave, 7, 1);
        }
        if (on) {
          g.strokeStyle = Math.floor(t * 4) % 2 ? "#fff" : "#ffcc3a";
          g.lineWidth = 1;
          g.strokeRect(x - 10.5, y - 8.5 + bob, 21, 16);
        }
      });

      // Aluno com sombra que encolhe no ar e corpo que amassa no pouso.
      const p = path[Math.round(h.s)] ?? path[0];
      if (p) {
        const shadow = 1 - Math.min(0.5, h.z / 30);
        g.fillStyle = "#0006";
        g.beginPath();
        g.ellipse(p[0], p[1] - 1, 5 * shadow, 2 * shadow, 0, 0, Math.PI * 2);
        g.fill();
        const squash = h.squash * 0.35;
        const stretch = h.vz > 0 ? 0.15 : 0;
        drawSprite(g, art.hero, h.dir, h.frame, p[0], p[1] - 1 - h.z, 1 + squash - stretch * 0.5, 1 - squash + stretch);
      }
      particles.draw(g, art);
      if (biome.weather === "firefly") {
        for (const f of fireflies) {
          g.fillStyle = Math.sin(f.a * 3) > 0 ? "#e8ff7a" : "#e8ff7a55";
          g.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
        }
      }
      if (!reduce) {
        g.globalAlpha = 0.14;
        for (const cloud of clouds) g.drawImage(art.cloud, 0, 0, 80, 36, Math.round(cloud.x), Math.round(cloud.y), 80, 36);
        g.globalAlpha = 1;
      }
      if (biome.night) {
        g.fillStyle = "#0a0e3a66";
        g.fillRect(0, 0, W, H);
      }
      frameId = requestAnimationFrame(draw);
    };
    frameId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frameId);
  }, [art, background, biome, flag, justCleared, layout, path, pointOf]);

  return (
    <div className="px-box relative w-full overflow-hidden leading-none">
      <canvas
        ref={canvasRef}
        width={layout.width}
        height={layout.height}
        aria-hidden="true"
        className="block h-auto w-full [image-rendering:pixelated]"
      />
      {stops.map((stop, index) => {
        const [x, y] = layout.nodes[index];
        const selected = index === current;
        return (
          <div key={stop.key}>
            <button
              type="button"
              className={`px-mapnode ${stop.boss ? "px-mapnode--boss" : ""}`}
              style={{ left: `${(x / layout.width) * 100}%`, top: `${((y - (stop.boss ? 30 : 2)) / layout.height) * 100}%` }}
              aria-label={stop.ariaLabel}
              aria-current={selected ? "location" : undefined}
              onClick={() => onSelect(index)}
            />
            <span
              className="px-maplabel"
              data-done={stop.done || undefined}
              data-on={selected || undefined}
              data-boss={stop.boss || undefined}
              style={{ left: `${(x / layout.width) * 100}%`, top: `${((y + (stop.boss ? 9 : 9)) / layout.height) * 100}%` }}
              aria-hidden="true"
            >
              {stop.boss ? stop.label : `${index + 1} · ${stop.label}`}
            </span>
          </div>
        );
      })}
    </div>
  );
}
