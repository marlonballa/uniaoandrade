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
const { DEFAULT_GRADUATION_BELTS, INITIAL_CATEGORY_NAMES } = loadModule("./constants.ts");
const { GraduationValidationError, createCategory } = loadModule("./rules.ts");
const { parseGraduationAdminAction, applyGraduationAction } = loadModule("./actions.ts");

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

test("parseGraduationAdminAction and applyGraduationAction handle all 15 action types end-to-end", () => {
  let curriculum = createSampleCurriculum();
  const initialCategoryCount = curriculum.categories.length;

  // 1. create-category
  const createCatAction = parseGraduationAdminAction({
    type: "create-category",
    name: "Terminologia",
    description: "Palavras em coreano",
    visible: false,
  });
  curriculum = applyGraduationAction(curriculum, createCatAction);
  const createdCategory = curriculum.categories.find((cat) => cat.slug === "terminologia");
  assert.ok(createdCategory);
  assert.equal(curriculum.categories.length, initialCategoryCount + 1);
  assert.equal(createdCategory.visible, false);

  // 2. update-category
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "update-category",
      categoryId: createdCategory.id,
      patch: { name: "Terminologia Geral", visible: true },
    }),
  );
  assert.equal(
    curriculum.categories.find((cat) => cat.id === createdCategory.id)?.name,
    "Terminologia Geral",
  );
  assert.equal(
    curriculum.categories.find((cat) => cat.id === createdCategory.id)?.visible,
    true,
  );

  // 3. reorder-category
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "reorder-category",
      categoryId: createdCategory.id,
      direction: -1,
    }),
  );
  assert.equal(
    curriculum.categories.find((cat) => cat.id === createdCategory.id)?.order,
    initialCategoryCount - 1,
  );

  // 4. move-category
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "move-category",
      categoryId: createdCategory.id,
      targetIndex: 0,
    }),
  );
  assert.equal(
    curriculum.categories.find((cat) => cat.id === createdCategory.id)?.order,
    0,
  );

  // 5. create-dan
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "create-dan",
      name: "1º Dan",
      grade: "1º Dan",
    }),
  );
  assert.ok(curriculum.belts.some((belt) => belt.slug === "1-dan"));

  // 6. update-dan
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "update-dan",
      beltSlug: "1-dan",
      patch: { name: "Faixa Preta 1º Dan", grade: "1º Dan" },
    }),
  );
  assert.equal(
    curriculum.belts.find((belt) => belt.slug === "1-dan")?.name,
    "Faixa Preta 1º Dan",
  );

  // 7. create-item
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "create-item",
      categoryId: createdCategory.id,
      beltSlug: "1-dan",
      title: "Charyeot",
      subtitle: "Posição de sentido",
      notes: "Manter postura ereta",
      videoId: "https://youtu.be/BNCR5Y2kXFs",
      videoTitle: "Saudação",
      imageUrl: "https://cdn.example.com/charyeot.png",
      imageAlt: "Posição Charyeot",
    }),
  );
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "create-item",
      categoryId: createdCategory.id,
      beltSlug: "1-dan",
      title: "Kyeongnye",
      imageUrl: "/images/kyeongnye.png",
      imageAlt: "Cumprimento",
    }),
  );

  const charyeot = curriculum.items.find((item) => item.title === "Charyeot");
  const kyeongnye = curriculum.items.find((item) => item.title === "Kyeongnye");
  assert.ok(charyeot);
  assert.ok(kyeongnye);
  assert.equal(charyeot.videoId, "BNCR5Y2kXFs");
  assert.equal(charyeot.imageUrl, "https://cdn.example.com/charyeot.png");
  assert.equal(kyeongnye.imageUrl, "/images/kyeongnye.png");

  // 8. update-item (including clearing imageUrl -> clears imageAlt)
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "update-item",
      itemId: charyeot.id,
      patch: {
        subtitle: "Atenção",
        videoId: null,
        imageUrl: null,
      },
    }),
  );
  const updatedCharyeot = curriculum.items.find((item) => item.id === charyeot.id);
  assert.equal(updatedCharyeot?.subtitle, "Atenção");
  assert.equal(updatedCharyeot?.videoId, null);
  assert.equal(updatedCharyeot?.videoTitle, null);
  assert.equal(updatedCharyeot?.imageUrl, null);
  assert.equal(updatedCharyeot?.imageAlt, null);

  // 9. reorder-item
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "reorder-item",
      itemId: kyeongnye.id,
      direction: -1,
    }),
  );
  assert.equal(curriculum.items.find((item) => item.id === kyeongnye.id)?.order, 0);

  // 10. move-item
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "move-item",
      itemId: kyeongnye.id,
      targetIndex: 1,
    }),
  );
  assert.equal(curriculum.items.find((item) => item.id === kyeongnye.id)?.order, 1);

  // 11. archive-item
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "archive-item",
      itemId: kyeongnye.id,
    }),
  );
  assert.ok(curriculum.items.find((item) => item.id === kyeongnye.id)?.archivedAt !== null);

  // 12. restore-item
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "restore-item",
      itemId: kyeongnye.id,
    }),
  );
  assert.equal(curriculum.items.find((item) => item.id === kyeongnye.id)?.archivedAt, null);

  // 13. delete-item
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "delete-item",
      itemId: charyeot.id,
    }),
  );
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "delete-item",
      itemId: kyeongnye.id,
    }),
  );
  assert.equal(curriculum.items.some((item) => item.categoryId === createdCategory.id), false);

  // 14. delete-dan
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "delete-dan",
      beltSlug: "1-dan",
    }),
  );
  assert.equal(curriculum.belts.some((belt) => belt.slug === "1-dan"), false);

  // 15. delete-category
  curriculum = applyGraduationAction(
    curriculum,
    parseGraduationAdminAction({
      type: "delete-category",
      categoryId: createdCategory.id,
    }),
  );
  assert.equal(curriculum.categories.some((cat) => cat.id === createdCategory.id), false);
});

test("parseGraduationAdminAction strictly rejects malformed payloads, invalid direction/targetIndex, and data: or invalid image URLs", () => {
  const invalidPayloads = [
    null,
    undefined,
    "create-category",
    [],
    {},
    { type: "unknown-action" },
    { type: "create-category", name: "   " },
    { type: "update-category", categoryId: "cat-1", patch: null },
    { type: "update-category", categoryId: "", patch: { visible: true } },
    { type: "update-category", categoryId: "cat-1", patch: { visible: "yes" } },
    { type: "reorder-category", categoryId: "cat-1", direction: 0 },
    { type: "reorder-category", categoryId: "cat-1", direction: 2 },
    { type: "move-category", categoryId: "cat-1", targetIndex: -1 },
    { type: "move-category", categoryId: "cat-1", targetIndex: 1.5 },
    { type: "delete-category" },
    { type: "create-dan", name: "1º Dan", grade: "" },
    { type: "update-dan", beltSlug: "1-dan", patch: "invalid" },
    { type: "delete-dan", beltSlug: "" },
    { type: "create-item", categoryId: "cat-1", beltSlug: "branca", title: "" },
    {
      type: "create-item",
      categoryId: "cat-1",
      beltSlug: "branca",
      title: "Movimento",
      imageUrl: "data:image/png;base64,iVBORw0KGgo=",
    },
    {
      type: "create-item",
      categoryId: "cat-1",
      beltSlug: "branca",
      title: "Movimento",
      imageUrl: "javascript:alert(1)",
    },
    {
      type: "create-item",
      categoryId: "cat-1",
      beltSlug: "branca",
      title: "Movimento",
      imageUrl: "foto.jpg",
    },
    {
      type: "update-item",
      itemId: "item-1",
      patch: { imageUrl: "data:image/webp;base64,AAAA" },
    },
    {
      type: "update-item",
      itemId: "item-1",
      patch: { imageUrl: 42 },
    },
    { type: "reorder-item", itemId: "item-1", direction: "1" },
    { type: "move-item", itemId: "item-1", targetIndex: -2 },
    { type: "move-item", itemId: "item-1", targetIndex: Number.NaN },
    { type: "archive-item", itemId: "" },
    { type: "restore-item", itemId: null },
    { type: "delete-item", itemId: 123 },
  ];

  for (const payload of invalidPayloads) {
    assert.throws(
      () => parseGraduationAdminAction(payload),
      (error) =>
        error instanceof GraduationValidationError &&
        error.message.length > 0 &&
        !error.message.includes("\u2014"),
      `Expected payload to fail: ${JSON.stringify(payload)}`,
    );
  }
});

test("parseGraduationAdminAction and applyGraduationAction handle cumulative flag on create-category and update-category", () => {
  const createParsed = parseGraduationAdminAction({
    type: "create-category",
    name: "Teste Físico",
    cumulative: false,
  });
  assert.equal(createParsed.type, "create-category");
  assert.equal(createParsed.cumulative, false);

  const updateParsed = parseGraduationAdminAction({
    type: "update-category",
    categoryId: "cat-fisico",
    patch: { cumulative: false },
  });
  assert.equal(updateParsed.type, "update-category");
  assert.equal(updateParsed.patch.cumulative, false);

  assert.throws(
    () =>
      parseGraduationAdminAction({
        type: "create-category",
        name: "Teste",
        cumulative: "nao",
      }),
    GraduationValidationError,
  );
  assert.throws(
    () =>
      parseGraduationAdminAction({
        type: "update-category",
        categoryId: "cat-fisico",
        patch: { cumulative: 0 },
      }),
    GraduationValidationError,
  );
});
