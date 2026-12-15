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
const { categoryArt, buildCardCatalog, blockProgress } = loadModule("./study-cards.ts");
const { buildStudyPool } = loadModule("./study-pool.ts");
const { createBlockSession, answerBlockExercise, isRequeueId } = loadModule("./study-block.ts");
const { buildInitialGraduationCurriculum } = loadModule("./seed-server.ts");

const ICONS = ["kick", "shield", "form", "fist", "hand"];
const TONES = ["blue", "amber", "green", "violet", "rose"];
const cat = (name) => ({ id: name, slug: name, name, description: "", order: 0, visible: true, cumulative: true });

test("categoryArt escolhe o icone pela palavra-chave, sem acento e sem caixa", () => {
  assert.equal(categoryArt(cat("Bal Ki Sul"), 0).icon, "kick");
  assert.equal(categoryArt(cat("Tchagui"), 0).icon, "kick");
  assert.equal(categoryArt(cat("Makki"), 0).icon, "shield");
  assert.equal(categoryArt(cat("Poomsae"), 0).icon, "form");
  assert.equal(categoryArt(cat("Kibon Donjak"), 0).icon, "fist");
  assert.equal(categoryArt(cat("Hansonnal"), 0).icon, "hand");
  assert.equal(categoryArt(cat("Defesa"), 0).icon, "shield");
  assert.equal(categoryArt(cat("Técnicas de Mão"), 0).icon, "hand");
  assert.equal(categoryArt(cat("Bal Ki Sul"), 3).tone, "violet");
});

test("categoryArt sem palavra-chave cicla tom e icone por posicao", () => {
  const art = categoryArt(cat("Teoria"), 2);
  assert.equal(art.tone, "green");
  assert.ok(ICONS.includes(art.icon));
  const icons = new Set(TONES.map((_, i) => categoryArt(cat("Teoria"), i).icon));
  assert.equal(icons.size, 5);
  assert.equal(categoryArt(cat("Teoria"), 7).tone, "green");
});

test("buildCardCatalog cobre todo item do pool com arte e fallback de icone", () => {
  const curriculum = buildInitialGraduationCurriculum();
  const pool = buildStudyPool(curriculum, "amarela");
  assert.ok(pool.length > 0);
  const catalog = buildCardCatalog(curriculum, "amarela");
  assert.equal(catalog.size, pool.length);
  const kinds = new Set();
  for (const entry of pool) {
    const info = catalog.get(entry.item.id);
    assert.ok(info, entry.item.title);
    assert.equal(info.title, entry.item.title);
    assert.equal(info.categoryId, entry.category.id);
    assert.equal(info.beltName, entry.originBelt.name);
    assert.equal(info.beltColor, entry.originBelt.beltColor);
    assert.equal(info.fallbackArt.kind, "icon");
    kinds.add(info.art.kind);
    if (entry.item.imageUrl) assert.equal(info.art.kind, "image");
    else if (entry.item.videoId) {
      assert.equal(info.art.kind, "video");
      assert.equal(info.videoId, entry.item.videoId);
    } else assert.equal(info.art.kind, "icon");
  }
  assert.ok(kinds.size >= 1);
});

test("buildCardCatalog: a mesma categoria tem o mesmo tom em faixas diferentes", () => {
  const curriculum = buildInitialGraduationCurriculum();
  const artByCategory = (beltSlug) => {
    const map = new Map();
    for (const info of buildCardCatalog(curriculum, beltSlug).values()) map.set(info.categoryId, info.fallbackArt);
    return map;
  };
  const first = artByCategory("amarela");
  const second = artByCategory("azul");
  let shared = 0;
  for (const [categoryId, art] of first) {
    const other = second.get(categoryId);
    if (!other) continue;
    shared += 1;
    assert.deepEqual(other, art, categoryId);
    const index = curriculum.categories.findIndex((c) => c.id === categoryId);
    assert.equal(art.tone, TONES[index % TONES.length]);
  }
  assert.ok(shared >= 1);
});

test("buildCardCatalog: imagem vence video, video vence icone", () => {
  const curriculum = buildInitialGraduationCurriculum();
  const base = curriculum.items.find((i) => i.beltSlug === "amarela" && !i.archivedAt);
  const mk = (extra) => ({
    ...curriculum,
    items: curriculum.items.map((i) => (i.id === base.id ? { ...i, videoId: null, imageUrl: null, ...extra } : i)),
  });
  const get = (c) => buildCardCatalog(c, "amarela").get(base.id);
  assert.equal(get(mk({ imageUrl: "/a.png", imageAlt: "A", videoId: "vid" })).art.kind, "image");
  assert.equal(get(mk({ imageUrl: "/a.png", imageAlt: "A" })).art.alt, "A");
  assert.equal(get(mk({ videoId: "vid" })).art.kind, "video");
  assert.equal(get(mk({})).art.kind, "icon");
});

const ex = (id) => ({ id, format: "choice", categoryId: "c", items: [] });
const ans = (exerciseId, correct) => ({ exerciseId, format: "choice", categoryId: "c", items: [], correct, responseMs: 1 });

test("isRequeueId reconhece ids de refazer", () => {
  assert.equal(isRequeueId("x#r1"), true);
  assert.equal(isRequeueId("x"), false);
});

test("blockProgress nunca diminui e o total nunca cresce", () => {
  let session = createBlockSession([ex("a"), ex("b"), ex("c")]);
  const seen = [blockProgress(session)];
  const step = (correct) => {
    const current = session.queue[session.position];
    session = answerBlockExercise(session, ans(current.id, correct));
    seen.push(blockProgress(session));
  };
  step(false); // a errado, entra a#r1
  step(true); // b
  step(true); // c
  step(true); // a#r1
  assert.deepEqual(seen.map((p) => p.cleared), [0, 0, 1, 2, 3]);
  assert.ok(seen.every((p) => p.total === 3));
  assert.equal(seen.at(-1).ratio, 1);
  assert.equal(seen[0].ratio, 0);
});

test("blockProgress com refazer errado de novo continua monotono", () => {
  let session = createBlockSession([ex("a"), ex("b")]);
  const cleared = [];
  for (const correct of [false, true, false, true]) {
    const current = session.queue[session.position];
    session = answerBlockExercise(session, ans(current.id, correct));
    const p = blockProgress(session);
    assert.equal(p.total, 2);
    cleared.push(p.cleared);
  }
  for (let i = 1; i < cleared.length; i += 1) assert.ok(cleared[i] >= cleared[i - 1]);
  assert.equal(cleared.at(-1), 2);
});
