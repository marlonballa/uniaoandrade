import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ONLY_STUB = path.join(testDirectory, "__stub_server_only__.cjs");
const DATABASE_STUB = path.join(testDirectory, "__stub_database__.cjs");
for (const stub of [SERVER_ONLY_STUB, DATABASE_STUB]) {
  const m = new Module(stub);
  m.filename = stub;
  m.exports = { getSql: () => { throw new Error("unexpected getSql"); } };
  m.loaded = true;
  Module._cache[stub] = m;
}
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function resolveAliases(request, parent, isMain, options) {
  if (request === "server-only") return SERVER_ONLY_STUB;
  if (request === "@/lib/open-andrade/database") return DATABASE_STUB;
  if (request.startsWith("@/lib/graduation/")) {
    const file = request.slice("@/lib/graduation/".length);
    return path.join(testDirectory, file.endsWith(".ts") ? file : `${file}.ts`);
  }
  if (request === "@/lib/blog") return path.resolve(testDirectory, "../blog.ts");
  return resolveFilename.call(this, request, parent, isMain, options);
};
Module._extensions[".ts"] = (loadedModule, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  loadedModule._compile(compiled.outputText, filename);
};
const loadModule = Module.createRequire(import.meta.url);

const { createStudyRepository } = loadModule("./study-db.ts");
const { buildLearningSummary, LEARNING_MIN_ANSWERS } = loadModule("./study-learning.ts");

function createRecordingSql() {
  const calls = [];
  const transactions = [];
  const sql = Object.assign(
    (strings, ...values) => {
      const entry = { text: strings.join("?").replace(/\s+/g, " ").trim(), values };
      calls.push(entry);
      return Promise.resolve([]);
    },
    {
      transaction: (queries) => {
        transactions.push(queries);
        return Promise.all(queries);
      },
    },
  );
  return { sql, calls, transactions };
}

const report = {
  sessionId: "3f2b8c1e-5a4d-4b7e-9c3a-1d2e3f4a5b6c",
  mode: "test",
  beltSlug: "branca",
  categoryId: null,
  elapsedMs: 90000,
  standardMs: 240000,
  total: 20,
  correct: 15,
  group: 2,
  answers: [
    { itemId: "i1", categoryId: "c1", itemBeltSlug: "branca", format: "choice", correct: true, responseMs: 3000, position: 0 },
    { itemId: "i2", categoryId: "c1", itemBeltSlug: "amarela", format: "match", correct: false, responseMs: 5000, position: 1 },
  ],
};

test("saveReport emite uma transação com insert de sessão e insert em lote de respostas", async () => {
  const { sql, calls, transactions } = createRecordingSql();
  const repo = createStudyRepository(sql);
  await repo.saveReport(report);

  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].length, 2);
  const ddl = calls.filter((c) => /CREATE (TABLE|INDEX) IF NOT EXISTS/.test(c.text));
  assert.ok(ddl.length >= 5);
  assert.ok(ddl.some((c) => /graduation_study_answers_session_id_idx[\s\S]*\(session_id\)/.test(c.text)));
  const migration = fs.readFileSync(path.resolve(testDirectory, "../../db/migrations/009_graduation_study_reports.sql"), "utf8");
  assert.match(migration, /graduation_study_answers_session_id_idx\s+ON public\.graduation_study_answers \(session_id\)/);

  const sessionInsert = calls.find((c) => c.text.includes("INSERT INTO public.graduation_study_sessions"));
  assert.ok(sessionInsert.text.includes("ON CONFLICT (session_id) DO NOTHING"));
  assert.deepEqual(sessionInsert.values, [
    report.sessionId, "test", "branca", null, 90000, 240000, 20, 15, 2,
  ]);

  const answersInsert = calls.find((c) => c.text.includes("INSERT INTO public.graduation_study_answers"));
  assert.ok(answersInsert);
  const payload = JSON.parse(answersInsert.values.find((v) => typeof v === "string" && v.startsWith("[")));
  assert.equal(payload.length, 2);
  assert.deepEqual(payload[1], {
    item_id: "i2", category_id: "c1", item_belt_slug: "amarela", format: "match", correct: false, response_ms: 5000, position: 1,
  });
  assert.ok(answersInsert.values.includes(report.sessionId));
});

test("DDL roda uma vez por instância e é refeito após falha", async () => {
  const { sql, calls } = createRecordingSql();
  const repo = createStudyRepository(sql);
  await repo.saveReport(report);
  const first = calls.filter((c) => c.text.includes("CREATE TABLE IF NOT EXISTS")).length;
  await repo.saveReport({ ...report, sessionId: "4f2b8c1e-5a4d-4b7e-9c3a-1d2e3f4a5b6c" });
  assert.equal(calls.filter((c) => c.text.includes("CREATE TABLE IF NOT EXISTS")).length, first);

  let fail = true;
  const failing = Object.assign(
    (strings) => (fail && strings.join("").includes("CREATE TABLE") ? Promise.reject(new Error("boom")) : Promise.resolve([])),
    { transaction: (q) => Promise.all(q) },
  );
  const repo2 = createStudyRepository(failing);
  await assert.rejects(() => repo2.saveReport(report));
  fail = false;
  await repo2.saveReport(report);
});

const curriculum = {
  schemaVersion: 1,
  belts: [{ slug: "branca", name: "Faixa Branca", grade: "10 Gup", beltColor: "white", order: 1, isCustomDan: false }],
  categories: [{ id: "c1", slug: "chutes", name: "Chutes", description: "", order: 1, visible: true, cumulative: true }],
  items: [
    { id: "i1", categoryId: "c1", beltSlug: "branca", title: "Ap Chagi", subtitle: "", notes: "", videoId: null, videoTitle: null, imageUrl: null, imageAlt: null, order: 1, archivedAt: null, originalOrder: null },
    { id: "i2", categoryId: "c1", beltSlug: "branca", title: "Dollyo", subtitle: "", notes: "", videoId: null, videoTitle: null, imageUrl: null, imageAlt: null, order: 2, archivedAt: null, originalOrder: null },
  ],
};

// Acerto médio vem das respostas (answers), não dos totais das sessões.
test("buildLearningSummary agrega sessões, acerto médio, grupos e itens ordenados", () => {
  assert.equal(LEARNING_MIN_ANSWERS, 10);
  const summary = buildLearningSummary(
    {
      sessions: [
        { mode: "block", total: 10, correct: 8, resultGroup: null },
        { mode: "test", total: 20, correct: 12, resultGroup: 2 },
        { mode: "test", total: 20, correct: 20, resultGroup: 4 },
        { mode: "test", total: 20, correct: 10, resultGroup: 2 },
      ],
      itemStats: [
        { itemId: "i2", itemBeltSlug: "branca", format: "choice", answers: 3, errors: 3 },
        { itemId: "i1", itemBeltSlug: "branca", format: "choice", answers: 6, errors: 1 },
        { itemId: "i1", itemBeltSlug: "branca", format: "match", answers: 6, errors: 5 },
        { itemId: "gone", itemBeltSlug: "branca", format: "order", answers: 10, errors: 2 },
      ],
    },
    curriculum,
  );
  assert.equal(summary.blocksCompleted, 1);
  assert.equal(summary.testsTaken, 3);
  assert.equal(summary.answersRecorded, 25);
  assert.equal(summary.averageAccuracy, 14 / 25);
  assert.deepEqual(summary.groups, [
    { group: 1, count: 0 },
    { group: 2, count: 2 },
    { group: 3, count: 0 },
    { group: 4, count: 1 },
  ]);
  assert.deepEqual(summary.items.map((row) => row.itemId), ["i1", "gone", "i2"]);
  const first = summary.items[0];
  assert.equal(first.title, "Ap Chagi");
  assert.equal(first.categoryName, "Chutes");
  assert.equal(first.beltName, "Faixa Branca");
  assert.equal(first.answers, 12);
  assert.equal(first.errorRate, 0.5);
  assert.equal(first.hardestFormat, "match");
  assert.equal(first.lowSample, false);
  const removed = summary.items[1];
  assert.equal(removed.title, "Item removido");
  assert.equal(removed.categoryName, "-");
  assert.equal(removed.beltName, "-");
  assert.equal(removed.lowSample, false);
  assert.equal(summary.items[2].lowSample, true);
});

test("buildLearningSummary sem dados devolve nulos e zeros e limita a 20 itens", () => {
  const empty = buildLearningSummary({ sessions: [], itemStats: [] }, curriculum);
  assert.equal(empty.averageAccuracy, null);
  assert.equal(empty.answersRecorded, 0);
  assert.deepEqual(empty.items, []);
  const many = buildLearningSummary(
    {
      sessions: [],
      itemStats: Array.from({ length: 30 }, (_, i) => ({ itemId: `x${i}`, itemBeltSlug: "branca", format: "choice", answers: 10, errors: 1 })),
    },
    curriculum,
  );
  assert.equal(many.items.length, 20);
});
