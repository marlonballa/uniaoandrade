import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const frontendDirectory = path.resolve(testDirectory, "../..");
const originalCwd = process.cwd();
let changedCwd = false;

if (!fs.existsSync(path.join(originalCwd, "content", "blog")) && fs.existsSync(path.join(frontendDirectory, "content", "blog"))) {
  process.chdir(frontendDirectory);
  changedCwd = true;
}

after(() => {
  if (changedCwd) {
    process.chdir(originalCwd);
  }
});

const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function resolveGraduationAliases(request, parent, isMain, options) {
  if (request.startsWith("@/lib/graduation/")) {
    const file = request.slice("@/lib/graduation/".length);
    return path.join(testDirectory, file.endsWith(".ts") ? file : `${file}.ts`);
  }
  if (request === "@/lib/blog") {
    return path.resolve(testDirectory, "../blog.ts");
  }

  return resolveFilename.call(this, request, parent, isMain, options);
};

Module._extensions[".ts"] = (loadedModule, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });

  loadedModule._compile(compiled.outputText, filename);
};

const loadModule = Module.createRequire(import.meta.url);
const { buildJourneyPhases, buildPhaseSteps, buildMapLayout, buildMapPath, phaseStars, RECALL_COUNT } = loadModule("./journey.ts");
const { BIOMES, biomeKeyForBelt, biomeForBelt } = loadModule("./journey-art.ts");
const { buildInitialGraduationCurriculum } = loadModule("./seed-server.ts");

const view = (title, i) => ({ item: { id: `i${i}`, title }, originBelt: {}, isNewInTargetBelt: true, sequenceNumber: i + 1 });

test("fases saem das categorias cadastradas, na ordem, sem categoria vazia", () => {
  const curriculum = buildInitialGraduationCurriculum();
  const belt = [...curriculum.belts].sort((a, b) => a.order - b.order)[0];
  const phases = buildJourneyPhases(curriculum, belt.slug);
  assert.ok(phases.length > 0);
  for (const phase of phases) assert.ok(phase.items.length > 0);
  const orders = phases.map((phase) => phase.category.order);
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b));
});

test("desafio relampago entra a cada 3 movimentos com 3 opcoes distintas", () => {
  const items = ["A", "B", "C", "D", "E", "F", "G"].map(view);
  const steps = buildPhaseSteps(items, 1);
  const kinds = steps.map((step) => step.kind);
  assert.deepEqual(kinds, ["item", "item", "item", "challenge", "item", "item", "item", "challenge", "item", "recall", "recall", "recall"]);
  for (const step of steps.filter((s) => s.kind === "challenge")) {
    assert.equal(step.options.length, 3);
    assert.equal(new Set(step.options.map((o) => o.item.title)).size, 3);
    assert.ok(step.options.includes(step.answer));
  }
});

test("fase com ate 3 movimentos nao tem desafio relampago", () => {
  const steps = buildPhaseSteps(["A", "B", "C"].map(view), 1);
  assert.ok(steps.every((step) => step.kind !== "challenge"));
});

test("fase fecha com blocos ? de itens distintos da propria fase", () => {
  const items = ["A", "B", "C", "D", "E"].map(view);
  const recall = buildPhaseSteps(items, 3).filter((s) => s.kind === "recall");
  assert.equal(recall.length, RECALL_COUNT);
  assert.equal(new Set(recall.map((s) => s.view.item.id)).size, RECALL_COUNT);
  assert.ok(recall.every((s) => items.includes(s.view)));
  assert.equal(buildPhaseSteps(["A", "B"].map(view), 1).filter((s) => s.kind === "recall").length, 2);
  assert.equal(buildPhaseSteps(["A"].map(view), 1).filter((s) => s.kind === "recall").length, 0);
});

test("estrelas pelos acertos no relampago", () => {
  assert.equal(phaseStars(0, 0), 3);
  assert.equal(phaseStars(2, 2), 3);
  assert.equal(phaseStars(2, 3), 2);
  assert.equal(phaseStars(1, 3), 1);
});

test("todo mundo tem bioma, inclusive faixas de duas cores", () => {
  for (const color of ["white", "yellow", "yellow-green", "green", "green-blue", "blue", "blue-red", "red", "red-black", "black"]) {
    const biome = biomeForBelt(color);
    assert.ok(biome.name && biome.ground && biome.path, color);
  }
  assert.equal(biomeKeyForBelt("yellow-green"), "yellow");
  const names = ["white", "yellow", "yellow-green", "green", "green-blue", "blue", "blue-red", "red", "red-black", "black"].map((c) => biomeForBelt(c).name);
  assert.equal(new Set(names).size, names.length, "mundos com o mesmo nome");
  assert.equal(biomeForBelt("red-black").night, true);
  assert.equal(biomeForBelt("yellow-green").ground, BIOMES.yellow.ground);
  assert.equal(biomeKeyForBelt("desconhecida"), "green");
  for (const biome of Object.values(BIOMES)) {
    for (const [c, r] of [biome.ground, biome.path, biome.water, ...biome.tufts]) {
      assert.ok(c >= 0 && c < 22 && r >= 0 && r < 26, `ladrilho fora do arquivo em ${biome.name}`);
    }
  }
});

test("mapa cresce com o numero de fases e o caminho liga todas as paradas", () => {
  const small = buildMapLayout(6, false);
  const big = buildMapLayout(14, false);
  assert.equal(small.nodes.length, 6);
  assert.ok(big.height > small.height);
  for (const [x, y] of big.nodes) {
    assert.ok(x > 0 && x < big.width && y > 0 && y < big.height);
  }
  const path = buildMapPath(big.nodes);
  assert.deepEqual(path.at(-1).slice(0, 2), big.nodes.at(-1));
  assert.equal(path.at(-1)[2], big.nodes.length - 1);
});

test("varredura de sementes: fase e mapa sao reproduziveis e validos", () => {
  const items = ["A", "B", "C", "D", "E", "F", "G", "H"].map(view);
  for (let seed = 1; seed <= 200; seed += 1) {
    const first = buildPhaseSteps(items, seed);
    assert.deepEqual(buildPhaseSteps(items, seed), first, `semente ${seed} nao reproduz`);
    assert.equal(first.filter((s) => s.kind === "item").length, items.length);
    assert.equal(first.filter((s) => s.kind === "recall").length, RECALL_COUNT);
    for (const step of first.filter((s) => s.kind === "challenge")) {
      const ids = step.options.map((o) => o.item.id);
      assert.equal(new Set(ids).size, ids.length, `semente ${seed} repete opcao`);
      assert.ok(ids.includes(step.answer.item.id), `semente ${seed} sem a resposta`);
    }
  }
  for (const narrow of [true, false]) {
    for (let stops = 1; stops <= 40; stops += 1) {
      const { width, height, nodes } = buildMapLayout(stops, narrow);
      assert.equal(nodes.length, stops);
      for (const [x, y] of nodes) {
        assert.ok(x >= 0 && x <= width && y >= 0 && y <= height, `parada fora do mapa (${stops}, ${narrow})`);
      }
      const keys = new Set(nodes.map(([x, y]) => `${x},${y}`));
      assert.equal(keys.size, stops, `paradas sobrepostas (${stops}, ${narrow})`);
    }
  }
});
