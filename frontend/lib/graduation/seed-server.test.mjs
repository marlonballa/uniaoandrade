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
const { DEFAULT_GRADUATION_BELTS, INITIAL_CATEGORY_NAMES } = loadModule("./constants.ts");
const { slugifyGraduationName } = loadModule("./rules.ts");
const { getPostBySlug } = loadModule("../blog.ts");
const { buildInitialGraduationCurriculum } = loadModule("./seed-server.ts");

test("buildInitialGraduationCurriculum seeds 9 belts and 17 categories in exact order", () => {
  const curriculum = buildInitialGraduationCurriculum();

  assert.equal(curriculum.schemaVersion, 1);
  assert.deepEqual(curriculum.belts, DEFAULT_GRADUATION_BELTS);
  assert.notEqual(curriculum.belts[0], DEFAULT_GRADUATION_BELTS[0]);

  assert.equal(curriculum.categories.length, 17);
  curriculum.categories.forEach((category, index) => {
    const expectedName = INITIAL_CATEGORY_NAMES[index];
    const expectedSlug = slugifyGraduationName(expectedName);
    assert.equal(category.name, expectedName);
    assert.equal(category.slug, expectedSlug);
    assert.equal(category.id, `cat-${expectedSlug}`);
    assert.equal(category.order, index);
    assert.equal(category.visible, true);
    assert.equal(category.description, "");
  });
});

test("buildInitialGraduationCurriculum seeds all Kibon Donjak sequences with deterministic IDs and preserves repeated belt movements", () => {
  const curriculum = buildInitialGraduationCurriculum();
  const kibonPost = getPostBySlug("kibon-donjak-faixas-coloridas");
  assert.ok(kibonPost);

  const kibonItems = curriculum.items.filter((item) => item.categoryId === "cat-kibon-donjak");
  const expectedTotal = kibonPost.donjakLevels.reduce((sum, level) => sum + level.sequences.length, 0);
  assert.equal(kibonItems.length, expectedTotal);
  assert.equal(kibonItems.length, 126);

  for (const level of kibonPost.donjakLevels) {
    const beltItems = kibonItems
      .filter((item) => item.beltSlug === level.slug)
      .sort((a, b) => a.order - b.order);

    assert.equal(beltItems.length, level.sequences.length);
    level.sequences.forEach((sequenceTitle, index) => {
      const item = beltItems[index];
      assert.equal(item.id, `item-kibon-donjak-${level.slug}-${index}`);
      assert.equal(item.title, sequenceTitle);
      assert.equal(item.subtitle, "");
      assert.equal(item.notes, "");
      assert.equal(item.imageUrl, null);
      assert.equal(item.imageAlt, null);
      assert.equal(item.archivedAt, null);
      assert.equal(item.originalOrder, null);
      assert.equal(item.order, index);
    });
  }

  for (const repeatedTitle of ["Ap Kubi Bande Olgul Makki", "Ap Kubi Baro Olgul Makki"]) {
    assert.ok(
      kibonItems.some((item) => item.beltSlug === "branca" && item.title === repeatedTitle),
      `Expected ${repeatedTitle} in branca`,
    );
    assert.ok(
      kibonItems.some((item) => item.beltSlug === "amarela" && item.title === repeatedTitle),
      `Expected ${repeatedTitle} in amarela`,
    );
  }
});

test("buildInitialGraduationCurriculum maps Kibon Donjak tutorial videos 1-to-1 including cross-belt exact matches and skips descriptive strings", () => {
  const curriculum = buildInitialGraduationCurriculum();
  const kibonItems = curriculum.items.filter((item) => item.categoryId === "cat-kibon-donjak");

  const findKibon = (beltSlug, title) =>
    kibonItems.find((item) => item.beltSlug === beltSlug && item.title === title);

  const brancaArae = findKibon("branca", "Ap Kubi Bande Arae Makki");
  assert.equal(brancaArae?.videoId, "BNCR5Y2kXFs");
  assert.equal(brancaArae?.videoTitle, "Arae Makki");

  const amarelaArae = findKibon("amarela", "Ap Seogui Palmok Bande Arae Makki");
  assert.equal(amarelaArae?.videoId, "BNCR5Y2kXFs");
  assert.equal(amarelaArae?.videoTitle, "Arae Makki");

  // Cross-belt exact match: listed under vermelha tutorialVideos, sequence exists on vermelha-ponta-preta
  const beomSonnal = findKibon("vermelha-ponta-preta", "Beom Seogui Sonnal Momtong Makki");
  assert.equal(beomSonnal?.videoId, "hj6DToSwJng");
  assert.equal(beomSonnal?.videoTitle, "Sonnal Makki");

  // Descriptive strings in azul must NEVER be guessed onto combination items
  const azulCombo = findKibon("azul", "Ap Kubi Bande Arae Makki + Baro Momtong Makki");
  assert.equal(azulCombo?.videoId, null);
  assert.equal(azulCombo?.videoTitle, null);

  const azulKickCombo = findKibon("azul", "Olgul Ap Tchagui + Ap Kubi Bande Arae Makki + Baro Momtong Makki");
  assert.equal(azulKickCombo?.videoId, null);
  assert.equal(azulKickCombo?.videoTitle, null);

  const itemsWithVideos = kibonItems.filter((item) => item.videoId !== null);
  assert.equal(itemsWithVideos.length, 24);
});

test("buildInitialGraduationCurriculum seeds Bal Ki Sul onto the 5 entry belts and Poomsae onto all 9 belts, leaving the other 14 categories empty", () => {
  const curriculum = buildInitialGraduationCurriculum();
  const balKiSulPost = getPostBySlug("bal-ki-sul-tecnicas-de-chutes");
  const kibonPost = getPostBySlug("kibon-donjak-faixas-coloridas");
  assert.ok(balKiSulPost);
  assert.ok(kibonPost);

  const balKiSulItems = curriculum.items.filter((item) => item.categoryId === "cat-bal-ki-sul");
  assert.deepEqual(
    balKiSulPost.balKiSulLevels.map((level) => [
      level.slug,
      balKiSulItems.filter((item) => item.beltSlug === level.slug).length,
    ]),
    [
      ["branca", 7],
      ["amarela", 4],
      ["verde", 5],
      ["azul", 5],
      ["vermelha", 5],
    ],
  );
  assert.equal(balKiSulItems.length, 26);

  for (const level of balKiSulPost.balKiSulLevels) {
    const groupItems = balKiSulItems
      .filter((item) => item.beltSlug === level.slug)
      .sort((a, b) => a.order - b.order);

    level.sequences.forEach((sequenceTitle, index) => {
      const item = groupItems[index];
      assert.equal(item.id, `item-bal-ki-sul-${level.slug}-${index}`);
      assert.equal(item.title, sequenceTitle);
      assert.equal(item.subtitle, "");
      assert.equal(item.notes, "");
      assert.equal(item.videoId, null);
      assert.equal(item.videoTitle, null);
      assert.equal(item.imageUrl, null);
      assert.equal(item.imageAlt, null);
      assert.equal(item.archivedAt, null);
      assert.equal(item.originalOrder, null);
    });
  }

  const poomsaeItems = curriculum.items.filter((item) => item.categoryId === "cat-poomsae");
  assert.equal(poomsaeItems.length, 9);
  kibonPost.donjakLevels.forEach((level, index) => {
    const item = poomsaeItems[index];
    assert.equal(item.id, `item-poomsae-${level.slug}-0`);
    assert.equal(item.beltSlug, level.slug);
    assert.equal(item.title, level.form);
    assert.equal(item.subtitle, level.formNote ?? "");
    assert.equal(item.order, 0);
    assert.equal(item.notes, "");
    assert.equal(item.videoId, null);
    assert.equal(item.videoTitle, null);
    assert.equal(item.imageUrl, null);
    assert.equal(item.imageAlt, null);
    assert.equal(item.archivedAt, null);
    assert.equal(item.originalOrder, null);
  });

  const seededCategories = new Set(["cat-kibon-donjak", "cat-bal-ki-sul", "cat-poomsae"]);
  const otherItems = curriculum.items.filter((item) => !seededCategories.has(item.categoryId));
  assert.equal(otherItems.length, 0);

  // Calling buildInitialGraduationCurriculum twice produces identical deterministic IDs
  const secondRun = buildInitialGraduationCurriculum();
  assert.deepEqual(
    secondRun.items.map((item) => item.id),
    curriculum.items.map((item) => item.id),
  );

  const fisico = curriculum.categories.find((category) => category.slug === "fisico");
  const kibon = curriculum.categories.find((category) => category.slug === "kibon-donjak");
  assert.equal(fisico?.cumulative, false);
  assert.equal(kibon?.cumulative, true);
});

test("buildInitialGraduationCurriculum applies legacy donjakOverride levels, tutorial videos, Poomsae fallback, and archive", () => {
  const curriculum = buildInitialGraduationCurriculum({
    donjakOverride: {
      levels: [
        {
          slug: "branca",
          name: "Faixa Branca",
          grade: "10º e 9º gub",
          beltColor: "white",
          sequences: [
            "Movimento Customizado 1",
            "Movimento Customizado 2",
          ],
          tutorialVideos: [
            {
              title: "Aula Customizada",
              videoId: "BNCR5Y2kXFs",
              movements: ["Movimento Customizado 2"],
            },
          ],
        },
        {
          slug: "amarela",
          name: "Faixa Amarela",
          grade: "8º gub",
          beltColor: "yellow",
          form: "Taegeuk Il Jang (Editado)",
          formNote: "Observação customizada",
          sequences: ["Sequência Amarela Editada"],
        },
      ],
      archive: [
        {
          id: "arch-42",
          levelSlug: "branca",
          originalIndex: 3,
          name: "Movimento Arquivado",
          videos: [{ title: "Vídeo Arquivado", videoId: "hj6DToSwJng" }],
          archivedAt: "2026-12-01T10:00:00.000Z",
        },
        {
          id: "arch-43",
          levelSlug: "amarela",
          originalIndex: 1,
          name: "Movimento Arquivado Sem Vídeo",
          archivedAt: "2026-12-02T11:30:00.000Z",
        },
      ],
    },
  });

  const activeKibonBranca = curriculum.items
    .filter(
      (item) =>
        item.categoryId === "cat-kibon-donjak" &&
        item.beltSlug === "branca" &&
        item.archivedAt === null,
    )
    .sort((left, right) => left.order - right.order);
  assert.deepEqual(
    activeKibonBranca.map((item) => [item.title, item.videoId, item.videoTitle]),
    [
      ["Movimento Customizado 1", null, null],
      ["Movimento Customizado 2", "BNCR5Y2kXFs", "Aula Customizada"],
    ],
  );

  const activeKibonAmarela = curriculum.items.filter(
    (item) =>
      item.categoryId === "cat-kibon-donjak" &&
      item.beltSlug === "amarela" &&
      item.archivedAt === null,
  );
  assert.deepEqual(
    activeKibonAmarela.map((item) => item.title),
    ["Sequência Amarela Editada"],
  );

  // Archived Donjak entries imported under cat-kibon-donjak
  const archivedItems = curriculum.items.filter((item) => item.archivedAt !== null);
  assert.equal(archivedItems.length, 2);

  const arch42 = archivedItems.find((item) => item.id === "item-donjak-archived-arch-42");
  assert.deepEqual(arch42, {
    id: "item-donjak-archived-arch-42",
    categoryId: "cat-kibon-donjak",
    beltSlug: "branca",
    title: "Movimento Arquivado",
    subtitle: "",
    notes: "",
    videoId: "hj6DToSwJng",
    videoTitle: "Vídeo Arquivado",
    imageUrl: null,
    imageAlt: null,
    order: 3,
    archivedAt: "2026-12-01T10:00:00.000Z",
    originalOrder: 3,
  });

  const arch43 = archivedItems.find((item) => item.id === "item-donjak-archived-arch-43");
  assert.deepEqual(arch43, {
    id: "item-donjak-archived-arch-43",
    categoryId: "cat-kibon-donjak",
    beltSlug: "amarela",
    title: "Movimento Arquivado Sem Vídeo",
    subtitle: "",
    notes: "",
    videoId: null,
    videoTitle: null,
    imageUrl: null,
    imageAlt: null,
    order: 1,
    archivedAt: "2026-12-02T11:30:00.000Z",
    originalOrder: 1,
  });

  // Poomsae falls back to Markdown form when omitted on override level, and uses override form when provided
  const poomsaeBranca = curriculum.items.find(
    (item) => item.categoryId === "cat-poomsae" && item.beltSlug === "branca",
  );
  const kibonPost = getPostBySlug("kibon-donjak-faixas-coloridas");
  const markdownBranca = kibonPost.donjakLevels.find((level) => level.slug === "branca");
  assert.equal(poomsaeBranca?.title, markdownBranca?.form);
  assert.equal(poomsaeBranca?.subtitle, markdownBranca?.formNote ?? "");

  const poomsaeAmarela = curriculum.items.find(
    (item) => item.categoryId === "cat-poomsae" && item.beltSlug === "amarela",
  );
  assert.equal(poomsaeAmarela?.title, "Taegeuk Il Jang (Editado)");
  assert.equal(poomsaeAmarela?.subtitle, "Observação customizada");
});
