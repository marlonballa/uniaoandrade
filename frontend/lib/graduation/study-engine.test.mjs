import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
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
    },
  });

  loadedModule._compile(compiled.outputText, filename);
};

const loadModule = Module.createRequire(import.meta.url);
const { createRng, shuffle, randomSeed } = loadModule("./study-random.ts");
const { buildStudyPool, itemMedia } = loadModule("./study-pool.ts");
const { STUDY_STANDARD_MS, BLOCK_SIZE, TEST_SIZE, TEST_MIN_POOL } = loadModule("./study-types.ts");

export function makeCurriculum() {
  const belts = [
    { slug: "branca", name: "Branca", grade: "10º e 9º gub", beltColor: "white", order: 0, isCustomDan: false },
    { slug: "amarela", name: "Amarela", grade: "8º gub", beltColor: "yellow", order: 1, isCustomDan: false },
    { slug: "verde", name: "Verde", grade: "6º gub", beltColor: "green", order: 2, isCustomDan: false },
  ];
  const categories = [
    { id: "cat-kibon", slug: "kibon-donjak", name: "Kibon Donjak", description: "", order: 0, visible: true, cumulative: true },
    { id: "cat-fisico", slug: "fisico", name: "Fisico", description: "", order: 1, visible: true, cumulative: false },
    { id: "cat-oculta", slug: "oculta", name: "Oculta", description: "", order: 2, visible: false, cumulative: true },
  ];
  let n = 0;
  const mk = (categoryId, beltSlug, title, extra = {}) => ({
    id: `item-${++n}`,
    categoryId,
    beltSlug,
    title,
    subtitle: "",
    notes: "",
    videoId: null,
    videoTitle: null,
    imageUrl: null,
    imageAlt: null,
    order: n,
    archivedAt: null,
    originalOrder: null,
    ...extra,
  });
  const items = [
    mk("cat-kibon", "branca", "Ap Chagi", { subtitle: "Chute frontal", videoId: "vid-apchagi", imageUrl: "/img/ap.png", imageAlt: "Ap Chagi" }),
    mk("cat-kibon", "branca", "Dollyo Chagi", { subtitle: "Chute circular", videoId: "vid-dollyo" }),
    mk("cat-kibon", "branca", "Yop Chagi", { subtitle: "Chute lateral", imageUrl: "/img/yop.png" }),
    mk("cat-kibon", "branca", "Momtong Makgi", { subtitle: "Defesa de tronco", videoId: "vid-momtong" }),
    mk("cat-kibon", "branca", "Arae Makgi", { subtitle: "Defesa baixa" }),
    mk("cat-kibon", "verde", "Naeryo Chagi", { subtitle: "Chute descendente", videoId: "vid-naeryo" }),
    mk("cat-kibon", "verde", "Bandae Dollyo", { subtitle: "Chute circular reverso", imageUrl: "/img/bandae.png", imageAlt: "Bandae" }),
    mk("cat-kibon", "verde", "Dwit Chagi", { subtitle: "Chute para tras" }),
    mk("cat-kibon", "verde", "Ap Chagi", { subtitle: "Chute frontal avancado" }),
    mk("cat-fisico", "amarela", "Flexao", { videoId: "vid-flexao" }),
    mk("cat-fisico", "amarela", "Abdominal"),
    mk("cat-fisico", "verde", "Prancha"),
    mk("cat-fisico", "verde", "Agachamento"),
    mk("cat-oculta", "branca", "Item escondido"),
    mk("cat-kibon", "branca", "Item arquivado", { subtitle: "Arquivado", archivedAt: "2026-01-01T00:00:00.000Z" }),
  ];
  return { schemaVersion: 1, belts, categories, items };
}

test("createRng e deterministico e shuffle nao muta a entrada", () => {
  const a = createRng(42);
  const b = createRng(42);
  const first = Array.from({ length: 5 }, () => a());
  assert.deepEqual(first, Array.from({ length: 5 }, () => b()));
  assert.ok(first.every((v) => v >= 0 && v < 1));

  const input = [1, 2, 3, 4, 5];
  const out = shuffle(input, createRng(1));
  assert.deepEqual(input, [1, 2, 3, 4, 5]);
  assert.deepEqual([...out].sort(), [1, 2, 3, 4, 5]);
  assert.equal(typeof randomSeed(), "number");
});

test("constantes de estudo seguem o plano", () => {
  assert.equal(BLOCK_SIZE, 10);
  assert.equal(TEST_SIZE, 20);
  assert.equal(TEST_MIN_POOL, 3);
  assert.deepEqual(STUDY_STANDARD_MS, {
    choice: 12000,
    "media-to-name": 15000,
    "name-to-media": 15000,
    match: 30000,
    memory: 45000,
    order: 30000,
  });
});

test("buildStudyPool acumula a faixa, marca novos e ignora oculto e arquivado", () => {
  const c = makeCurriculum();
  const pool = buildStudyPool(c, "verde");
  const kibon = pool.filter((e) => e.category.id === "cat-kibon");
  assert.equal(kibon.length, 9);
  assert.equal(kibon.filter((e) => !e.isNew).length, 5);
  assert.equal(kibon.filter((e) => e.isNew).length, 4);
  assert.equal(pool.filter((e) => e.category.id === "cat-fisico").length, 2);
  assert.equal(pool.length, 11);
  assert.ok(!pool.some((e) => e.item.title === "Item arquivado" || e.item.title === "Item escondido"));
  assert.equal(kibon[0].originBelt.slug, "branca");
});

test("buildStudyPool filtra por categoria", () => {
  const c = makeCurriculum();
  const pool = buildStudyPool(c, "verde", { categoryId: "cat-kibon" });
  assert.equal(pool.length, 9);
  assert.ok(pool.every((e) => e.category.id === "cat-kibon"));
});

test("itemMedia prioriza video, depois imagem, senao null", () => {
  const c = makeCurriculum();
  const byTitle = (t) => c.items.find((i) => i.title === t);
  assert.deepEqual(itemMedia(byTitle("Ap Chagi")), { kind: "video", videoId: "vid-apchagi" });
  assert.deepEqual(itemMedia(byTitle("Yop Chagi")), { kind: "image", url: "/img/yop.png", alt: "Yop Chagi" });
  assert.deepEqual(itemMedia(byTitle("Bandae Dollyo")), { kind: "image", url: "/img/bandae.png", alt: "Bandae" });
  assert.equal(itemMedia(byTitle("Arae Makgi")), null);
});
