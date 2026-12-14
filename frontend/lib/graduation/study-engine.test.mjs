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

// ---- Task 2: geradores de exercicio e elegibilidade ----
const {
  eligibleFormats,
  buildSingleAnswerExercise,
  buildPairExercise,
  buildOrderExercise,
  pickDistractors,
} = loadModule("./study-exercises.ts");

function makeCustom(specs, { cumulative = true } = {}) {
  const belts = [
    { slug: "branca", name: "Branca", grade: "10º gub", beltColor: "white", order: 0, isCustomDan: false },
    { slug: "amarela", name: "Amarela", grade: "8º gub", beltColor: "yellow", order: 1, isCustomDan: false },
    { slug: "verde", name: "Verde", grade: "6º gub", beltColor: "green", order: 2, isCustomDan: false },
  ];
  const categories = [
    { id: "cat", slug: "cat", name: "Cat", description: "", order: 0, visible: true, cumulative },
  ];
  const items = specs.map((s, i) => ({
    id: `c-${i + 1}`,
    categoryId: "cat",
    beltSlug: s.belt,
    title: s.title,
    subtitle: s.subtitle ?? "",
    notes: "",
    videoId: s.videoId ?? null,
    videoTitle: null,
    imageUrl: s.imageUrl ?? null,
    imageAlt: null,
    order: i + 1,
    archivedAt: null,
    originalOrder: null,
  }));
  return { schemaVersion: 1, belts, categories, items };
}

const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, " ");

test("choice: 4 opcoes distintas, uma correta, rotulo correto e o subtitle", () => {
  const pool = buildStudyPool(makeCurriculum(), "verde");
  const target = pool.find((e) => e.item.title === "Dollyo Chagi");
  let seen = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const ex = buildSingleAnswerExercise("choice", target, pool, createRng(seed));
    assert.ok(ex);
    // item-to-belt usa alvo + ate 3 faixas (aqui so ha 2); as demais variantes tem 4 opcoes
    if (ex.variant !== "item-to-belt") assert.equal(ex.options.length, 4);
    assert.equal(new Set(ex.options.map((o) => norm(o.label))).size, ex.options.length);
    assert.equal(ex.options.filter((o) => o.id === ex.correctOptionId).length, 1);
    assert.equal(ex.id, `choice:${target.item.id}`);
    assert.equal(ex.standardMs, 12000);
    if (ex.variant === "title-to-subtitle") {
      seen += 1;
      assert.equal(ex.prompt, "O que significa Dollyo Chagi?");
      assert.equal(ex.options.find((o) => o.id === ex.correctOptionId).label, "Chute circular");
    }
    if (ex.variant === "subtitle-to-title") {
      assert.equal(ex.prompt, 'Qual é o nome em coreano de "Chute circular"?');
      assert.equal(ex.options.find((o) => o.id === ex.correctOptionId).label, "Dollyo Chagi");
    }
    if (ex.variant === "item-to-belt") {
      assert.equal(ex.prompt, "Em que faixa Dollyo Chagi passa a ser cobrado?");
      assert.equal(ex.correctOptionId, "branca");
      assert.ok(ex.options.length >= 2);
    }
  }
  assert.ok(seen > 0);
});

test("choice: titulos duplicados entre faixas nunca geram opcoes repetidas", () => {
  const pool = buildStudyPool(makeCurriculum(), "verde");
  for (const entry of pool.filter((e) => e.category.id === "cat-kibon")) {
    for (let seed = 1; seed <= 40; seed += 1) {
      for (const format of ["choice", "media-to-name", "name-to-media"]) {
        const ex = buildSingleAnswerExercise(format, entry, pool, createRng(seed));
        if (!ex) continue;
        assert.equal(new Set(ex.options.map((o) => norm(o.label))).size, ex.options.length);
        assert.equal(new Set(ex.options.map((o) => o.id)).size, ex.options.length);
      }
    }
  }
});

test("categoria com 3 itens nao tem choice", () => {
  const c = makeCustom([
    { belt: "branca", title: "A", subtitle: "a1" },
    { belt: "branca", title: "B", subtitle: "b1" },
    { belt: "branca", title: "C", subtitle: "c1" },
  ]);
  const pool = buildStudyPool(c, "branca");
  assert.ok(!eligibleFormats(pool, "cat").includes("choice"));
  assert.equal(buildSingleAnswerExercise("choice", pool[0], pool, createRng(1)), null);
  assert.ok(eligibleFormats(pool, "cat").includes("match"));
  const match = buildPairExercise("match", pool, "cat", createRng(1));
  assert.equal(match.pairs.length, 3);
  assert.equal(match.prompt, "Ligue cada nome à tradução");
  assert.equal(buildPairExercise("memory", pool, "cat", createRng(1)), null);
});

test("choice exige subtitle tambem nas alternativas", () => {
  const c = makeCustom([
    { belt: "branca", title: "A", subtitle: "a1" },
    { belt: "branca", title: "B", subtitle: "b1" },
    { belt: "branca", title: "C" },
    { belt: "branca", title: "D" },
  ]);
  const pool = buildStudyPool(c, "branca");
  assert.equal(buildSingleAnswerExercise("choice", pool[0], pool, createRng(1)), null);
  assert.deepEqual(eligibleFormats(pool, "cat"), ["order"]);
});

test("media-to-name e name-to-media", () => {
  const pool = buildStudyPool(makeCurriculum(), "verde");
  const target = pool.find((e) => e.item.title === "Dollyo Chagi");
  const m = buildSingleAnswerExercise("media-to-name", target, pool, createRng(3));
  assert.deepEqual(m.promptMedia, itemMedia(target.item));
  assert.equal(m.prompt, "Qual é o nome deste movimento?");
  assert.equal(m.standardMs, 15000);
  assert.equal(m.options.find((o) => o.id === m.correctOptionId).label, "Dollyo Chagi");

  const n = buildSingleAnswerExercise("name-to-media", target, pool, createRng(3));
  assert.equal(n.prompt, "Qual opção mostra Dollyo Chagi?");
  assert.equal(n.options.length, 4);
  assert.ok(n.options.every((o) => o.media && o.media.kind === "video"));
  assert.equal(n.promptMedia, null);

  const noMedia = pool.find((e) => e.item.title === "Arae Makgi");
  assert.equal(buildSingleAnswerExercise("media-to-name", noMedia, pool, createRng(3)), null);

  // imagem: so 3 itens com imagem na categoria (Ap Chagi tem video prioritario) -> faltam 3 outros
  const image = pool.find((e) => e.item.title === "Yop Chagi");
  assert.equal(buildSingleAnswerExercise("name-to-media", image, pool, createRng(3)), null);
});

test("order por faixa, por faixas e inelegivel", () => {
  const pool = buildStudyPool(makeCurriculum(), "branca");
  const ex = buildOrderExercise(pool, "cat-kibon", createRng(5));
  assert.equal(ex.steps.length, 4);
  assert.equal(ex.prompt, "Monte a sequência da Branca na ordem de execução");
  const orders = ex.steps.map((s) => pool.find((e) => e.item.id === s.itemId).item.order);
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b));
  const all = pool.filter((e) => e.category.id === "cat-kibon").map((e) => e.item.order).sort((a, b) => a - b);
  const start = all.indexOf(orders[0]);
  assert.deepEqual(orders, all.slice(start, start + 4));
  assert.equal(ex.id, `order:cat-kibon:${ex.steps.map((s) => s.itemId).join(",")}`);

  const belts = buildStudyPool(
    makeCustom([
      { belt: "verde", title: "V" },
      { belt: "branca", title: "B" },
      { belt: "amarela", title: "A" },
    ]),
    "verde",
  );
  const byBelt = buildOrderExercise(belts, "cat", createRng(2));
  assert.equal(byBelt.prompt, "Coloque na ordem das faixas");
  assert.deepEqual(byBelt.steps.map((s) => s.itemBeltSlug), ["branca", "amarela", "verde"]);

  const two = buildStudyPool(
    makeCustom([{ belt: "branca", title: "A" }, { belt: "branca", title: "B" }]),
    "branca",
  );
  assert.equal(buildOrderExercise(two, "cat", createRng(2)), null);
});

test("memory e match usam so itens com subtitle", () => {
  const pool = buildStudyPool(makeCurriculum(), "verde");
  const mem = buildPairExercise("memory", pool, "cat-kibon", createRng(9));
  assert.equal(mem.pairs.length, 4);
  assert.equal(mem.prompt, "Encontre os pares: nome e tradução");
  assert.equal(mem.standardMs, 45000);
  for (const p of mem.pairs) {
    const e = pool.find((x) => x.item.id === p.itemId);
    assert.equal(p.right, e.item.subtitle);
    assert.ok(p.right.trim() !== "");
  }
  assert.equal(mem.id, `memory:cat-kibon:${mem.pairs.map((p) => p.itemId).join(",")}`);

  const match = buildPairExercise("match", pool, "cat-kibon", createRng(9));
  assert.equal(match.pairs.length, 4);
  const preferred = pool.filter((e) => e.item.title === "Naeryo Chagi" || e.item.title === "Dwit Chagi").map((e) => e.item.id);
  const withPref = buildPairExercise("match", pool, "cat-kibon", createRng(9), preferred);
  for (const id of preferred) assert.ok(withPref.pairs.some((p) => p.itemId === id));

  // Fisico nao tem subtitle
  assert.equal(buildPairExercise("match", pool, "cat-fisico", createRng(1)), null);
  assert.deepEqual(eligibleFormats(pool, "cat-fisico"), []);
});

test("eligibleFormats lista formatos da categoria Kibon na Verde", () => {
  const pool = buildStudyPool(makeCurriculum(), "verde");
  assert.deepEqual(eligibleFormats(pool, "cat-kibon"), ["choice", "media-to-name", "name-to-media", "match", "memory", "order"]);
  assert.deepEqual(eligibleFormats(pool, "inexistente"), []);
});

test("pickDistractors prefere a faixa mais proxima e evita rotulos repetidos", () => {
  const c = makeCustom([
    { belt: "verde", title: "Alvo" },
    { belt: "branca", title: "Longe" },
    { belt: "amarela", title: "Perto" },
  ]);
  const pool = buildStudyPool(c, "verde");
  const target = pool.find((e) => e.item.title === "Alvo");
  for (let seed = 1; seed <= 20; seed += 1) {
    const [one] = pickDistractors(target, pool, 1, createRng(seed));
    assert.equal(one.item.title, "Perto");
  }

  const dup = buildStudyPool(
    makeCustom([
      { belt: "verde", title: "Alvo" },
      { belt: "verde", title: " alvo  " },
      { belt: "amarela", title: "X y" },
      { belt: "branca", title: "x   Y" },
      { belt: "branca", title: "Z" },
    ]),
    "verde",
  );
  const t = dup.find((e) => e.item.title === "Alvo");
  const out = pickDistractors(t, dup, 5, createRng(4));
  assert.equal(out.length, 2);
  assert.equal(new Set(out.map((e) => norm(e.item.title))).size, 2);
  assert.ok(!out.some((e) => norm(e.item.title) === "alvo"));
});
