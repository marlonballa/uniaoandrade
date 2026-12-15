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

if (
  !fs.existsSync(path.join(originalCwd, "content", "blog")) &&
  fs.existsSync(path.join(frontendDirectory, "content", "blog"))
) {
  process.chdir(frontendDirectory);
  changedCwd = true;
}

after(() => {
  if (changedCwd) {
    process.chdir(originalCwd);
  }
});

const SERVER_ONLY_STUB = path.join(testDirectory, "__stub_server_only__.cjs");
const DATABASE_STUB = path.join(testDirectory, "__stub_database__.cjs");

let activeStubSqlFactory = () => {
  throw new Error("Unexpected getSql() call without configured mock.");
};

const serverOnlyModule = new Module(SERVER_ONLY_STUB);
serverOnlyModule.filename = SERVER_ONLY_STUB;
serverOnlyModule.exports = {};
serverOnlyModule.loaded = true;
Module._cache[SERVER_ONLY_STUB] = serverOnlyModule;

const databaseStubModule = new Module(DATABASE_STUB);
databaseStubModule.filename = DATABASE_STUB;
databaseStubModule.exports = {
  getSql: () => activeStubSqlFactory(),
};
databaseStubModule.loaded = true;
Module._cache[DATABASE_STUB] = databaseStubModule;

const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function resolveGraduationDbAliases(request, parent, isMain, options) {
  if (request === "server-only") {
    return SERVER_ONLY_STUB;
  }
  if (request === "@/lib/open-andrade/database") {
    return DATABASE_STUB;
  }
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
const { GraduationValidationError } = loadModule("./rules.ts");
const {
  GraduationConflictError,
  GraduationDatabaseUnavailableError,
  createGraduationRepository,
  executeGraduationAdminAction,
  getPublicGraduationCurriculum,
  isGraduationDatabaseConfigured,
  readGraduationCurriculumFromDb,
} = loadModule("./db.ts");

function normalizeSqlText(strings) {
  return strings
    .map((part, index) => (index < strings.length - 1 ? `${part}$${index + 1}` : part))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function createPgError(code, message, constraint) {
  const error = new Error(message);
  error.code = code;
  if (constraint) {
    error.constraint = constraint;
  }
  return error;
}

function createInMemoryNeonMock(options = {}) {
  const state = {
    belts: new Map(),
    categories: new Map(),
    items: new Map(),
    hasLegacyTable: options.hasLegacyTable ?? false,
    legacyRow: options.legacyRow ?? null,
    ddlStatements: [],
    standaloneQueries: [],
    transactions: [],
    nextTransactionError: null,
    nextReadError: null,
  };

  for (const belt of options.initialBelts ?? []) {
    state.belts.set(belt.slug, { ...belt });
  }
  for (const category of options.initialCategories ?? []) {
    state.categories.set(category.id, { ...category });
  }
  for (const item of options.initialItems ?? []) {
    state.items.set(item.id, { ...item });
  }

  function cloneSnapshot() {
    return {
      belts: new Map([...state.belts.entries()].map(([k, v]) => [k, { ...v }])),
      categories: new Map([...state.categories.entries()].map(([k, v]) => [k, { ...v }])),
      items: new Map([...state.items.entries()].map(([k, v]) => [k, { ...v }])),
    };
  }

  function restoreSnapshot(snapshot) {
    state.belts = snapshot.belts;
    state.categories = snapshot.categories;
    state.items = snapshot.items;
  }

  function executeStatement(text, values) {
    const upper = text.toUpperCase();

    if (upper === "BEGIN" || upper === "COMMIT" || upper === "ROLLBACK") {
      throw new Error(`Manual ${upper} must never be used over Neon HTTP.`);
    }

    if (upper.startsWith("CREATE TABLE") || upper.startsWith("CREATE INDEX") || upper.startsWith("CREATE UNIQUE INDEX")) {
      state.ddlStatements.push(text);
      return [];
    }

    if (upper.includes("PG_ADVISORY_XACT_LOCK")) {
      return [{ pg_advisory_xact_lock: "" }];
    }

    if (upper.includes("FROM PUBLIC.BLOG_DONJAK_EDITOR_STATE")) {
      if (!state.hasLegacyTable) {
        throw createPgError("42P01", 'relation "public.blog_donjak_editor_state" does not exist');
      }
      if (!state.legacyRow) {
        return [];
      }
      return [{ state: state.legacyRow }];
    }

    if (upper.includes("FROM INFORMATION_SCHEMA.COLUMNS")) {
      return state.missingCumulativeColumn ? [] : [{ column_name: "cumulative" }];
    }

    if (upper.startsWith("ALTER TABLE PUBLIC.GRADUATION_BELTS")) {
      return [];
    }

    if (upper.includes("SET EDITED_AT = NOW(), EDITED_BY =")) {
      const [actor, id] = values;
      const table = upper.includes("GRADUATION_ITEMS") ? state.items : upper.includes("GRADUATION_CATEGORIES") ? state.categories : state.belts;
      const row = table.get(id);
      if (row) table.set(id, { ...row, edited_at: new Date().toISOString(), edited_by: actor });
      return [];
    }

    if (upper.startsWith("INSERT INTO PUBLIC.GRADUATION_SYNC")) {
      state.revision = (state.revision ?? 0) + 1;
      return [];
    }

    if (upper.startsWith("SELECT REVISION FROM PUBLIC.GRADUATION_SYNC")) {
      return state.revision ? [{ revision: state.revision }] : [];
    }

    if (upper.startsWith("ALTER TABLE PUBLIC.GRADUATION_ITEMS")) {
      state.ddlStatements.push(text);
      return [];
    }

    if (upper.startsWith("ALTER TABLE PUBLIC.GRADUATION_CATEGORIES")) {
      state.missingCumulativeColumn = false;
      for (const [id, cat] of state.categories.entries()) {
        if (cat.cumulative === undefined) {
          state.categories.set(id, { ...cat, cumulative: true });
        }
      }
      return [];
    }

    if (upper.startsWith("UPDATE PUBLIC.GRADUATION_CATEGORIES SET CUMULATIVE = FALSE")) {
      for (const [id, cat] of state.categories.entries()) {
        if (cat.slug === "fisico") {
          state.categories.set(id, { ...cat, cumulative: false });
        }
      }
      return [];
    }

    if (upper.startsWith("SELECT SLUG FROM PUBLIC.GRADUATION_BELTS LIMIT 1")) {
      const first = [...state.belts.values()][0];
      return first ? [{ slug: first.slug }] : [];
    }

    if (upper.startsWith("SELECT") && upper.includes("FROM PUBLIC.GRADUATION_BELTS")) {
      if (state.nextReadError) {
        const err = state.nextReadError;
        state.nextReadError = null;
        throw err;
      }
      return [...state.belts.values()]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((row) => ({ ...row }));
    }

    if (upper.startsWith("SELECT") && upper.includes("FROM PUBLIC.GRADUATION_CATEGORIES")) {
      return [...state.categories.values()]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((row) => ({ ...row }));
    }

    if (upper.startsWith("SELECT") && upper.includes("FROM PUBLIC.GRADUATION_ITEMS")) {
      return [...state.items.values()]
        .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
        .map((row) => ({ ...row }));
    }

    if (upper.startsWith("INSERT INTO PUBLIC.GRADUATION_BELTS")) {
      const [slug, name, grade, belt_color, sort_order, is_custom_dan] = values;
      if (!Number.isInteger(sort_order) || sort_order < 0) {
        throw createPgError("23514", "graduation_belts_sort_order_check violated");
      }
      if (state.belts.has(slug)) {
        if (upper.includes("ON CONFLICT")) {
          return [];
        }
        throw createPgError("23505", "duplicate key value violates unique constraint", "graduation_belts_pkey");
      }
      state.belts.set(slug, {
        slug,
        name,
        grade,
        belt_color,
        sort_order,
        is_custom_dan: Boolean(is_custom_dan),
      });
      return [];
    }

    if (upper.startsWith("INSERT INTO PUBLIC.GRADUATION_CATEGORIES")) {
      const [id, slug, name, description, sort_order, visible, cumulative, answer_style] = values;
      if (!Number.isInteger(sort_order) || sort_order < 0) {
        throw createPgError("23514", "graduation_categories_sort_order_check violated");
      }
      const slugConflict = [...state.categories.values()].some((cat) => cat.slug === slug);
      if (state.categories.has(id) || slugConflict) {
        if (upper.includes("ON CONFLICT")) {
          return [];
        }
        throw createPgError("23505", "duplicate key value violates unique constraint", "graduation_categories_slug_key");
      }
      state.categories.set(id, {
        id,
        slug,
        name,
        description,
        sort_order,
        visible: Boolean(visible),
        cumulative: cumulative === undefined ? true : Boolean(cumulative),
        answer_style: answer_style ?? "auto",
      });
      return [];
    }

    if (upper.startsWith("INSERT INTO PUBLIC.GRADUATION_ITEMS")) {
      const [
        id,
        category_id,
        belt_slug,
        title,
        subtitle,
        notes,
        video_id,
        video_title,
        image_url,
        image_alt,
        sort_order,
        archived_at,
        original_order,
        extra_video_ids,
        answer_items,
        answer_type,
      ] = values;

      if (!Number.isInteger(sort_order) || sort_order < 0) {
        throw createPgError("23514", "graduation_items_sort_order_check violated");
      }
      if (original_order !== null && (!Number.isInteger(original_order) || original_order < 0)) {
        throw createPgError("23514", "graduation_items_original_order_check violated");
      }
      if (!state.categories.has(category_id) || !state.belts.has(belt_slug)) {
        throw createPgError("23503", "foreign key violation");
      }

      const normalizedTitle = String(title).trim().toLowerCase();
      const titleConflict =
        archived_at === null &&
        [...state.items.values()].some(
          (item) =>
            item.archived_at === null &&
            item.category_id === category_id &&
            item.belt_slug === belt_slug &&
            item.title.trim().toLowerCase() === normalizedTitle,
        );

      if (state.items.has(id) || titleConflict) {
        if (upper.includes("ON CONFLICT")) {
          return [];
        }
        throw createPgError(
          "23505",
          "duplicate key value violates unique constraint",
          "graduation_items_active_title_uidx",
        );
      }

      state.items.set(id, {
        id,
        category_id,
        belt_slug,
        title,
        subtitle,
        notes,
        video_id,
        video_title,
        image_url,
        image_alt,
        sort_order,
        archived_at,
        original_order,
        extra_video_ids: extra_video_ids ?? [],
        answer_items: answer_items ?? [],
        answer_type: answer_type ?? "",
      });
      return [];
    }

    if (upper.startsWith("UPDATE PUBLIC.GRADUATION_CATEGORIES SET SLUG =")) {
      const [slug, name, description, visible, cumulative, answer_style, id] = values;
      const existing = state.categories.get(id);
      if (existing) {
        state.categories.set(id, {
          ...existing,
          slug,
          name,
          description,
          visible: Boolean(visible),
          cumulative: Boolean(cumulative),
          answer_style,
        });
      }
      return [];
    }

    if (upper.startsWith("UPDATE PUBLIC.GRADUATION_CATEGORIES SET SORT_ORDER =")) {
      const [sort_order, id] = values;
      const existing = state.categories.get(id);
      if (existing) {
        state.categories.set(id, { ...existing, sort_order });
      }
      return [];
    }

    if (upper.startsWith("UPDATE PUBLIC.GRADUATION_BELTS SET NAME =")) {
      const [name, grade, slug] = values;
      const existing = state.belts.get(slug);
      if (existing) {
        state.belts.set(slug, { ...existing, name, grade });
      }
      return [];
    }

    if (upper.startsWith("UPDATE PUBLIC.GRADUATION_BELTS SET SORT_ORDER =")) {
      const [sort_order, slug] = values;
      const existing = state.belts.get(slug);
      if (existing) {
        state.belts.set(slug, { ...existing, sort_order });
      }
      return [];
    }

    if (upper.startsWith("UPDATE PUBLIC.GRADUATION_ITEMS SET BELT_SLUG =")) {
      const [
        belt_slug,
        title,
        subtitle,
        notes,
        video_id,
        video_title,
        image_url,
        image_alt,
        sort_order,
        extra_video_ids,
        answer_items,
        answer_type,
        id,
      ] = values;
      const existing = state.items.get(id);
      if (existing) {
        state.items.set(id, {
          ...existing,
          belt_slug,
          title,
          subtitle,
          notes,
          video_id,
          video_title,
          image_url,
          image_alt,
          sort_order,
          extra_video_ids,
          answer_items,
          answer_type,
        });
      }
      return [];
    }

    if (upper.startsWith("UPDATE PUBLIC.GRADUATION_ITEMS SET ARCHIVED_AT = NULL")) {
      const [sort_order, id] = values;
      const existing = state.items.get(id);
      if (existing) {
        state.items.set(id, {
          ...existing,
          archived_at: null,
          original_order: null,
          sort_order,
        });
      }
      return [];
    }

    if (upper.startsWith("UPDATE PUBLIC.GRADUATION_ITEMS SET ARCHIVED_AT =")) {
      const [archived_at, original_order, id] = values;
      const existing = state.items.get(id);
      if (existing) {
        state.items.set(id, {
          ...existing,
          archived_at,
          original_order,
        });
      }
      return [];
    }

    if (upper.startsWith("UPDATE PUBLIC.GRADUATION_ITEMS SET SORT_ORDER =")) {
      const [sort_order, id] = values;
      const existing = state.items.get(id);
      if (existing) {
        state.items.set(id, { ...existing, sort_order });
      }
      return [];
    }

    if (upper.startsWith("DELETE FROM PUBLIC.GRADUATION_ITEMS WHERE CATEGORY_ID =") && upper.includes("ARCHIVED_AT IS NOT NULL")) {
      const [categoryId] = values;
      for (const [id, item] of state.items.entries()) {
        if (item.category_id === categoryId && item.archived_at !== null) {
          state.items.delete(id);
        }
      }
      return [];
    }

    if (upper.startsWith("DELETE FROM PUBLIC.GRADUATION_ITEMS WHERE BELT_SLUG =") && upper.includes("ARCHIVED_AT IS NOT NULL")) {
      const [beltSlug] = values;
      for (const [id, item] of state.items.entries()) {
        if (item.belt_slug === beltSlug && item.archived_at !== null) {
          state.items.delete(id);
        }
      }
      return [];
    }

    if (upper.startsWith("DELETE FROM PUBLIC.GRADUATION_ITEMS WHERE ID =")) {
      const [id] = values;
      state.items.delete(id);
      return [];
    }

    if (upper.startsWith("DELETE FROM PUBLIC.GRADUATION_CATEGORIES WHERE ID =")) {
      const [categoryId] = values;
      const stillReferenced = [...state.items.values()].some((item) => item.category_id === categoryId);
      if (stillReferenced) {
        throw createPgError("23503", "update or delete on table graduation_categories violates foreign key constraint");
      }
      state.categories.delete(categoryId);
      return [];
    }

    if (upper.startsWith("DELETE FROM PUBLIC.GRADUATION_BELTS WHERE SLUG =")) {
      const [beltSlug] = values;
      const stillReferenced = [...state.items.values()].some((item) => item.belt_slug === beltSlug);
      if (stillReferenced) {
        throw createPgError("23503", "update or delete on table graduation_belts violates foreign key constraint");
      }
      state.belts.delete(beltSlug);
      return [];
    }

    throw new Error(`Unhandled SQL in mock: ${text}`);
  }

  function createLazyQuery(text, values) {
    let executedStandalone = false;
    const query = {
      __isNeonMockQuery: true,
      text,
      values,
      get executedStandalone() {
        return executedStandalone;
      },
      then(onFulfilled, onRejected) {
        executedStandalone = true;
        state.standaloneQueries.push({ text, values });
        try {
          return Promise.resolve(executeStatement(text, values)).then(onFulfilled, onRejected);
        } catch (error) {
          return Promise.reject(error).then(onFulfilled, onRejected);
        }
      },
      catch(onRejected) {
        return this.then(undefined, onRejected);
      },
      finally(onFinally) {
        return this.then(
          (val) => Promise.resolve(onFinally?.()).then(() => val),
          (err) => Promise.resolve(onFinally?.()).then(() => { throw err; }),
        );
      },
    };
    return query;
  }

  const sql = (strings, ...values) => createLazyQuery(normalizeSqlText(strings), values);

  sql.transaction = async (queries) => {
    assert.ok(Array.isArray(queries), "sql.transaction must receive an array of queries");
    for (const q of queries) {
      assert.equal(q.__isNeonMockQuery, true, "Each transaction entry must be an un-awaited sql query");
      assert.equal(q.executedStandalone, false, "Transaction queries must NOT be awaited before sql.transaction()");
    }

    if (state.nextTransactionError) {
      const err = state.nextTransactionError;
      state.nextTransactionError = null;
      throw err;
    }

    const snapshot = cloneSnapshot();
    const txRecord = [];
    const results = [];
    try {
      for (const q of queries) {
        txRecord.push({ text: q.text, values: q.values });
        results.push(executeStatement(q.text, q.values));
      }
      state.transactions.push(txRecord);
      return results;
    } catch (error) {
      restoreSnapshot(snapshot);
      throw error;
    }
  };

  return { sql, state };
}

test("ensureSchemaAndSeed seeds empty DB atomically with pg_advisory_xact_lock(7042026) and skips seeding when belts already exist", async () => {
  const mock = createInMemoryNeonMock({ hasLegacyTable: false });
  const repo = createGraduationRepository(mock.sql);

  await repo.ensureSchemaAndSeed();

  assert.equal(mock.state.ddlStatements.length, 14);
  assert.equal(mock.state.transactions.length, 1);

  const seedTx = mock.state.transactions[0];
  assert.match(seedTx[0].text, /SELECT\s+pg_advisory_xact_lock\(7042026\)/i);
  assert.ok(
    seedTx.slice(1).every((q) => /ON CONFLICT/i.test(q.text)),
    "All seed inserts must use ON CONFLICT DO NOTHING for idempotency",
  );

  const seeded = await repo.readCurriculum();
  assert.equal(seeded.schemaVersion, 1);
  assert.equal(seeded.belts.length, 9);
  assert.equal(seeded.categories.length, 17);
  assert.equal(seeded.items.length, 161);

  // Fresh repository pointed at already-populated DB must skip seeding transaction entirely
  const secondRepo = createGraduationRepository(mock.sql);
  await secondRepo.ensureSchemaAndSeed();
  assert.equal(mock.state.transactions.length, 1);
});

test("ensureSchemaAndSeed preserves blog_donjak_editor_state edits + archive (with clamped orders) and cleanly ignores 42P01 when absent", async () => {
  // Case A: Legacy table missing -> 42P01 ignored cleanly
  const mockNoLegacy = createInMemoryNeonMock({ hasLegacyTable: false });
  const repoNoLegacy = createGraduationRepository(mockNoLegacy.sql);
  const curriculumNoLegacy = await repoNoLegacy.readCurriculum();
  assert.equal(curriculumNoLegacy.items.filter((i) => i.archivedAt !== null).length, 0);

  // Case B: Legacy table present with edited levels + archive including negative originalIndex
  const mockWithLegacy = createInMemoryNeonMock({
    hasLegacyTable: true,
    legacyRow: {
      levels: [
        {
          slug: "branca",
          name: "Branca",
          grade: "10º e 9º gub",
          beltColor: "white",
          sequences: ["Sequência Editada em Produção"],
          tutorialVideos: [
            {
              title: "Aula Especial",
              videoId: "BNCR5Y2kXFs",
              movements: ["Sequência Editada em Produção"],
            },
          ],
        },
      ],
      archive: [
        {
          id: "legacy-arch-1",
          levelSlug: "branca",
          originalIndex: -5,
          name: "Movimento Arquivado Legado",
          videos: [{ title: "Vídeo Legado", videoId: "hj6DToSwJng" }],
          archivedAt: "2026-11-20T12:00:00.000Z",
        },
      ],
    },
  });

  const repoWithLegacy = createGraduationRepository(mockWithLegacy.sql);
  const curriculum = await repoWithLegacy.readCurriculum();

  const activeKibonBranca = curriculum.items.filter(
    (item) =>
      item.categoryId === "cat-kibon-donjak" &&
      item.beltSlug === "branca" &&
      item.archivedAt === null,
  );
  assert.deepEqual(
    activeKibonBranca.map((item) => [item.title, item.videoId, item.videoTitle]),
    [["Sequência Editada em Produção", "BNCR5Y2kXFs", "Aula Especial"]],
  );

  const archived = curriculum.items.find((item) => item.id === "item-donjak-archived-legacy-arch-1");
  assert.ok(archived);
  assert.equal(archived.title, "Movimento Arquivado Legado");
  assert.equal(archived.order, 0);
  assert.equal(archived.originalOrder, 0);
  assert.equal(archived.videoId, "hj6DToSwJng");
  assert.equal(archived.archivedAt, "2026-11-20T12:00:00.000Z");
});

test("executeAction persists representative CRUD, move, cross-belt update, archive/restore, and cascading archived purges atomically", async () => {
  const mock = createInMemoryNeonMock({ hasLegacyTable: false });
  const repo = createGraduationRepository(mock.sql);
  await repo.ensureSchemaAndSeed();

  // 1. create-category
  let curriculum = await repo.executeAction({
    type: "create-category",
    name: "Terminologia",
    description: "Vocabulário coreano",
    visible: false,
  });
  const createdCat = curriculum.categories.find((c) => c.slug === "terminologia");
  assert.ok(createdCat);
  assert.equal(createdCat.visible, false);
  assert.equal(createdCat.description, "Vocabulário coreano");

  // 2. update-category
  curriculum = await repo.executeAction({
    type: "update-category",
    categoryId: createdCat.id,
    patch: { name: "Terminologia Geral", visible: true },
  });
  assert.equal(curriculum.categories.find((c) => c.id === createdCat.id)?.name, "Terminologia Geral");
  assert.equal(curriculum.categories.find((c) => c.id === createdCat.id)?.visible, true);

  // 3. move-category + reorder-category (including boundary no-op)
  curriculum = await repo.executeAction({
    type: "move-category",
    categoryId: createdCat.id,
    targetIndex: 0,
  });
  assert.equal(curriculum.categories.find((c) => c.id === createdCat.id)?.order, 0);

  const txCountBeforeNoopReorder = mock.state.transactions.length;
  curriculum = await repo.executeAction({
    type: "reorder-category",
    categoryId: createdCat.id,
    direction: -1,
  });
  assert.equal(mock.state.transactions.length, txCountBeforeNoopReorder);
  assert.equal(curriculum.categories.find((c) => c.id === createdCat.id)?.order, 0);

  curriculum = await repo.executeAction({
    type: "reorder-category",
    categoryId: createdCat.id,
    direction: 1,
  });
  assert.equal(curriculum.categories.find((c) => c.id === createdCat.id)?.order, 1);

  // 4. create-dan + update-dan
  curriculum = await repo.executeAction({
    type: "create-dan",
    name: "1º Dan",
    grade: "1º Dan",
  });
  assert.ok(curriculum.belts.some((b) => b.slug === "1-dan" && b.isCustomDan));

  curriculum = await repo.executeAction({
    type: "update-dan",
    beltSlug: "1-dan",
    patch: { name: "Faixa Preta 1º Dan", grade: "1º Dan Kukkiwon" },
  });
  assert.equal(curriculum.belts.find((b) => b.slug === "1-dan")?.name, "Faixa Preta 1º Dan");

  // 5. create-item (two items in branca)
  curriculum = await repo.executeAction({
    type: "create-item",
    categoryId: createdCat.id,
    beltSlug: "branca",
    title: "Charyeot",
    subtitle: "Posição de sentido",
    notes: "Postura ereta",
    videoId: "https://youtu.be/BNCR5Y2kXFs",
    videoTitle: "Saudação",
    imageUrl: "https://cdn.example.com/charyeot.webp",
    imageAlt: "Posição Charyeot",
  });
  curriculum = await repo.executeAction({
    type: "create-item",
    categoryId: createdCat.id,
    beltSlug: "branca",
    title: "Kyeongnye",
  });

  const charyeot = curriculum.items.find((i) => i.title === "Charyeot");
  const kyeongnye = curriculum.items.find((i) => i.title === "Kyeongnye");
  assert.ok(charyeot && kyeongnye);
  assert.equal(charyeot.order, 0);
  assert.equal(kyeongnye.order, 1);

  // 6. move-item + reorder-item
  curriculum = await repo.executeAction({
    type: "move-item",
    itemId: kyeongnye.id,
    targetIndex: 0,
  });
  assert.equal(curriculum.items.find((i) => i.id === kyeongnye.id)?.order, 0);
  assert.equal(curriculum.items.find((i) => i.id === charyeot.id)?.order, 1);

  curriculum = await repo.executeAction({
    type: "reorder-item",
    itemId: kyeongnye.id,
    direction: 1,
  });
  assert.equal(curriculum.items.find((i) => i.id === kyeongnye.id)?.order, 1);
  assert.equal(curriculum.items.find((i) => i.id === charyeot.id)?.order, 0);

  curriculum = await repo.executeAction({
    type: "reorder-item",
    itemId: kyeongnye.id,
    direction: -1,
  });
  assert.equal(curriculum.items.find((i) => i.id === kyeongnye.id)?.order, 0);
  assert.equal(curriculum.items.find((i) => i.id === charyeot.id)?.order, 1);

  // 7. update-item cross-belt move (move Kyeongnye from branca to 1-dan -> branca reindexes Charyeot to 0)
  curriculum = await repo.executeAction({
    type: "update-item",
    itemId: kyeongnye.id,
    patch: { beltSlug: "1-dan", subtitle: "Cumprimento formal" },
  });
  assert.equal(curriculum.items.find((i) => i.id === kyeongnye.id)?.beltSlug, "1-dan");
  assert.equal(curriculum.items.find((i) => i.id === kyeongnye.id)?.order, 0);
  assert.equal(curriculum.items.find((i) => i.id === charyeot.id)?.order, 0);

  // 8. archive-item + restore-item on Charyeot
  curriculum = await repo.executeAction({ type: "archive-item", itemId: charyeot.id });
  assert.notEqual(curriculum.items.find((i) => i.id === charyeot.id)?.archivedAt, null);
  assert.equal(curriculum.items.find((i) => i.id === charyeot.id)?.originalOrder, 0);

  curriculum = await repo.executeAction({ type: "restore-item", itemId: charyeot.id });
  assert.equal(curriculum.items.find((i) => i.id === charyeot.id)?.archivedAt, null);
  assert.equal(curriculum.items.find((i) => i.id === charyeot.id)?.originalOrder, null);

  // 9. delete-item on Charyeot
  curriculum = await repo.executeAction({ type: "delete-item", itemId: charyeot.id });
  assert.equal(curriculum.items.some((i) => i.id === charyeot.id), false);

  // 10. Archive Kyeongnye under 1-dan, then delete-dan must purge archived item and delete 1-dan in ONE transaction
  curriculum = await repo.executeAction({ type: "archive-item", itemId: kyeongnye.id });
  const txCountBeforeDeleteDan = mock.state.transactions.length;
  curriculum = await repo.executeAction({ type: "delete-dan", beltSlug: "1-dan" });
  assert.equal(mock.state.transactions.length, txCountBeforeDeleteDan + 1);
  const deleteDanTx = mock.state.transactions.at(-1);
  assert.match(deleteDanTx[0].text, /DELETE FROM public\.graduation_items WHERE belt_slug = \$1 AND archived_at IS NOT NULL/i);
  assert.match(deleteDanTx[1].text, /DELETE FROM public\.graduation_belts WHERE slug = \$1/i);
  assert.equal(curriculum.belts.some((b) => b.slug === "1-dan"), false);
  assert.equal(curriculum.items.some((i) => i.id === kyeongnye.id), false);

  // 11. Create + archive item in createdCat, then delete-category must purge archived item and delete category in ONE transaction
  curriculum = await repo.executeAction({
    type: "create-item",
    categoryId: createdCat.id,
    beltSlug: "branca",
    title: "Ap Seogui Extra",
  });
  const extraItem = curriculum.items.find((i) => i.title === "Ap Seogui Extra");
  assert.ok(extraItem);
  curriculum = await repo.executeAction({ type: "archive-item", itemId: extraItem.id });

  const txCountBeforeDeleteCat = mock.state.transactions.length;
  curriculum = await repo.executeAction({ type: "delete-category", categoryId: createdCat.id });
  assert.equal(mock.state.transactions.length, txCountBeforeDeleteCat + 1);
  const deleteCatTx = mock.state.transactions.at(-1);
  assert.match(deleteCatTx[0].text, /DELETE FROM public\.graduation_items WHERE category_id = \$1 AND archived_at IS NOT NULL/i);
  assert.match(deleteCatTx[1].text, /DELETE FROM public\.graduation_categories WHERE id = \$1/i);
  assert.equal(curriculum.categories.some((c) => c.id === createdCat.id), false);
  assert.equal(curriculum.items.some((i) => i.id === extraItem.id), false);
});

test("executeAction translates Postgres 23505, 23503, and unexpected DB errors cleanly without leaking raw SQL", async () => {
  const mock = createInMemoryNeonMock({ hasLegacyTable: false });
  const repo = createGraduationRepository(mock.sql);
  await repo.ensureSchemaAndSeed();

  // 23505 -> GraduationValidationError
  mock.state.nextTransactionError = createPgError(
    "23505",
    'duplicate key value violates unique constraint "graduation_categories_slug_key"',
    "graduation_categories_slug_key",
  );
  await assert.rejects(
    () => repo.executeAction({ type: "create-category", name: "Nova Categoria" }),
    (error) =>
      error instanceof GraduationValidationError &&
      !error.message.includes("duplicate key") &&
      !error.message.includes("graduation_categories") &&
      !error.message.includes("\u2014"),
  );

  // 23503 -> GraduationValidationError
  const emptyCatResult = await repo.executeAction({ type: "create-category", name: "Temporaria" });
  const tempCat = emptyCatResult.categories.find((c) => c.slug === "temporaria");
  assert.ok(tempCat);

  mock.state.nextTransactionError = createPgError(
    "23503",
    'update or delete on table "graduation_categories" violates foreign key constraint',
  );
  await assert.rejects(
    () => repo.executeAction({ type: "delete-category", categoryId: tempCat.id }),
    (error) =>
      error instanceof GraduationValidationError &&
      !error.message.includes("foreign key") &&
      !error.message.includes("graduation_categories") &&
      !error.message.includes("\u2014"),
  );

  // Unknown DB error -> GraduationDatabaseUnavailableError without leaking raw SQL
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    mock.state.nextTransactionError = new Error(
      "DETAIL: SELECT * FROM public.graduation_items WHERE secret_token = 'xyz' failed on Neon host",
    );
    await assert.rejects(
      () => repo.executeAction({ type: "create-category", name: "Outra Categoria" }),
      (error) =>
        error instanceof GraduationDatabaseUnavailableError &&
        !error.message.includes("SELECT") &&
        !error.message.includes("secret_token") &&
        !error.message.includes("Neon") &&
        !error.message.includes("\u2014"),
    );
  } finally {
    console.error = originalConsoleError;
  }
});

test("top-level helpers handle unconfigured DATABASE_URL, configured DB reads, and public fallback safely", async () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalConsoleError = console.error;

  try {
    // 1. Unconfigured DATABASE_URL
    delete process.env.DATABASE_URL;
    assert.equal(isGraduationDatabaseConfigured(), false);

    await assert.rejects(
      () => readGraduationCurriculumFromDb(),
      (error) => error instanceof GraduationDatabaseUnavailableError,
    );
    await assert.rejects(
      () => executeGraduationAdminAction({ type: "create-category", name: "Teste" }),
      (error) => error instanceof GraduationDatabaseUnavailableError,
    );

    const localPublic = await getPublicGraduationCurriculum();
    assert.equal(localPublic.persistenceMode, "local");
    assert.equal(localPublic.curriculum.belts.length, 9);
    assert.equal(localPublic.curriculum.categories.length, 17);

    // 2. Configured DATABASE_URL with working DB
    const mock = createInMemoryNeonMock({ hasLegacyTable: false });
    activeStubSqlFactory = () => mock.sql;
    process.env.DATABASE_URL = "postgres://user:pass@example.neon.tech/testdb-ok";
    assert.equal(isGraduationDatabaseConfigured(), true);

    const dbPublic = await getPublicGraduationCurriculum();
    assert.equal(dbPublic.persistenceMode, "database");
    assert.equal(dbPublic.curriculum.items.length, 161);

    // 3. Configured DATABASE_URL with transient DB error -> public keeps "database" mode (never drops to "local")
    console.error = () => {};
    mock.state.nextReadError = new Error("Connection terminated unexpectedly");
    const fallbackPublic = await getPublicGraduationCurriculum();
    assert.equal(fallbackPublic.persistenceMode, "database");
    assert.equal(fallbackPublic.curriculum.belts.length, 9);
  } finally {
    console.error = originalConsoleError;
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  }
});

test("getPublicGraduationCurriculum keeps persistenceMode database on transient DB error when DATABASE_URL is configured", async () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalConsoleError = console.error;

  try {
    const mock = createInMemoryNeonMock({ hasLegacyTable: false });
    activeStubSqlFactory = () => mock.sql;
    process.env.DATABASE_URL = "postgres://user:pass@example.neon.tech/testdb-transient";
    console.error = () => {};

    mock.state.nextReadError = new Error("ETIMEDOUT");
    const result = await getPublicGraduationCurriculum();
    assert.equal(result.persistenceMode, "database");
    assert.equal(result.curriculum.belts.length, 9);
    assert.equal(result.curriculum.categories.length, 17);
  } finally {
    console.error = originalConsoleError;
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  }
});

test("db persists category cumulative flag and migrates existing DB without cumulative column", async () => {
  const mock = createInMemoryNeonMock({ hasLegacyTable: false });
  mock.state.missingCumulativeColumn = true;
  mock.state.belts.set("branca", {
    slug: "branca",
    name: "Branca",
    grade: "10º e 9º gub",
    belt_color: "white",
    sort_order: 0,
    is_custom_dan: false,
  });
  mock.state.categories.set("cat-fisico", {
    id: "cat-fisico",
    slug: "fisico",
    name: "Físico",
    description: "",
    sort_order: 0,
    visible: true,
  });
  mock.state.categories.set("cat-kibon-donjak", {
    id: "cat-kibon-donjak",
    slug: "kibon-donjak",
    name: "Kibon Donjak",
    description: "",
    sort_order: 1,
    visible: true,
  });

  const repo = createGraduationRepository(mock.sql);
  const initial = await repo.readCurriculum();
  assert.equal(initial.categories.find((c) => c.slug === "fisico")?.cumulative, false);
  assert.equal(initial.categories.find((c) => c.slug === "kibon-donjak")?.cumulative, true);

  const afterCreate = await repo.executeAction({
    type: "create-category",
    name: "Preparação Física Extra",
    cumulative: false,
  });
  const created = afterCreate.categories.find((c) => c.name === "Preparação Física Extra");
  assert.ok(created);
  assert.equal(created.cumulative, false);

  const afterToggle = await repo.executeAction({
    type: "update-category",
    categoryId: created.id,
    patch: { cumulative: true },
  });
  assert.equal(afterToggle.categories.find((c) => c.id === created.id)?.cumulative, true);
  assert.equal(afterToggle.categories.find((c) => c.id === created.id)?.answerStyle, "auto");

  const afterStyle = await repo.executeAction({
    type: "update-category",
    categoryId: created.id,
    patch: { answerStyle: "exercise-goal" },
  });
  const styled = afterStyle.categories.find((c) => c.id === created.id);
  assert.equal(styled?.answerStyle, "exercise-goal");
  assert.equal(styled?.cumulative, true);

  await assert.rejects(
    repo.executeAction({ type: "update-category", categoryId: created.id, patch: { answerStyle: "qualquer" } }),
    /Estilo de resposta/,
  );
});


test("executeAction marca quem editou, sobe a revisão e barra salvamento por cima de outra pessoa", async () => {
  const mock = createInMemoryNeonMock({ hasLegacyTable: false });
  const repo = createGraduationRepository(mock.sql);
  await repo.ensureSchemaAndSeed();
  const before = await repo.readCurriculum();
  const item = before.items.find((entry) => entry.archivedAt === null);
  assert.ok(item);
  assert.equal(await repo.readRevision(), 0);

  const opened = item.editedAt ?? null;
  let curriculum = await repo.executeAction(
    { type: "update-item", itemId: item.id, patch: { notes: "Nota do Evandro" }, expectedEditedAt: opened },
    { actor: "Evandro" },
  );
  const edited = curriculum.items.find((entry) => entry.id === item.id);
  assert.equal(edited.editedBy, "Evandro");
  assert.ok(edited.editedAt);
  assert.equal(await repo.readRevision(), 1);
  // Só o item alterado ganha carimbo.
  assert.equal(curriculum.items.filter((entry) => entry.editedBy === "Evandro").length, 1);

  // Marlon abriu antes da edição do Evandro: o salvamento dele é barrado.
  await assert.rejects(
    repo.executeAction(
      { type: "update-item", itemId: item.id, patch: { notes: "Nota do Marlon" }, expectedEditedAt: opened },
      { actor: "Marlon" },
    ),
    (error) => error instanceof GraduationConflictError && error.current?.notes === "Nota do Evandro",
  );
  // "Salvar a minha mesmo assim".
  curriculum = await repo.executeAction(
    { type: "update-item", itemId: item.id, patch: { notes: "Nota do Marlon" }, expectedEditedAt: opened, force: true },
    { actor: "Marlon" },
  );
  assert.equal(curriculum.items.find((entry) => entry.id === item.id).editedBy, "Marlon");
  assert.equal(await repo.readRevision(), 2);
});
