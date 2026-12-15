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
      assert.equal(ex.prompt, 'Qual destes significa "Chute circular"?');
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
  assert.equal(match.prompt, "Ligue cada nome ao significado");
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
  assert.equal(m.prompt, "Qual destes aparece no vídeo?");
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
  assert.equal(mem.prompt, "Encontre os pares: nome e significado");
  assert.equal(mem.standardMs, 45000);
  for (const p of mem.pairs) {
    const e = pool.find((x) => x.item.id === p.itemId);
    assert.equal(p.right, e.item.subtitle);
    assert.ok(p.right.trim() !== "");
  }
  assert.equal(mem.id, `memory:cat-kibon:${mem.pairs.map((p) => p.itemId).sort().join(",")}`);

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

// ---- Task 3: bloco de treino e sessao com repeticao do erro ----
const {
  BLOCK_FORMAT_SEQUENCE,
  buildStudyBlock,
  createBlockSession,
  currentExercise,
  answerBlockExercise,
  getBlockSummary,
} = loadModule("./study-block.ts");

function answerOf(exercise, correct) {
  const items =
    exercise.format === "match" || exercise.format === "memory"
      ? exercise.pairs.map((p) => ({ itemId: p.itemId, itemBeltSlug: p.itemBeltSlug }))
      : exercise.format === "order"
        ? exercise.steps.map((s) => ({ itemId: s.itemId, itemBeltSlug: s.itemBeltSlug }))
        : [{ itemId: exercise.itemId, itemBeltSlug: exercise.itemBeltSlug }];
  return {
    exerciseId: exercise.id,
    format: exercise.format,
    categoryId: exercise.categoryId,
    items,
    correct,
    responseMs: 1000,
  };
}

test("sequencia de formatos do bloco segue o plano", () => {
  assert.deepEqual(BLOCK_FORMAT_SEQUENCE, [
    "choice", "media-to-name", "choice", "match", "name-to-media",
    "choice", "memory", "media-to-name", "choice", "order",
  ]);
});

test("bloco Kibon na Verde: 10 exercicios, 4 primeiros alvos novos, ultimo order", () => {
  const c = makeCurriculum();
  const pool = buildStudyPool(c, "verde");
  const newIds = new Set(pool.filter((e) => e.isNew).map((e) => e.item.id));
  const block = buildStudyBlock(c, "verde", { categoryId: "cat-kibon", rng: createRng(3) });
  assert.equal(block.length, 10);
  assert.equal(block[9].format, "order");
  const singles = block.filter((e) => e.itemId !== undefined);
  assert.ok(singles.length >= 4);
  for (const ex of singles.slice(0, 4)) assert.ok(newIds.has(ex.itemId), ex.id);
  assert.equal(new Set(block.map((e) => e.id)).size, block.length);
  assert.equal(new Set(singles.map((e) => e.itemId)).size, singles.length);
});

test("bloco e deterministico com a mesma semente", () => {
  const c = makeCurriculum();
  const a = buildStudyBlock(c, "verde", { categoryId: "cat-kibon", rng: createRng(7) });
  const b = buildStudyBlock(c, "verde", { categoryId: "cat-kibon", rng: createRng(7) });
  assert.deepEqual(a, b);
});

test("faixa com so 3 itens: bloco menor que 10 e sem choice", () => {
  const c = makeCustom([
    { belt: "branca", title: "A", subtitle: "a1" },
    { belt: "branca", title: "B", subtitle: "b1" },
    { belt: "branca", title: "C", subtitle: "c1" },
  ]);
  const block = buildStudyBlock(c, "branca", { categoryId: "cat", rng: createRng(1) });
  assert.ok(block.length < 10);
  assert.ok(!block.some((e) => e.format === "choice"));
});

test("bloco misturado alterna categorias e pula categorias sem formato", () => {
  const c = makeCurriculum();
  const block = buildStudyBlock(c, "verde", { categoryId: null, rng: createRng(5) });
  assert.ok(block.length > 0);
  assert.ok(block.every((e) => e.categoryId === "cat-kibon"));

  const two = makeCurriculum();
  two.categories.push({ id: "cat-2", slug: "c2", name: "C2", description: "", order: 5, visible: true, cumulative: true });
  two.items.push(
    ...two.items
      .filter((i) => i.categoryId === "cat-kibon" && !i.archivedAt)
      .map((i, n) => ({ ...i, id: `copy-${n}`, categoryId: "cat-2" })),
  );
  const mixed = buildStudyBlock(two, "verde", { categoryId: null, rng: createRng(5) });
  assert.equal(mixed.length, 10);
  assert.equal(mixed[0].categoryId, "cat-kibon");
  assert.equal(mixed[1].categoryId, "cat-2");
  assert.equal(mixed[2].categoryId, "cat-kibon");
  assert.equal(mixed[3].categoryId, "cat-2");
});

test("onlyItemIds restringe os alvos de resposta unica", () => {
  const c = makeCurriculum();
  const target = c.items.find((i) => i.title === "Dollyo Chagi").id;
  const block = buildStudyBlock(c, "verde", { categoryId: "cat-kibon", rng: createRng(2), onlyItemIds: [target] });
  const singles = block.filter((e) => e.itemId !== undefined);
  assert.ok(singles.length > 0);
  assert.ok(singles.every((e) => e.itemId === target));
  assert.equal(new Set(block.map((e) => e.id)).size, block.length);
});

test("sessao: erro no 1o reenfileira copia #r1 e so termina ao acertar", () => {
  const c = makeCurriculum();
  const block = buildStudyBlock(c, "verde", { categoryId: "cat-kibon", rng: createRng(3) });
  let session = createBlockSession(block);
  const first = currentExercise(session);
  assert.equal(first.id, block[0].id);
  session = answerBlockExercise(session, answerOf(first, false));
  assert.equal(session.queue.length, 11);
  assert.equal(session.queue[10].id, `${block[0].id}#r1`);
  const sortOptions = (ex) => (ex.options ? { ...ex, options: [...ex.options].sort((x, y) => x.id.localeCompare(y.id)) } : ex);
  assert.deepEqual(sortOptions(session.queue[10]), sortOptions({ ...block[0], id: `${block[0].id}#r1` }));
  assert.equal(session.requeueCount[block[0].id], 1);
  assert.equal(block.length, 10);

  for (let i = 1; i < 10; i += 1) {
    session = answerBlockExercise(session, answerOf(currentExercise(session), true));
  }
  assert.equal(getBlockSummary(session).finished, false);
  const copy = currentExercise(session);
  assert.equal(copy.id, `${block[0].id}#r1`);
  session = answerBlockExercise(session, answerOf(copy, true));
  const summary = getBlockSummary(session);
  assert.equal(summary.finished, true);
  assert.equal(currentExercise(session), null);
  assert.equal(summary.total, 10);
  assert.equal(summary.firstTryCorrect, 9);
  assert.equal(summary.redone, 1);
  assert.deepEqual(summary.weakItemIds, [block[0].itemId]);
});

test("sessao: copia errada de novo gera #r2 e answerBlockExercise e puro", () => {
  const c = makeCurriculum();
  const block = buildStudyBlock(c, "verde", { categoryId: "cat-kibon", rng: createRng(3) });
  const s0 = createBlockSession(block.slice(0, 1));
  const s1 = answerBlockExercise(s0, answerOf(block[0], false));
  assert.equal(s0.queue.length, 1);
  assert.equal(s0.position, 0);
  const s2 = answerBlockExercise(s1, answerOf(currentExercise(s1), false));
  assert.equal(s2.queue[2].id, `${block[0].id}#r2`);
  assert.equal(s2.requeueCount[block[0].id], 2);
  const s3 = answerBlockExercise(s2, answerOf(currentExercise(s2), true));
  const summary = getBlockSummary(s3);
  assert.equal(summary.finished, true);
  assert.equal(summary.total, 1);
  assert.equal(summary.firstTryCorrect, 0);
  assert.equal(summary.redone, 1);
});

test("weakItemIds inclui itens de pares e ordem, sem repeticao, na ordem do erro", () => {
  const c = makeCurriculum();
  const block = buildStudyBlock(c, "verde", { categoryId: "cat-kibon", rng: createRng(3) });
  const pair = block.find((e) => e.format === "match");
  const order = block[9];
  let session = createBlockSession([pair, order]);
  session = answerBlockExercise(session, answerOf(pair, false));
  session = answerBlockExercise(session, answerOf(order, false));
  const expected = [...new Set([...pair.pairs.map((p) => p.itemId), ...order.steps.map((s) => s.itemId)])];
  assert.deepEqual(getBlockSummary(session).weakItemIds, expected);
});

// ---- Task 4: Teste de Assimilacao e Grupos Kumon ----
const {
  KUMON_GROUP_LABELS,
  allocateQuestions,
  buildAssessment,
  classifyKumonGroup,
  kumonThreshold,
  summarizeAssessment,
} = loadModule("./study-assessment.ts");

test("classifyKumonGroup segue as curvas da ficha Kumon", () => {
  const g = (correct, elapsedMs) => classifyKumonGroup({ correct, total: 20, elapsedMs, standardMs: 240000 });
  // Rápido: os patamares valem (85% G1, 70% G2, 50% G3).
  assert.equal(g(20, 60000), 1);
  assert.equal(g(18, 60000), 1);
  assert.equal(g(17, 120000), 2);
  assert.equal(g(16, 60000), 2);
  assert.equal(g(15, 60000), 2);
  assert.equal(g(13, 60000), 3);
  assert.equal(g(11, 60000), 3);
  assert.equal(g(10, 60000), 4);
  // No tempo padrão, o G1 pede 100%.
  assert.equal(g(20, 240000), 1);
  assert.equal(g(19, 240000), 2);
  // Passou do tempo padrão: G1 some; passou de 1,5x: G2 some; passou de 2x: só G4.
  assert.equal(g(20, 250000), 2);
  assert.equal(g(20, 361000), 3);
  assert.equal(g(20, 481000), 4);
  // Mais tempo exige mais acertos no mesmo grupo.
  assert.equal(g(17, 200000), 2);
  assert.equal(kumonThreshold(1, 0), 0.85);
  assert.equal(kumonThreshold(3, 2), 1);
  assert.equal(kumonThreshold(2, 1.6), Infinity);
  assert.equal(classifyKumonGroup({ correct: 0, total: 0, elapsedMs: 0, standardMs: 0 }), 4);
  assert.deepEqual(Object.keys(KUMON_GROUP_LABELS), ["1", "2", "3", "4"]);
  assert.equal(KUMON_GROUP_LABELS[1], "Pronto para o exame");
  assert.equal(KUMON_GROUP_LABELS[4], "Vale revisar");
});

test("allocateQuestions: proporcional, maior resto, minimo 1", () => {
  const r = allocateQuestions([{ categoryId: "a", size: 9 }, { categoryId: "b", size: 4 }, { categoryId: "c", size: 2 }], 20);
  assert.deepEqual(r, { a: 12, b: 5, c: 3 });
  const z = allocateQuestions([{ categoryId: "a", size: 9 }, { categoryId: "b", size: 0 }], 10);
  assert.deepEqual(z, { a: 10 });
  const m = allocateQuestions([{ categoryId: "a", size: 30 }, { categoryId: "b", size: 1 }], 20);
  assert.equal(m.b, 1);
  assert.equal(m.a + m.b, 20);
  const few = allocateQuestions([{ categoryId: "a", size: 1 }, { categoryId: "b", size: 5 }, { categoryId: "c", size: 3 }], 2);
  assert.deepEqual(few, { b: 1, c: 1 });
});

test("buildAssessment na Verde: 20 perguntas de resposta unica, ids unicos, standardMs somado", () => {
  const c = makeCurriculum();
  const result = buildAssessment(c, "verde", createRng(5));
  assert.ok(result);
  assert.equal(result.exercises.length, TEST_SIZE);
  assert.ok(result.exercises.every((e) => ["choice", "media-to-name", "name-to-media"].includes(e.format)));
  assert.equal(new Set(result.exercises.map((e) => e.id)).size, result.exercises.length);
  assert.equal(result.standardMs, result.exercises.reduce((s, e) => s + e.standardMs, 0));
  const keys = result.exercises.map((e) => `${e.itemId}|${e.format}|${e.variant}`);
  assert.equal(new Set(keys).size, keys.length);
  const again = buildAssessment(c, "verde", createRng(5));
  assert.deepEqual(again.exercises.map((e) => e.id), result.exercises.map((e) => e.id));
});

test("buildAssessment: 2 itens null, 5 itens 10 perguntas", () => {
  const c = makeCurriculum();
  const small = JSON.parse(JSON.stringify(c));
  small.items = small.items.filter((i) => i.title === "Flexao" || i.title === "Abdominal");
  small.categories = small.categories.map((cat) => ({ ...cat, cumulative: true }));
  assert.equal(buildAssessment(small, "amarela", createRng(1)), null);

  const five = JSON.parse(JSON.stringify(c));
  five.items = five.items
    .filter((i) => i.categoryId === "cat-kibon" && i.beltSlug === "branca" && !i.archivedAt)
    .map((i) => ({ ...i, subtitle: i.subtitle || `Sub ${i.title}`, videoId: `vid-${i.id}`, imageUrl: null }));
  assert.equal(five.items.length, 5);
  const r = buildAssessment(five, "branca", createRng(9));
  assert.ok(r);
  assert.equal(r.exercises.length, 10);
  const keys = r.exercises.map((e) => `${e.itemId}|${e.format}|${e.variant}`);
  assert.equal(new Set(keys).size, 10);
  assert.equal(new Set(r.exercises.map((e) => e.id)).size, 10);
});

test("buildAssessment: sem perguntas distintas suficientes o teste fica menor", () => {
  const c = makeCurriculum();
  const r = buildAssessment(c, "branca", createRng(4));
  // 5 itens kibon visiveis na branca => alvo 10, nunca repete pergunta identica
  assert.ok(r === null || r.exercises.length <= 10);
  if (r) {
    const keys = r.exercises.map((e) => `${e.itemId}|${e.format}|${e.variant}`);
    assert.equal(new Set(keys).size, keys.length);
  }
});

test("summarizeAssessment: erro conta por categoria e missedItemIds; sem resposta e errado", () => {
  const c = makeCurriculum();
  const { exercises } = buildAssessment(c, "verde", createRng(5));
  const kibon = exercises.filter((e) => e.categoryId === "cat-kibon");
  const wrong = new Set([kibon[0].id, kibon[1].id]);
  const answers = exercises
    .filter((e) => e.id !== exercises[exercises.length - 1].id || wrong.has(e.id))
    .map((e) => ({
      exerciseId: e.id,
      format: e.format,
      categoryId: e.categoryId,
      items: [{ itemId: e.itemId, itemBeltSlug: e.itemBeltSlug }],
      correct: !wrong.has(e.id),
      responseMs: 1000,
    }));
  const s = summarizeAssessment(exercises, answers);
  const last = exercises[exercises.length - 1];
  const lastWrongExtra = wrong.has(last.id) ? 0 : 1;
  assert.equal(s.total, exercises.length);
  assert.equal(s.correct, exercises.length - 2 - lastWrongExtra);
  assert.equal(s.byCategory[0].categoryId, exercises[0].categoryId);
  const kb = s.byCategory.find((x) => x.categoryId === "cat-kibon");
  assert.equal(kb.total, kibon.length);
  assert.equal(kb.correct, kibon.length - 2 - (last.categoryId === "cat-kibon" && !wrong.has(last.id) ? 1 : 0));
  assert.ok(s.missedItemIds.includes(kibon[0].itemId) && s.missedItemIds.includes(kibon[1].itemId));
  assert.equal(s.byCategory.reduce((n, x) => n + x.total, 0), exercises.length);
});

// ---- Task 7: catalogo da tela de entrada ----
const { resolveStudyBelt, listStudyBlocks, isAssessmentAvailable } = loadModule("./study-catalog.ts");

test("resolveStudyBelt cai na primeira faixa quando o slug e invalido ou ausente", () => {
  const c = makeCurriculum();
  assert.equal(resolveStudyBelt(c, "nao-existe").slug, "branca");
  assert.equal(resolveStudyBelt(c, undefined).slug, "branca");
  assert.equal(resolveStudyBelt(c, "verde").slug, "verde");
});

test("listStudyBlocks comeca por Misturado e omite categorias ocultas", () => {
  const c = makeCurriculum();
  const blocks = listStudyBlocks(c, "verde");
  assert.equal(blocks[0].categoryId, null);
  assert.equal(blocks[0].title, "Misturado");
  assert.equal(blocks[0].totalCount, 11);
  assert.equal(blocks[0].newCount, 6);
  assert.ok(!blocks.some((b) => b.categoryId === "cat-oculta"));
  const kibon = blocks.find((b) => b.categoryId === "cat-kibon");
  assert.equal(kibon.title, "Kibon Donjak");
  assert.equal(kibon.totalCount, 9);
  assert.equal(kibon.newCount, 4);
  assert.ok(kibon.formats.includes("choice"));
});

test("isAssessmentAvailable exige o minimo de itens", () => {
  const c = makeCurriculum();
  assert.equal(isAssessmentAvailable(c, "verde"), true);
  const small = { ...c, items: c.items.filter((i) => i.categoryId === "cat-kibon").slice(0, 2) };
  assert.equal(isAssessmentAvailable(small, "branca"), false);
  assert.deepEqual(listStudyBlocks({ ...small, items: [] }, "branca"), []);
});

// ---- Fix: cadeia de fallback de formatos (curriculo real sem subtitles) ----
function makeNoSubtitleCurriculum() {
  const c = makeCustom([]);
  c.categories = [
    { id: "cat-bks", slug: "bks", name: "Bal Ki Sul", description: "", order: 0, visible: true, cumulative: true },
    { id: "cat-kibon", slug: "kibon", name: "Kibon Donjak", description: "", order: 1, visible: true, cumulative: true },
  ];
  const mk = (id, categoryId, title, order, videoId = null) => ({
    id, categoryId, beltSlug: "branca", title, subtitle: "", notes: "", videoId,
    videoTitle: null, imageUrl: null, imageAlt: null, order, archivedAt: null, originalOrder: null,
  });
  c.items = [
    ...Array.from({ length: 7 }, (_, i) => mk(`bks-${i}`, "cat-bks", `Bal ${i}`, i + 1)),
    ...Array.from({ length: 9 }, (_, i) => mk(`kib-${i}`, "cat-kibon", `Kibon ${i}`, i + 1, `vid-${i}`)),
  ];
  return c;
}

test("sem subtitles: bloco misto enche 10 exercicios sem ids repetidos", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const block = buildStudyBlock(makeNoSubtitleCurriculum(), "branca", { categoryId: null, rng: createRng(seed) });
    assert.equal(block.length, 10, `seed ${seed}`);
    assert.equal(new Set(block.map((e) => e.id)).size, 10, `seed ${seed}`);
  }
});

test("sem subtitles: bloco so de Kibon enche 10 com formatos de midia e order", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const block = buildStudyBlock(makeNoSubtitleCurriculum(), "branca", { categoryId: "cat-kibon", rng: createRng(seed) });
    assert.equal(block.length, 10, `seed ${seed}`);
    assert.equal(new Set(block.map((e) => e.id)).size, 10, `seed ${seed}`);
    assert.ok(block.every((e) => ["media-to-name", "name-to-media", "order"].includes(e.format)), `seed ${seed}`);
    assert.equal(block[9].format, "order");
  }
});

test("onlyItemIds: bloco usa so formatos de resposta unica de itens do conjunto", () => {
  const c = makeCurriculum();
  const ids = c.items.filter((i) => i.categoryId === "cat-kibon").slice(0, 3).map((i) => i.id);
  for (const seed of [1, 2, 3, 4]) {
    const block = buildStudyBlock(c, "verde", { categoryId: "cat-kibon", rng: createRng(seed), onlyItemIds: ids });
    assert.ok(block.length > 0, `seed ${seed}`);
    assert.ok(
      block.every((e) => ["choice", "media-to-name", "name-to-media"].includes(e.format) && ids.includes(e.itemId)),
      `seed ${seed}`,
    );
  }
});

test("no maximo 3 exercicios order por bloco, inclusive via fallback", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    for (const categoryId of [null, "cat-kibon", "cat-bks"]) {
      const block = buildStudyBlock(makeNoSubtitleCurriculum(), "branca", { categoryId, rng: createRng(seed) });
      assert.ok(block.filter((e) => e.format === "order").length <= 3, `seed ${seed} cat ${categoryId}`);
    }
  }
});

// ---- Revisao final: midia compartilhada, pares repetidos, item-to-belt e repeticao ----
const mediaKeyOf = (m) => (!m ? null : m.kind === "video" ? `v:${m.videoId}` : `i:${m.url}`);

test("media-to-name nunca oferece alternativa com o mesmo video do alvo", () => {
  const c = makeCustom([
    { belt: "branca", title: "Bande Arae", videoId: "vid-x" },
    { belt: "branca", title: "Baro Arae", videoId: "vid-x" },
    { belt: "branca", title: "Bande Momtong", videoId: "vid-y" },
    { belt: "branca", title: "Baro Momtong", videoId: "vid-y" },
    { belt: "branca", title: "Jireugi" },
    { belt: "branca", title: "Olgul" },
    { belt: "branca", title: "Ap Kubi" },
  ]);
  const pool = buildStudyPool(c, "branca");
  const mediaById = new Map(pool.map((e) => [e.item.id, mediaKeyOf(itemMedia(e.item))]));
  for (const target of pool.filter((e) => itemMedia(e.item))) {
    for (let seed = 1; seed <= 40; seed += 1) {
      const ex = buildSingleAnswerExercise("media-to-name", target, pool, createRng(seed));
      assert.ok(ex);
      const key = mediaKeyOf(ex.promptMedia);
      const ambiguous = ex.options.filter((o) => mediaById.get(o.id) === key);
      assert.deepEqual(ambiguous.map((o) => o.id), [target.item.id], `seed ${seed}`);
    }
  }
});

test("name-to-media exige 4 opcoes com midias distintas", () => {
  const shared = makeCustom([
    { belt: "branca", title: "Bande Arae", videoId: "vid-x" },
    { belt: "branca", title: "Baro Arae", videoId: "vid-x" },
    { belt: "branca", title: "Bande Momtong", videoId: "vid-y" },
    { belt: "branca", title: "Baro Momtong", videoId: "vid-y" },
    { belt: "branca", title: "Olgul", videoId: "vid-z" },
  ]);
  const pool = buildStudyPool(shared, "branca");
  // So 3 videos distintos: nao ha 4 opcoes sem repetir video.
  for (const target of pool) {
    for (let seed = 1; seed <= 20; seed += 1) {
      assert.equal(buildSingleAnswerExercise("name-to-media", target, pool, createRng(seed)), null);
    }
  }
  assert.ok(!eligibleFormats(pool, "cat").includes("name-to-media"));

  const more = makeCustom([
    { belt: "branca", title: "Bande Arae", videoId: "vid-x" },
    { belt: "branca", title: "Baro Arae", videoId: "vid-x" },
    { belt: "branca", title: "Bande Momtong", videoId: "vid-y" },
    { belt: "branca", title: "Olgul", videoId: "vid-z" },
    { belt: "branca", title: "Jireugi", videoId: "vid-w" },
    { belt: "branca", title: "Img A", imageUrl: "/img/a.png" },
    { belt: "branca", title: "Img B", imageUrl: "/img/a.png" },
  ]);
  const pool2 = buildStudyPool(more, "branca");
  for (const target of pool2.filter((e) => itemMedia(e.item)?.kind === "video")) {
    for (let seed = 1; seed <= 30; seed += 1) {
      const ex = buildSingleAnswerExercise("name-to-media", target, pool2, createRng(seed));
      assert.ok(ex);
      const keys = ex.options.map((o) => mediaKeyOf(o.media));
      assert.equal(new Set(keys).size, 4, `seed ${seed}`);
    }
  }
  // Imagem compartilhada tambem conta como a mesma midia no media-to-name.
  const imgA = pool2.find((e) => e.item.title === "Img A");
  for (let seed = 1; seed <= 20; seed += 1) {
    const ex = buildSingleAnswerExercise("media-to-name", imgA, pool2, createRng(seed));
    assert.ok(!ex.options.some((o) => o.label === "Img B"));
  }
});

test("exercicio de resposta unica traz o video do item para o feedback", () => {
  const pool = buildStudyPool(makeCurriculum(), "verde");
  const withVideo = pool.find((e) => e.item.title === "Dollyo Chagi");
  const withoutVideo = pool.find((e) => e.item.title === "Arae Makgi");
  for (const format of ["choice", "media-to-name", "name-to-media"]) {
    const ex = buildSingleAnswerExercise(format, withVideo, pool, createRng(2));
    assert.equal(ex.itemVideoId, "vid-dollyo", format);
  }
  assert.equal(buildSingleAnswerExercise("choice", withoutVideo, pool, createRng(2)).itemVideoId, null);
});

test("pares: id vem dos itens ordenados e o bloco nao repete o mesmo conjunto", () => {
  const pool = buildStudyPool(makeCurriculum(), "verde");
  const ids = new Set();
  for (let seed = 1; seed <= 20; seed += 1) {
    const mem = buildPairExercise("memory", pool, "cat-kibon", createRng(seed));
    const sorted = mem.pairs.map((p) => p.itemId).sort();
    assert.equal(mem.id, `memory:cat-kibon:${sorted.join(",")}`);
    ids.add(mem.id);
  }
  // Categoria com exatamente 4 itens com traducao: sempre o mesmo conjunto.
  const four = makeCustom([
    { belt: "branca", title: "A", subtitle: "a1" },
    { belt: "branca", title: "B", subtitle: "b1" },
    { belt: "branca", title: "C", subtitle: "c1" },
    { belt: "branca", title: "D", subtitle: "d1" },
  ]);
  for (let seed = 1; seed <= 30; seed += 1) {
    const block = buildStudyBlock(four, "branca", { categoryId: "cat", rng: createRng(seed) });
    const sets = block
      .filter((e) => e.format === "match" || e.format === "memory")
      .map((e) => `${e.format}:${e.pairs.map((p) => p.itemId).sort().join(",")}`);
    assert.equal(new Set(sets).size, sets.length, `seed ${seed}`);
  }
});

function makeBeltHeavyCurriculum() {
  const c = makeCustom([]);
  c.categories = [
    { id: "cat-bks", slug: "bks", name: "Bal Ki Sul", description: "", order: 0, visible: true, cumulative: true },
    { id: "cat-kibon", slug: "kibon", name: "Kibon Donjak", description: "", order: 1, visible: true, cumulative: true },
  ];
  const belts = ["branca", "amarela", "verde"];
  const mk = (id, categoryId, beltSlug, title, order, extra = {}) => ({
    id, categoryId, beltSlug, title, subtitle: "", notes: "", videoId: null,
    videoTitle: null, imageUrl: null, imageAlt: null, order, archivedAt: null, originalOrder: null, ...extra,
  });
  c.items = [
    // Bal Ki Sul: sem traducao e sem midia, so item-to-belt.
    ...Array.from({ length: 24 }, (_, i) => mk(`bks-${i}`, "cat-bks", belts[i % 3], `Bal ${i}`, i + 1)),
    // Kibon: com traducao e video, varias variantes alem de item-to-belt.
    ...Array.from({ length: 12 }, (_, i) =>
      mk(`kib-${i}`, "cat-kibon", belts[i % 3], `Kibon ${i}`, i + 1, { subtitle: `Golpe ${i}`, videoId: `vid-${i}` }),
    ),
  ];
  return c;
}

test("choice prefere variantes diferentes de item-to-belt quando existem", () => {
  const c = makeBeltHeavyCurriculum();
  const pool = buildStudyPool(c, "verde");
  const kibon = pool.filter((e) => e.category.id === "cat-kibon");
  for (const target of kibon) {
    for (let seed = 1; seed <= 20; seed += 1) {
      const ex = buildSingleAnswerExercise("choice", target, pool, createRng(seed));
      assert.notEqual(ex.variant, "item-to-belt");
    }
  }
  const bal = pool.find((e) => e.category.id === "cat-bks");
  assert.equal(buildSingleAnswerExercise("choice", bal, pool, createRng(1)).variant, "item-to-belt");
});

test("item-to-belt: no maximo 5 de 20 no teste e 2 por bloco", () => {
  const c = makeBeltHeavyCurriculum();
  for (let seed = 1; seed <= 40; seed += 1) {
    const r = buildAssessment(c, "verde", createRng(seed));
    assert.ok(r);
    assert.ok(r.exercises.filter((e) => e.variant === "item-to-belt").length <= 5, `seed ${seed}`);
    assert.equal(r.exercises.length, TEST_SIZE, `seed ${seed}`);
    for (const categoryId of [null, "cat-bks", "cat-kibon"]) {
      const block = buildStudyBlock(c, "verde", { categoryId, rng: createRng(seed) });
      assert.ok(block.filter((e) => e.variant === "item-to-belt").length <= 2, `seed ${seed} cat ${categoryId}`);
    }
  }
});

test("copia reenfileirada embaralha as alternativas de novo", () => {
  const pool = buildStudyPool(makeCurriculum(), "verde");
  const target = pool.find((e) => e.item.title === "Dollyo Chagi");
  for (let seed = 1; seed <= 20; seed += 1) {
    const ex = buildSingleAnswerExercise("choice", target, pool, createRng(seed));
    let session = createBlockSession([ex]);
    session = answerBlockExercise(session, answerOf(ex, false));
    const copy = session.queue[1];
    assert.equal(copy.id, `${ex.id}#r1`);
    assert.deepEqual(
      [...copy.options].sort((a, b) => a.id.localeCompare(b.id)),
      [...ex.options].sort((a, b) => a.id.localeCompare(b.id)),
    );
    assert.notDeepEqual(copy.options.map((o) => o.id), ex.options.map((o) => o.id), `seed ${seed}`);
    assert.equal(copy.correctOptionId, ex.correctOptionId);
  }
});

test("weakItemIds respeita o acerto por item de uma resposta", () => {
  const c = makeCurriculum();
  const block = buildStudyBlock(c, "verde", { categoryId: "cat-kibon", rng: createRng(3) });
  const pair = block.find((e) => e.format === "match");
  let session = createBlockSession([pair]);
  const answer = answerOf(pair, false);
  answer.items = answer.items.map((item, index) => ({ ...item, correct: index >= 2 }));
  session = answerBlockExercise(session, answer);
  assert.deepEqual(getBlockSummary(session).weakItemIds, pair.pairs.slice(0, 2).map((p) => p.itemId));
});

test("name-to-media nunca oferece outro item com o mesmo nome do alvo", () => {
  const c = makeCustom([
    { belt: "branca", title: "Olgul Makki", videoId: "vid-a" },
    { belt: "amarela", title: "Olgul Makki", videoId: "vid-b" },
    { belt: "branca", title: "Arae Makki", videoId: "vid-c" },
    { belt: "branca", title: "Momtong Makki", videoId: "vid-d" },
    { belt: "branca", title: "Jireugi", videoId: "vid-e" },
  ]);
  const pool = buildStudyPool(c, "amarela");
  const target = pool.find((e) => e.item.videoId === "vid-a");
  for (let seed = 1; seed <= 30; seed += 1) {
    const ex = buildSingleAnswerExercise("name-to-media", target, pool, createRng(seed));
    assert.ok(ex);
    assert.ok(!ex.options.some((o) => o.media.videoId === "vid-b"), `seed ${seed}`);
  }
});

test("media-to-name sorteia entre os vídeos do item e evita alternativas com o mesmo vídeo", () => {
  const pool = buildStudyPool(makeCurriculum(), "verde");
  const target = pool.find((e) => e.item.title === "Dollyo Chagi");
  const other = pool.find((e) => e !== target && e.category.id === target.category.id && e.item.videoId);
  const extra = "ZZZZZZZZZZZ";
  const multiPool = pool.map((e) => {
    if (e === target) return { ...e, item: { ...e.item, extraVideoIds: [extra] } };
    return e;
  });
  const multiTarget = multiPool.find((e) => e.item.id === target.item.id);
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const ex = buildSingleAnswerExercise("media-to-name", multiTarget, multiPool, createRng(seed));
    if (ex) seen.add(ex.promptMedia.videoId);
  }
  assert.ok(seen.has(target.item.videoId));
  assert.ok(seen.has(extra));

  // Outro item que também tem o vídeo extra do alvo não pode virar alternativa.
  const sharedPool = multiPool.map((e) =>
    e.item.id === other.item.id ? { ...e, item: { ...e.item, extraVideoIds: [extra] } } : e,
  );
  const sharedTarget = sharedPool.find((e) => e.item.id === target.item.id);
  for (let seed = 1; seed <= 20; seed += 1) {
    const ex = buildSingleAnswerExercise("media-to-name", sharedTarget, sharedPool, createRng(seed));
    if (ex) assert.ok(!ex.options.some((o) => o.id === other.item.id));
  }
});

// ---- Estilo de resposta por categoria (Construtor) ----
function makeStyled(categoriesSpec, specs) {
  const belts = [
    { slug: "branca", name: "Branca", grade: "10º gub", beltColor: "white", order: 0, isCustomDan: false },
    { slug: "amarela", name: "Amarela", grade: "8º gub", beltColor: "yellow", order: 1, isCustomDan: false },
  ];
  const categories = categoriesSpec.map((c, i) => ({
    id: c.id,
    slug: c.id,
    name: c.name ?? c.id,
    description: "",
    order: i,
    visible: true,
    cumulative: c.cumulative ?? true,
    ...(c.answerStyle ? { answerStyle: c.answerStyle } : {}),
  }));
  const items = specs.map((s, i) => ({
    id: `s-${i + 1}`,
    categoryId: s.cat,
    beltSlug: s.belt ?? "branca",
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

const fisicoSpecs = [
  { cat: "fis", title: "Flexão de Braço", subtitle: "5 repetições" },
  { cat: "fis", title: "Abdominal", subtitle: "10 repetições" },
  { cat: "fis", title: "Agachamento", subtitle: "10 repetições" },
  { cat: "fis", title: "Polichinelos", subtitle: "20 repetições" },
  { cat: "fis", title: "Burpee", subtitle: "5 repetições" },
  { cat: "fis", belt: "amarela", title: "Flexão de Braço", subtitle: "10 repetições" },
  { cat: "fis", belt: "amarela", title: "Burpee", subtitle: "5 repetições" },
];

const { categoryContentKind } = loadModule("./answer-style.ts");

test("estilo automatico: pergunta, meta ou nome conforme o conteudo", () => {
  assert.equal(categoryContentKind(fisicoSpecs.map((s) => ({ title: s.title, subtitle: s.subtitle }))), "exercise-goal");
  assert.equal(
    categoryContentKind([
      { title: "Qual o juramento?", subtitle: "" },
      { title: "O que significa Tae Kwon Do?", subtitle: "O caminho dos pés e das mãos" },
    ]),
    "question-answer",
  );
  assert.equal(categoryContentKind([{ title: "Hana", subtitle: '"Um" (1)' }, { title: "Tul", subtitle: '"Dois" (2)' }]), "name-meaning");
});

test("exercicio e meta: nunca pergunta nome em coreano e usa so a faixa atual", () => {
  const c = makeStyled([{ id: "fis", cumulative: false }], fisicoSpecs);
  const pool = buildStudyPool(c, "branca");
  for (const target of pool) {
    for (let seed = 1; seed <= 30; seed += 1) {
      const ex = buildSingleAnswerExercise("choice", target, pool, createRng(seed));
      assert.ok(ex, target.item.title);
      assert.equal(ex.variant, "exercise-to-goal");
      assert.equal(ex.prompt, `Qual é a meta de ${target.item.title} na faixa Branca?`);
      assert.equal(ex.options.length, 4);
      assert.equal(new Set(ex.options.map((o) => norm(o.label))).size, 4);
      assert.equal(ex.options.find((o) => o.id === ex.correctOptionId).label, target.item.subtitle);
      assert.ok(ex.options.every((o) => /repetições$/.test(o.label)));
    }
  }
  const match = buildPairExercise("match", pool, "fis", createRng(1));
  assert.equal(match.prompt, "Ligue cada exercício à meta");
  assert.equal(match.leftLabel, "Exercício");
  assert.equal(match.rightLabel, "Meta");
  assert.equal(buildOrderExercise(pool, "fis", createRng(1)), null);

  // Cumulativo: a meta da faixa anterior nao entra (Burpee 5 da Branca x Amarela)
  const cum = buildStudyPool(makeStyled([{ id: "fis", cumulative: true }], fisicoSpecs), "amarela");
  const ex = buildSingleAnswerExercise("choice", cum.find((e) => e.item.id === "s-6"), cum, createRng(2));
  assert.ok(ex.prompt.endsWith("na faixa Amarela?"));
  assert.equal(buildSingleAnswerExercise("choice", cum.find((e) => e.item.id === "s-1"), cum, createRng(2)), null);
});

test("meta: unidade no singular vira plural nas alternativas criadas", () => {
  const c = makeStyled(
    [{ id: "fis", cumulative: false, answerStyle: "exercise-goal" }],
    [{ cat: "fis", title: "Bananeira", subtitle: "1 minuto" }],
  );
  const pool = buildStudyPool(c, "branca");
  const ex = buildSingleAnswerExercise("choice", pool[0], pool, createRng(1));
  assert.equal(ex.options.length, 4);
  assert.ok(ex.options.filter((o) => o.id !== ex.correctOptionId).every((o) => /minutos$/.test(o.label)));
});

test("pergunta e resposta: pergunta e o titulo, opcoes sao respostas; sem resposta fica fora", () => {
  const c = makeStyled(
    [{ id: "qa", cumulative: false }],
    [
      { cat: "qa", title: "Qual o nome do estilo que praticamos?", subtitle: "Kukkiwon" },
      { cat: "qa", title: "O que significa Tae Kwon Do?", subtitle: "O caminho dos pés e das mãos" },
      { cat: "qa", title: "Quais os 5 princípios?", subtitle: "Cortesia, Integridade, Perseverança" },
      { cat: "qa", title: "Qual a cor da primeira faixa?", subtitle: "Branca" },
      { cat: "qa", title: "Qual o juramento do Taekwondo?", videoId: "vid-juramento" },
    ],
  );
  const pool = buildStudyPool(c, "branca");
  const ex = buildSingleAnswerExercise("choice", pool[0], pool, createRng(1));
  assert.equal(ex.variant, "question-to-answer");
  assert.equal(ex.prompt, "Qual o nome do estilo que praticamos?");
  assert.equal(ex.options.find((o) => o.id === ex.correctOptionId).label, "Kukkiwon");
  const juramento = pool.find((e) => e.item.title.startsWith("Qual o juramento"));
  for (const format of ["choice", "media-to-name", "name-to-media"]) {
    assert.equal(buildSingleAnswerExercise(format, juramento, pool, createRng(1)), null);
  }
  const match = buildPairExercise("match", pool, "qa", createRng(1));
  assert.equal(match.prompt, "Ligue cada pergunta à resposta");
  assert.equal(buildPairExercise("memory", pool, "qa", createRng(1)), null);
  assert.deepEqual(eligibleFormats(pool, "qa"), ["choice", "match"]);
});

test("nome e significado nao usa itens com titulo em forma de pergunta", () => {
  const c = makeStyled(
    [{ id: "cnt" }],
    [
      { cat: "cnt", title: "Hana", subtitle: '"Um" (1)' },
      { cat: "cnt", title: "Tul", subtitle: '"Dois" (2)' },
      { cat: "cnt", title: "Set", subtitle: '"Três" (3)' },
      { cat: "cnt", title: "Net", subtitle: '"Quatro" (4)' },
      { cat: "cnt", title: "Como se conta 5?", subtitle: "Daseot" },
    ],
  );
  const pool = buildStudyPool(c, "branca");
  for (let seed = 1; seed <= 30; seed += 1) {
    const ex = buildSingleAnswerExercise("choice", pool[0], pool, createRng(seed));
    assert.ok(ex.options.every((o) => !o.label.includes("?") && o.label !== "Daseot"));
    if (ex.variant === "subtitle-to-title") assert.equal(ex.prompt, 'Qual destes significa "Um" (1)?');
  }
  assert.equal(buildSingleAnswerExercise("choice", pool[4], pool, createRng(1)), null);
});

test("estilo escolhido no Construtor vence o automatico; so para estudar fica fora do treino", () => {
  const forced = buildStudyPool(
    makeStyled([{ id: "fis", cumulative: false, answerStyle: "name-meaning" }], fisicoSpecs),
    "branca",
  );
  const ex = buildPairExercise("match", forced, "fis", createRng(1));
  assert.equal(ex.leftLabel, "Nome");

  const hidden = buildStudyPool(
    makeStyled([{ id: "fis", cumulative: false, answerStyle: "study-only" }], fisicoSpecs),
    "branca",
  );
  assert.deepEqual(eligibleFormats(hidden, "fis"), []);
  assert.equal(buildSingleAnswerExercise("choice", hidden[0], hidden, createRng(1)), null);
});

test("link do YouTube no campo de imagem vira video", () => {
  const c = makeStyled([{ id: "p" }], [{ cat: "p", title: "Kibon Ee Bo", imageUrl: "https://www.youtube.com/watch?v=GWE0qobHmxI" }]);
  assert.deepEqual(itemMedia(c.items[0]), { kind: "video", videoId: "GWE0qobHmxI" });
});

test("resposta com varios itens: o que vem depois, intruso e ordem", () => {
  const juramento = ["Observar as regras", "Respeitar o mestre", "Nunca fazer mau uso", "Ser campeão da liberdade", "Construir um mundo de paz"];
  const principios = ["Cortesia", "Integridade", "Perseverança", "Autocontrole", "Espírito Indomável"];
  const c = makeStyled(
    [{ id: "qa", cumulative: false }],
    [
      { cat: "qa", title: "Qual o juramento do Taekwondo?" },
      { cat: "qa", title: "Quais os 5 princípios?" },
      { cat: "qa", title: "Qual o nome do estilo?", subtitle: "Kukkiwon" },
    ],
  );
  c.items[0].answerItems = juramento;
  c.items[1].answerItems = principios;
  const pool = buildStudyPool(c, "branca");
  const target = pool[0];
  const variants = new Set();
  for (let seed = 1; seed <= 60; seed += 1) {
    const ex = buildSingleAnswerExercise("choice", target, pool, createRng(seed));
    assert.ok(ex);
    variants.add(ex.variant);
    assert.equal(ex.options.length, 4);
    assert.equal(new Set(ex.options.map((o) => norm(o.label))).size, 4);
    const right = ex.options.find((o) => o.id === ex.correctOptionId).label;
    if (ex.variant === "list-next") {
      const before = juramento.find((p) => ex.prompt.includes(`"${p}"`));
      assert.equal(juramento.indexOf(right), juramento.indexOf(before) + 1);
    } else {
      assert.equal(ex.variant, "list-intruder");
      assert.ok(!juramento.includes(right));
      assert.ok(ex.options.filter((o) => o.id !== ex.correctOptionId).every((o) => juramento.includes(o.label)));
    }
  }
  assert.deepEqual([...variants].sort(), ["list-intruder", "list-next"]);

  const order = buildOrderExercise(pool, "qa", createRng(3));
  assert.ok(order.prompt.startsWith("Coloque na ordem: "));
  const list = order.steps[0].itemId === "s-1" ? juramento : principios;
  assert.deepEqual(order.steps.map((s) => s.label), list);

  // "Kukkiwon" agora tem alternativas vindas das partes das listas
  const kuk = buildSingleAnswerExercise("choice", pool[2], pool, createRng(1));
  assert.equal(kuk.options.length, 4);
  assert.ok(eligibleFormats(pool, "qa").includes("order"));
});

test("categoryContentKind: tipo de resposta escolhido no item manda no modo automático", () => {
  // Sem tipos, "Hana / Um" parece nome e significado.
  assert.equal(categoryContentKind([{ title: "Hana", subtitle: "Um" }]), "name-meaning");
  // Com tipos, vence a maioria dos itens tipados.
  assert.equal(
    categoryContentKind([
      { title: "Flexão", subtitle: "10 repetições", answerType: "goal" },
      { title: "Abdominal", subtitle: "Abdominal", answerType: "goal" },
      { title: "Hana", subtitle: "Um", answerType: "translation" },
    ]),
    "exercise-goal",
  );
  assert.equal(
    categoryContentKind([
      { title: "Juramento", answerItems: ["a", "b"], answerType: "list" },
      { title: "Nome do estilo", subtitle: "Tam-Hwa", answerType: "answer" },
      { title: "Sem resposta", subtitle: "", answerType: "none" },
    ]),
    "question-answer",
  );
});

test("lista sem ordem: só 'faz parte' e 'não faz parte', sem ordem", () => {
  const pes = ["Planta do pé", "Calcanhar", "Peito do pé", "Faca do pé"];
  const c = makeStyled(
    [{ id: "qa", cumulative: false }],
    [
      { cat: "qa", title: "Quais partes do pé usamos nos chutes?" },
      { cat: "qa", title: "Qual o nome do estilo?", subtitle: "Kukkiwon" },
      { cat: "qa", title: "Qual a cor da primeira faixa?", subtitle: "Branca" },
      { cat: "qa", title: "Onde fica a sede?", subtitle: "Seul" },
      { cat: "qa", title: "Como se chama o professor?", subtitle: "Kyosanim" },
    ],
  );
  c.items[0].answerItems = pes;
  c.items[0].answerType = "set";
  const pool = buildStudyPool(c, "branca");
  const variants = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const ex = buildSingleAnswerExercise("choice", pool[0], pool, createRng(seed));
    assert.ok(ex);
    variants.add(ex.variant);
    const right = ex.options.find((o) => o.id === ex.correctOptionId).label;
    if (ex.variant === "list-member") assert.ok(pes.includes(right));
    else assert.ok(!pes.includes(right));
  }
  assert.deepEqual([...variants].sort(), ["list-intruder", "list-member"]);
  assert.equal(buildOrderExercise(pool, "qa", createRng(1)), null);
});
