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
const {
  DEFAULT_GRADUATION_BELTS,
  INITIAL_CATEGORY_NAMES,
  GRADUATION_MIGRATED_BLOG_SLUGS,
  GRADUATION_STORAGE_KEY,
  STUDY_CHECKLIST_STORAGE_KEY,
  MAX_LOCAL_IMAGE_BYTES,
} = loadModule("./constants.ts");
const {
  GraduationValidationError,
  slugifyGraduationName,
  extractYouTubeVideoId,
  validatePersistedImageUrl,
  getBeltIndex,
  buildCumulativeExamView,
  buildCategoryProgressionView,
  createDanBelt,
  updateDanBelt,
  deleteDanBelt,
  createCategory,
  updateCategory,
  reorderCategory,
  moveCategoryToIndex,
  deleteCategory,
  createItem,
  updateItem,
  reorderItem,
  moveItemToIndex,
  archiveItem,
  restoreItem,
  permanentlyDeleteItem,
  getItemVideoIds,
} = loadModule("./rules.ts");

function createSampleCurriculum() {
  let curriculum = {
    schemaVersion: 1,
    belts: DEFAULT_GRADUATION_BELTS.map((belt) => ({ ...belt })),
    categories: [],
    items: [],
  };

  for (const name of INITIAL_CATEGORY_NAMES) {
    curriculum = createCategory(curriculum, { name }).curriculum;
  }

  return curriculum;
}

function getCategoryId(curriculum, slug) {
  const category = curriculum.categories.find((entry) => entry.slug === slug);
  assert.ok(category, `Expected category ${slug} to exist`);
  return category.id;
}

test("constants define the 9 colored belts and 17 categories in exact order", () => {
  assert.equal(DEFAULT_GRADUATION_BELTS.length, 9);
  assert.deepEqual(
    DEFAULT_GRADUATION_BELTS.map((belt) => [belt.slug, belt.name, belt.grade, belt.beltColor, belt.order, belt.isCustomDan]),
    [
      ["branca", "Branca", "10º e 9º gub", "white", 0, false],
      ["amarela", "Amarela", "8º gub", "yellow", 1, false],
      ["amarela-ponta-verde", "Amarela ponta verde", "7º gub", "yellow-green", 2, false],
      ["verde", "Verde", "6º gub", "green", 3, false],
      ["verde-ponta-azul", "Verde ponta azul", "5º gub", "green-blue", 4, false],
      ["azul", "Azul", "4º gub", "blue", 5, false],
      ["azul-ponta-vermelha", "Azul ponta vermelha", "3º gub", "blue-red", 6, false],
      ["vermelha", "Vermelha", "2º gub", "red", 7, false],
      ["vermelha-ponta-preta", "Vermelha ponta preta", "1º gub", "red-black", 8, false],
    ],
  );

  assert.equal(INITIAL_CATEGORY_NAMES.length, 17);
  assert.deepEqual([...INITIAL_CATEGORY_NAMES], [
    "Físico",
    "Bal Ki Sul",
    "Timeo Bal Ki Sul",
    "Son Ki Sul",
    "Ho Shin Sul",
    "Kibon Jase",
    "Kibon Donjak",
    "Ia Sok Derion",
    "Sam Bo Derion",
    "Poomsae",
    "Kyukpa",
    "Jaiu Kibon",
    "Kyorugi",
    "Partes do Corpo",
    "Contagem (em Coreano)",
    "Pontos Vitais",
    "Filosofia do Taekwondo",
  ]);

  assert.deepEqual(GRADUATION_MIGRATED_BLOG_SLUGS, {
    "kibon-donjak-faixas-coloridas": "kibon-donjak",
    "bal-ki-sul-tecnicas-de-chutes": "bal-ki-sul",
  });
  assert.equal(GRADUATION_STORAGE_KEY, "uniao-andrade:graduation-curriculum:v1");
  assert.equal(STUDY_CHECKLIST_STORAGE_KEY, "uniao-andrade:graduation-study-checklist:v1");
  assert.equal(MAX_LOCAL_IMAGE_BYTES, 500 * 1024);
});

test("slugifyGraduationName and extractYouTubeVideoId handle accents, URLs, and invalid inputs", () => {
  assert.equal(slugifyGraduationName("Físico"), "fisico");
  assert.equal(slugifyGraduationName("Contagem (em Coreano)"), "contagem-em-coreano");
  assert.equal(slugifyGraduationName("1º Dan"), "1-dan");

  assert.equal(extractYouTubeVideoId("BNCR5Y2kXFs"), "BNCR5Y2kXFs");
  assert.equal(extractYouTubeVideoId("https://youtu.be/BNCR5Y2kXFs?t=12"), "BNCR5Y2kXFs");
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/watch?v=hj6DToSwJng&feature=share"), "hj6DToSwJng");
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/embed/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/live/dQw4w9WgXcQ"), "dQw4w9WgXcQ");

  assert.equal(extractYouTubeVideoId(""), null);
  assert.equal(extractYouTubeVideoId("short"), null);
  assert.equal(extractYouTubeVideoId("https://vimeo.com/12345678901"), null);
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/watch?v=invalid"), null);
});

test("Dans CRUD creates custom black belts, applies cumulative exam view, updates, and safely deletes", () => {
  let curriculum = createSampleCurriculum();
  const kibonId = getCategoryId(curriculum, "kibon-donjak");
  const poomsaeId = getCategoryId(curriculum, "poomsae");

  curriculum = createItem(curriculum, {
    categoryId: kibonId,
    beltSlug: "branca",
    title: "Ap Kubi Bande Arae Makki",
  }).curriculum;
  curriculum = createItem(curriculum, {
    categoryId: poomsaeId,
    beltSlug: "vermelha-ponta-preta",
    title: "Taegeuk Pal Jang",
  }).curriculum;

  const created = createDanBelt(curriculum, { name: "1º Dan", grade: "1º Dan" });
  curriculum = created.curriculum;
  assert.equal(created.belt.slug, "1-dan");
  assert.equal(created.belt.beltColor, "black");
  assert.equal(created.belt.isCustomDan, true);
  assert.equal(created.belt.order, 9);
  assert.equal(getBeltIndex(curriculum.belts, "1-dan"), 9);

  const danItem = createItem(curriculum, {
    categoryId: poomsaeId,
    beltSlug: "1-dan",
    title: "Koryo",
  });
  curriculum = danItem.curriculum;

  const exam = buildCumulativeExamView(curriculum, "1-dan");
  assert.equal(exam.targetBelt.slug, "1-dan");
  assert.equal(exam.totalCount, 3);
  assert.equal(exam.newCount, 1);
  assert.equal(exam.previousCount, 2);
  assert.deepEqual(
    exam.groups.flatMap((group) => group.items.map((entry) => [entry.item.title, entry.originBelt.slug, entry.isNewInTargetBelt])),
    [
      ["Ap Kubi Bande Arae Makki", "branca", false],
      ["Taegeuk Pal Jang", "vermelha-ponta-preta", false],
      ["Koryo", "1-dan", true],
    ],
  );

  curriculum = updateDanBelt(curriculum, "1-dan", { name: "Preta 1º Dan", grade: "1º Dan" });
  assert.equal(curriculum.belts.find((belt) => belt.slug === "1-dan")?.name, "Preta 1º Dan");

  assert.throws(() => deleteDanBelt(curriculum, "branca"), GraduationValidationError);
  assert.throws(() => deleteDanBelt(curriculum, "1-dan"), GraduationValidationError);

  curriculum = archiveItem(curriculum, danItem.item.id);
  curriculum = deleteDanBelt(curriculum, "1-dan");
  assert.equal(curriculum.belts.some((belt) => belt.slug === "1-dan"), false);
  assert.equal(curriculum.items.some((item) => item.id === danItem.item.id), false);
});

test("buildCumulativeExamView orders belts and items, handles scopes, hides empty/hidden categories, and searches accent-insensitively", () => {
  let curriculum = createSampleCurriculum();
  const balKiSulId = getCategoryId(curriculum, "bal-ki-sul");
  const poomsaeId = getCategoryId(curriculum, "poomsae");
  const fisicoId = getCategoryId(curriculum, "fisico");

  curriculum = updateCategory(curriculum, fisicoId, { visible: false });
  curriculum = createItem(curriculum, {
    categoryId: fisicoId,
    beltSlug: "branca",
    title: "Flexão de braços",
  }).curriculum;

  curriculum = createItem(curriculum, {
    categoryId: balKiSulId,
    beltSlug: "amarela",
    title: "Bandal Tchagui",
    subtitle: "Chute semicircular",
  }).curriculum;
  curriculum = createItem(curriculum, {
    categoryId: balKiSulId,
    beltSlug: "branca",
    title: "Ap Tchagui",
    subtitle: "Chute frontal",
  }).curriculum;
  curriculum = createItem(curriculum, {
    categoryId: balKiSulId,
    beltSlug: "verde",
    title: "Yop Tchagui",
    notes: "Defesa lateral com a faca do pé",
  }).curriculum;
  curriculum = createItem(curriculum, {
    categoryId: balKiSulId,
    beltSlug: "azul",
    title: "Dwit Tchagui",
  }).curriculum;

  curriculum = createItem(curriculum, {
    categoryId: poomsaeId,
    beltSlug: "amarela-ponta-verde",
    title: "Taegeuk Il Jang",
    subtitle: "Primeiro Taegeuk",
  }).curriculum;

  const summary = buildCumulativeExamView(curriculum, "verde");
  assert.equal(summary.targetBelt.slug, "verde");
  assert.equal(summary.scope, "cumulative");
  assert.equal(summary.totalCount, 4);
  assert.equal(summary.newCount, 1);
  assert.equal(summary.previousCount, 3);
  assert.equal(summary.hiddenEmptyVisibleCategoriesCount, 14);
  assert.deepEqual(
    summary.groups.map((group) => group.category.slug),
    ["bal-ki-sul", "poomsae"],
  );
  assert.deepEqual(
    summary.groups[0].items.map((entry) => [
      entry.sequenceNumber,
      entry.item.title,
      entry.originBelt.slug,
      entry.isNewInTargetBelt,
    ]),
    [
      [1, "Ap Tchagui", "branca", false],
      [2, "Bandal Tchagui", "amarela", false],
      [3, "Yop Tchagui", "verde", true],
    ],
  );

  const newOnly = buildCumulativeExamView(curriculum, "verde", { scope: "new-only" });
  assert.equal(newOnly.totalCount, 1);
  assert.equal(newOnly.newCount, 1);
  assert.equal(newOnly.previousCount, 0);
  assert.deepEqual(
    newOnly.groups.map((group) => group.items.map((entry) => entry.item.title)),
    [["Yop Tchagui"]],
  );

  const searchTaegeuk = buildCumulativeExamView(curriculum, "verde", { query: "TAEGEÚK" });
  assert.equal(searchTaegeuk.totalCount, 1);
  assert.equal(searchTaegeuk.groups[0].items[0].item.title, "Taegeuk Il Jang");

  const searchDefesa = buildCumulativeExamView(curriculum, "verde", { query: "defesa" });
  assert.equal(searchDefesa.totalCount, 1);
  assert.equal(searchDefesa.groups[0].items[0].item.title, "Yop Tchagui");

  const searchSubtitle = buildCumulativeExamView(curriculum, "verde", { query: "semicírcular" });
  assert.equal(searchSubtitle.totalCount, 1);
  assert.equal(searchSubtitle.groups[0].items[0].item.title, "Bandal Tchagui");

  const searchAccent = buildCumulativeExamView(curriculum, "verde", { query: "pe" });
  assert.equal(searchAccent.totalCount, 1);
  assert.equal(searchAccent.groups[0].items[0].item.title, "Yop Tchagui");
});

test("buildCategoryProgressionView returns only belts with active items ordered by belt and item order", () => {
  let curriculum = createSampleCurriculum();
  const balKiSulId = getCategoryId(curriculum, "bal-ki-sul");

  const first = createItem(curriculum, {
    categoryId: balKiSulId,
    beltSlug: "verde",
    title: "Yop Tchagui",
  });
  curriculum = first.curriculum;
  curriculum = createItem(curriculum, {
    categoryId: balKiSulId,
    beltSlug: "branca",
    title: "Ap Olligi",
  }).curriculum;
  const third = createItem(curriculum, {
    categoryId: balKiSulId,
    beltSlug: "branca",
    title: "Ap Tchagui",
  });
  curriculum = third.curriculum;
  curriculum = reorderItem(curriculum, third.item.id, -1);
  curriculum = archiveItem(curriculum, first.item.id);

  const progression = buildCategoryProgressionView(curriculum, balKiSulId);
  assert.deepEqual(
    progression.map((group) => [group.belt.slug, group.items.map((item) => item.title)]),
    [["branca", ["Ap Tchagui", "Ap Olligi"]]],
  );
});

test("category CRUD maintains contiguous order, rejects duplicate slugs/names, and enforces safe delete", () => {
  let curriculum = createSampleCurriculum();
  const initialCount = curriculum.categories.length;

  assert.throws(() => createCategory(curriculum, { name: "FÍSICO" }), GraduationValidationError);
  assert.throws(() => createCategory(curriculum, { name: "Fisico" }), GraduationValidationError);

  const created = createCategory(curriculum, {
    name: "Terminologia Coreana",
    description: "Expressões do dojang",
    visible: false,
  });
  curriculum = created.curriculum;
  assert.equal(curriculum.categories.length, initialCount + 1);
  assert.equal(created.category.order, initialCount);
  assert.equal(created.category.visible, false);

  curriculum = moveCategoryToIndex(curriculum, created.category.id, 0);
  assert.deepEqual(
    curriculum.categories.map((category) => category.order),
    Array.from({ length: curriculum.categories.length }, (_, index) => index),
  );
  assert.equal(curriculum.categories[0].id, created.category.id);

  curriculum = reorderCategory(curriculum, created.category.id, 1);
  assert.equal(curriculum.categories[1].id, created.category.id);
  assert.throws(() => updateCategory(curriculum, created.category.id, { name: "Poomsae" }), GraduationValidationError);

  const activeItem = createItem(curriculum, {
    categoryId: created.category.id,
    beltSlug: "branca",
    title: "Charyeot",
  });
  curriculum = activeItem.curriculum;
  assert.throws(() => deleteCategory(curriculum, created.category.id), GraduationValidationError);

  curriculum = archiveItem(curriculum, activeItem.item.id);
  curriculum = deleteCategory(curriculum, created.category.id);
  assert.equal(curriculum.categories.some((category) => category.id === created.category.id), false);
  assert.equal(curriculum.items.some((item) => item.categoryId === created.category.id), false);
  assert.deepEqual(
    curriculum.categories.map((category) => category.order),
    Array.from({ length: curriculum.categories.length }, (_, index) => index),
  );
});

test("item CRUD enforces per-(category, belt, title) uniqueness and normalizes order across moves", () => {
  let curriculum = createSampleCurriculum();
  const kibonId = getCategoryId(curriculum, "kibon-donjak");

  const b1 = createItem(curriculum, {
    categoryId: kibonId,
    beltSlug: "branca",
    title: "Ap Kubi Bande Olgul Makki",
  });
  curriculum = b1.curriculum;

  assert.throws(
    () =>
      createItem(curriculum, {
        categoryId: kibonId,
        beltSlug: "branca",
        title: "  ap kubi bande olgul makki ",
      }),
    GraduationValidationError,
  );

  const a1 = createItem(curriculum, {
    categoryId: kibonId,
    beltSlug: "amarela",
    title: "Ap Kubi Bande Olgul Makki",
  });
  curriculum = a1.curriculum;

  const b2 = createItem(curriculum, {
    categoryId: kibonId,
    beltSlug: "branca",
    title: "Ap Kubi Bande Arae Makki",
  });
  curriculum = b2.curriculum;

  const b3 = createItem(curriculum, {
    categoryId: kibonId,
    beltSlug: "branca",
    title: "Ap Kubi Bande Momtong Jireugui",
  });
  curriculum = b3.curriculum;

  assert.throws(
    () => updateItem(curriculum, b1.item.id, { beltSlug: "amarela" }),
    GraduationValidationError,
  );

  curriculum = moveItemToIndex(curriculum, b3.item.id, 0);
  const brancaOrdersBeforeMove = curriculum.items
    .filter((item) => item.categoryId === kibonId && item.beltSlug === "branca" && item.archivedAt === null)
    .sort((left, right) => left.order - right.order);
  assert.deepEqual(
    brancaOrdersBeforeMove.map((item) => [item.id, item.order]),
    [
      [b3.item.id, 0],
      [b1.item.id, 1],
      [b2.item.id, 2],
    ],
  );

  curriculum = updateItem(curriculum, b2.item.id, {
    beltSlug: "amarela",
    videoId: "https://youtu.be/BNCR5Y2kXFs",
    videoTitle: "Arae Makki",
  });

  const brancaAfterMove = curriculum.items
    .filter((item) => item.categoryId === kibonId && item.beltSlug === "branca" && item.archivedAt === null)
    .sort((left, right) => left.order - right.order);
  const amarelaAfterMove = curriculum.items
    .filter((item) => item.categoryId === kibonId && item.beltSlug === "amarela" && item.archivedAt === null)
    .sort((left, right) => left.order - right.order);

  assert.deepEqual(
    brancaAfterMove.map((item) => [item.id, item.order]),
    [
      [b3.item.id, 0],
      [b1.item.id, 1],
    ],
  );
  assert.deepEqual(
    amarelaAfterMove.map((item) => [item.id, item.order]),
    [
      [a1.item.id, 0],
      [b2.item.id, 1],
    ],
  );
  assert.equal(amarelaAfterMove[1].videoId, "BNCR5Y2kXFs");
  assert.equal(amarelaAfterMove[1].videoTitle, "Arae Makki");
});

test("archiveItem, restoreItem, and permanentlyDeleteItem preserve originalOrder, clamp on restore, and block title collisions", () => {
  let curriculum = createSampleCurriculum();
  const kibonId = getCategoryId(curriculum, "kibon-donjak");

  const first = createItem(curriculum, { categoryId: kibonId, beltSlug: "branca", title: "Movimento 1" });
  curriculum = first.curriculum;
  const second = createItem(curriculum, { categoryId: kibonId, beltSlug: "branca", title: "Movimento 2" });
  curriculum = second.curriculum;
  const third = createItem(curriculum, { categoryId: kibonId, beltSlug: "branca", title: "Movimento 3" });
  curriculum = third.curriculum;

  curriculum = archiveItem(curriculum, third.item.id, "2026-12-10T12:00:00.000Z");
  const archivedThird = curriculum.items.find((item) => item.id === third.item.id);
  assert.equal(archivedThird?.originalOrder, 2);
  assert.equal(archivedThird?.archivedAt, "2026-12-10T12:00:00.000Z");

  curriculum = archiveItem(curriculum, second.item.id, "2026-12-10T12:05:00.000Z");
  curriculum = restoreItem(curriculum, third.item.id);

  const activeAfterClampedRestore = curriculum.items
    .filter((item) => item.categoryId === kibonId && item.beltSlug === "branca" && item.archivedAt === null)
    .sort((left, right) => left.order - right.order);
  assert.deepEqual(
    activeAfterClampedRestore.map((item) => [item.id, item.order]),
    [
      [first.item.id, 0],
      [third.item.id, 1],
    ],
  );
  assert.equal(activeAfterClampedRestore[1].originalOrder, null);
  assert.equal(activeAfterClampedRestore[1].archivedAt, null);

  curriculum = createItem(curriculum, { categoryId: kibonId, beltSlug: "branca", title: "Movimento 2" }).curriculum;
  assert.throws(() => restoreItem(curriculum, second.item.id), GraduationValidationError);

  curriculum = permanentlyDeleteItem(curriculum, second.item.id);
  assert.equal(curriculum.items.some((item) => item.id === second.item.id), false);
});

test("validatePersistedImageUrl allows safe persisted URLs and rejects data URLs, invalid schemes, and oversized strings", () => {
  assert.equal(validatePersistedImageUrl(null), null);
  assert.equal(validatePersistedImageUrl(undefined), null);
  assert.equal(validatePersistedImageUrl(""), null);
  assert.equal(validatePersistedImageUrl("   "), null);
  assert.equal(
    validatePersistedImageUrl("  https://cdn.example.com/imagens/chute.png  "),
    "https://cdn.example.com/imagens/chute.png",
  );
  assert.equal(
    validatePersistedImageUrl("http://localhost:3000/uploads/movimento.webp"),
    "http://localhost:3000/uploads/movimento.webp",
  );
  assert.equal(
    validatePersistedImageUrl("/images/graduacao/arae-makki.jpg"),
    "/images/graduacao/arae-makki.jpg",
  );

  const oversizedUrl = `https://cdn.example.com/${"a".repeat(2040)}.png`;
  for (const invalidUrl of [
    "data:image/png;base64,iVBORw0KGgo=",
    "DATA:image/jpeg;base64,AAAA",
    "javascript:alert(1)",
    "foto.jpg",
    "ftp://cdn.example.com/foto.png",
    "//evil.example.com/foto.png",
    "https://",
    "http://[invalid",
    oversizedUrl,
  ]) {
    assert.throws(
      () => validatePersistedImageUrl(invalidUrl),
      (error) =>
        error instanceof GraduationValidationError &&
        error.message.length > 0 &&
        !error.message.includes("\u2014"),
    );
  }
});

test("updateItem clears orphan videoTitle when videoId is null and clears imageAlt when imageUrl is null", () => {
  let curriculum = createSampleCurriculum();
  const kibonId = getCategoryId(curriculum, "kibon-donjak");

  const created = createItem(curriculum, {
    categoryId: kibonId,
    beltSlug: "branca",
    title: "Ap Kubi Bande Arae Makki",
    videoId: "BNCR5Y2kXFs",
    videoTitle: "Arae Makki",
    imageUrl: "https://cdn.example.com/arae.png",
    imageAlt: "Defesa baixa",
  });
  curriculum = created.curriculum;

  curriculum = updateItem(curriculum, created.item.id, {
    videoId: null,
    videoTitle: "Titulo solto sem video",
    imageUrl: null,
    imageAlt: "Texto alternativo solto",
  });
  let updated = curriculum.items.find((item) => item.id === created.item.id);
  assert.equal(updated?.videoId, null);
  assert.equal(updated?.videoTitle, null);
  assert.equal(updated?.imageUrl, null);
  assert.equal(updated?.imageAlt, null);

  // Providing a new valid videoId or imageUrl keeps the accompanying metadata
  curriculum = updateItem(curriculum, created.item.id, {
    videoId: "hj6DToSwJng",
    videoTitle: "Sonnal Makki",
    imageUrl: "/images/sonnal.png",
    imageAlt: "Defesa com faca da mao",
  });
  updated = curriculum.items.find((item) => item.id === created.item.id);
  assert.equal(updated?.videoId, "hj6DToSwJng");
  assert.equal(updated?.videoTitle, "Sonnal Makki");
  assert.equal(updated?.imageUrl, "/images/sonnal.png");
  assert.equal(updated?.imageAlt, "Defesa com faca da mao");

  // Removing only videoId clears videoTitle while preserving image fields
  curriculum = updateItem(curriculum, created.item.id, { videoId: "" });
  updated = curriculum.items.find((item) => item.id === created.item.id);
  assert.equal(updated?.videoId, null);
  assert.equal(updated?.videoTitle, null);
  assert.equal(updated?.imageUrl, "/images/sonnal.png");
  assert.equal(updated?.imageAlt, "Defesa com faca da mao");
});

test("createDanBelt disambiguates slug when an earlier Dan was renamed, while still rejecting duplicate display names", () => {
  let curriculum = createSampleCurriculum();

  const first = createDanBelt(curriculum, { name: "1º Dan", grade: "1º Dan" });
  curriculum = first.curriculum;
  assert.equal(first.belt.slug, "1-dan");

  curriculum = updateDanBelt(curriculum, "1-dan", { name: "Preta 1º Dan", grade: "1º Dan" });

  assert.throws(
    () => createDanBelt(curriculum, { name: "  preta 1º dan ", grade: "1º Dan" }),
    GraduationValidationError,
  );

  const second = createDanBelt(curriculum, { name: "1º Dan", grade: "1º Dan" });
  curriculum = second.curriculum;
  assert.equal(second.belt.slug, "1-dan-2");
  assert.equal(second.belt.name, "1º Dan");

  assert.throws(
    () => createDanBelt(curriculum, { name: "1º Dan", grade: "1º Dan" }),
    GraduationValidationError,
  );

  curriculum = updateDanBelt(curriculum, "1-dan-2", { name: "Preta 2º Dan", grade: "2º Dan" });
  const third = createDanBelt(curriculum, { name: "1º Dan", grade: "1º Dan" });
  assert.equal(third.belt.slug, "1-dan-3");
});

test("permanentlyDeleteItem on an active middle item reindexes active siblings 0..n-1", () => {
  let curriculum = createSampleCurriculum();
  const kibonId = getCategoryId(curriculum, "kibon-donjak");

  const first = createItem(curriculum, { categoryId: kibonId, beltSlug: "branca", title: "Item A" });
  curriculum = first.curriculum;
  const middle = createItem(curriculum, { categoryId: kibonId, beltSlug: "branca", title: "Item B" });
  curriculum = middle.curriculum;
  const last = createItem(curriculum, { categoryId: kibonId, beltSlug: "branca", title: "Item C" });
  curriculum = last.curriculum;

  curriculum = permanentlyDeleteItem(curriculum, middle.item.id);
  const activeSiblings = curriculum.items
    .filter((item) => item.categoryId === kibonId && item.beltSlug === "branca" && item.archivedAt === null)
    .sort((left, right) => left.order - right.order);

  assert.deepEqual(
    activeSiblings.map((item) => [item.id, item.order]),
    [
      [first.item.id, 0],
      [last.item.id, 1],
    ],
  );
});

test("non-cumulative category shows only target belt items regardless of cumulative scope and toggles cleanly", () => {
  let curriculum = createSampleCurriculum();
  const fisicoId = getCategoryId(curriculum, "fisico");
  const kibonId = getCategoryId(curriculum, "kibon-donjak");

  curriculum = updateCategory(curriculum, fisicoId, { cumulative: false });
  assert.equal(
    curriculum.categories.find((category) => category.id === fisicoId)?.cumulative,
    false,
  );

  curriculum = createItem(curriculum, {
    categoryId: fisicoId,
    beltSlug: "branca",
    title: "15 flexões",
  }).curriculum;
  curriculum = createItem(curriculum, {
    categoryId: fisicoId,
    beltSlug: "verde",
    title: "35 flexões",
  }).curriculum;
  curriculum = createItem(curriculum, {
    categoryId: kibonId,
    beltSlug: "branca",
    title: "Arae Makki",
  }).curriculum;
  curriculum = createItem(curriculum, {
    categoryId: kibonId,
    beltSlug: "verde",
    title: "Hansonnal Makki",
  }).curriculum;

  // On Verde: Fisico shows ONLY Verde's 35 flexoes (not Branca's 15 flexoes); Kibon Donjak stacks both!
  const verdeView = buildCumulativeExamView(curriculum, "verde", { scope: "cumulative" });
  const fisicoGroup = verdeView.groups.find((group) => group.category.id === fisicoId);
  const kibonGroup = verdeView.groups.find((group) => group.category.id === kibonId);
  assert.ok(fisicoGroup);
  assert.ok(kibonGroup);
  assert.deepEqual(
    fisicoGroup.items.map((entry) => entry.item.title),
    ["35 flexões"],
  );
  assert.equal(fisicoGroup.previousCount, 0);
  assert.equal(fisicoGroup.newCount, 1);
  assert.deepEqual(
    kibonGroup.items.map((entry) => entry.item.title),
    ["Arae Makki", "Hansonnal Makki"],
  );

  // On Amarela (no Fisico item for Amarela): Fisico is hidden even though Branca has one!
  const amarelaView = buildCumulativeExamView(curriculum, "amarela", { scope: "cumulative" });
  assert.equal(
    amarelaView.groups.find((group) => group.category.id === fisicoId),
    undefined,
  );

  // Creating a new category defaults cumulative to true, and supports cumulative: false
  const createdNonCumulative = createCategory(curriculum, {
    name: "Teste Físico Avançado",
    cumulative: false,
  });
  assert.equal(createdNonCumulative.category.cumulative, false);
  const createdDefault = createCategory(createdNonCumulative.curriculum, {
    name: "Defesa Pessoal Extra",
  });
  assert.equal(createdDefault.category.cumulative, true);
});

test("itens aceitam vários vídeos: extras sem repetição, primeiro extra vira principal sem vídeo principal", () => {
  const base = createSampleCurriculum();
  const categoryId = base.categories[0].id;
  const created = createItem(base, {
    categoryId,
    beltSlug: "branca",
    title: "Movimento com vários vídeos",
    videoId: "https://youtu.be/AAAAAAAAAAA",
    extraVideoIds: ["https://www.youtube.com/watch?v=BBBBBBBBBBB", "AAAAAAAAAAA", " ", "BBBBBBBBBBB"],
  });
  assert.equal(created.item.videoId, "AAAAAAAAAAA");
  assert.deepEqual(created.item.extraVideoIds, ["BBBBBBBBBBB"]);
  assert.deepEqual(getItemVideoIds(created.item), ["AAAAAAAAAAA", "BBBBBBBBBBB"]);

  const removedMain = updateItem(created.curriculum, created.item.id, { videoId: null, videoTitle: null });
  const promoted = removedMain.items.find((item) => item.id === created.item.id);
  assert.equal(promoted.videoId, "BBBBBBBBBBB");
  assert.deepEqual(promoted.extraVideoIds, []);

  assert.throws(
    () => updateItem(created.curriculum, created.item.id, { extraVideoIds: ["não é vídeo"] }),
    GraduationValidationError,
  );
  assert.deepEqual(getItemVideoIds({ videoId: "CCCCCCCCCCC" }), ["CCCCCCCCCCC"]);
});
