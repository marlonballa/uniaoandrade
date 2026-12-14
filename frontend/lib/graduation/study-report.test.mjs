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

const { parseStudyReport, buildStudyReport } = loadModule("./study-report.ts");
const { GraduationValidationError } = loadModule("./rules.ts");

const UUID = "3f2b8c1e-5a4d-4b7e-9c3a-1d2e3f4a5b6c";

function blockReport(overrides = {}) {
  return {
    sessionId: UUID,
    mode: "block",
    beltSlug: "branca",
    categoryId: "cat-1",
    elapsedMs: 60000,
    standardMs: null,
    total: 10,
    correct: 8,
    group: null,
    answers: [
      { itemId: "i1", categoryId: "cat-1", itemBeltSlug: "branca", format: "choice", correct: true, responseMs: 3000, position: 0 },
    ],
    ...overrides,
  };
}

function testReport(overrides = {}) {
  return blockReport({ mode: "test", categoryId: null, standardMs: 240000, group: 2, total: 20, correct: 15, ...overrides });
}

test("aceita relatório válido de bloco e de teste", () => {
  assert.deepEqual(parseStudyReport(blockReport()), blockReport());
  assert.deepEqual(parseStudyReport(testReport()), testReport());
});

test("rejeita correct maior que total", () => {
  assert.throws(() => parseStudyReport(blockReport({ correct: 11 })), GraduationValidationError);
});

test("rejeita 121 respostas", () => {
  const answers = Array.from({ length: 121 }, (_, i) => ({
    itemId: `i${i}`, categoryId: "c", itemBeltSlug: "branca", format: "choice", correct: true, responseMs: 1, position: i % 200,
  }));
  assert.throws(() => parseStudyReport(blockReport({ answers })), GraduationValidationError);
});

test("rejeita chave desconhecida no relatório e na resposta", () => {
  assert.throws(() => parseStudyReport({ ...blockReport(), nome: "Ana" }), GraduationValidationError);
  const base = blockReport();
  const answers = [{ ...base.answers[0], nome: "Ana" }];
  assert.throws(() => parseStudyReport(blockReport({ answers })), GraduationValidationError);
});

test("rejeita sessionId fora do formato UUID v4", () => {
  assert.throws(() => parseStudyReport(blockReport({ sessionId: "abc" })), GraduationValidationError);
  assert.throws(
    () => parseStudyReport(blockReport({ sessionId: "3f2b8c1e-5a4d-1b7e-9c3a-1d2e3f4a5b6c" })),
    GraduationValidationError,
  );
});

test("modo block exige standardMs e group nulos; modo test exige ambos", () => {
  assert.throws(() => parseStudyReport(blockReport({ group: 1 })), GraduationValidationError);
  assert.throws(() => parseStudyReport(blockReport({ standardMs: 10 })), GraduationValidationError);
  assert.throws(() => parseStudyReport(testReport({ group: null })), GraduationValidationError);
  assert.throws(() => parseStudyReport(testReport({ standardMs: null })), GraduationValidationError);
  assert.throws(() => parseStudyReport(testReport({ group: 5 })), GraduationValidationError);
});

test("rejeita ids enormes e números fora dos limites", () => {
  const long = "x".repeat(500);
  const a = blockReport().answers[0];
  assert.throws(() => parseStudyReport(blockReport({ answers: [{ ...a, itemId: long }] })), GraduationValidationError);
  assert.throws(() => parseStudyReport(blockReport({ beltSlug: long })), GraduationValidationError);
  assert.throws(() => parseStudyReport(blockReport({ elapsedMs: 3600001 })), GraduationValidationError);
  assert.throws(() => parseStudyReport(blockReport({ answers: [{ ...a, responseMs: -1 }] })), GraduationValidationError);
  assert.throws(() => parseStudyReport(blockReport({ answers: [{ ...a, position: 201 }] })), GraduationValidationError);
  assert.throws(() => parseStudyReport(blockReport({ total: 0, correct: 0 })), GraduationValidationError);
  assert.throws(() => parseStudyReport(blockReport({ total: 61 })), GraduationValidationError);
  assert.throws(() => parseStudyReport(blockReport({ answers: [{ ...a, format: "xyz" }] })), GraduationValidationError);
  assert.throws(() => parseStudyReport(blockReport({ elapsedMs: 1.5 })), GraduationValidationError);
  assert.throws(() => parseStudyReport(null), GraduationValidationError);
  assert.throws(() => parseStudyReport([]), GraduationValidationError);
});

test("buildStudyReport gera uma linha por item de cada resposta", () => {
  const report = buildStudyReport({
    mode: "block",
    beltSlug: "branca",
    categoryId: "cat-1",
    elapsedMs: 5000,
    standardMs: null,
    total: 3,
    correct: 2,
    group: null,
    answers: [
      { exerciseId: "e1", format: "choice", categoryId: "cat-1", items: [{ itemId: "a", itemBeltSlug: "branca" }], correct: true, responseMs: 1000 },
      {
        exerciseId: "e2", format: "match", categoryId: "cat-1",
        items: [{ itemId: "b", itemBeltSlug: "branca" }, { itemId: "c", itemBeltSlug: "amarela" }],
        correct: false, responseMs: 2000,
      },
    ],
  });
  assert.match(report.sessionId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(report.answers.map((a) => [a.itemId, a.itemBeltSlug, a.format, a.correct, a.responseMs, a.position]), [
    ["a", "branca", "choice", true, 1000, 0],
    ["b", "branca", "match", false, 2000, 1],
    ["c", "amarela", "match", false, 2000, 1],
  ]);
  assert.deepEqual(parseStudyReport(report), report);
});

test("buildStudyReport usa o acerto por item quando existe", () => {
  const report = buildStudyReport({
    mode: "block", beltSlug: "branca", categoryId: "cat-1", elapsedMs: 5000, standardMs: null,
    total: 1, correct: 0, group: null,
    answers: [
      {
        exerciseId: "e1", format: "match", categoryId: "cat-1",
        items: [
          { itemId: "a", itemBeltSlug: "branca", correct: false },
          { itemId: "b", itemBeltSlug: "branca", correct: true },
          { itemId: "c", itemBeltSlug: "branca" },
        ],
        correct: false, responseMs: 2000,
      },
    ],
  });
  assert.deepEqual(report.answers.map((a) => [a.itemId, a.correct]), [["a", false], ["b", true], ["c", false]]);
});

test("buildStudyReport limita tempos a 1 hora para o relatório nunca ser rejeitado", () => {
  const report = buildStudyReport({
    mode: "test", beltSlug: "branca", categoryId: null, elapsedMs: 9_000_000, standardMs: 4_000_000,
    total: 1, correct: 1, group: 2,
    answers: [
      { exerciseId: "e1", format: "choice", categoryId: "cat-1", items: [{ itemId: "a", itemBeltSlug: "branca" }], correct: true, responseMs: 7_200_000 },
    ],
  });
  assert.equal(report.elapsedMs, 3_600_000);
  assert.equal(report.standardMs, 3_600_000);
  assert.equal(report.answers[0].responseMs, 3_600_000);
  assert.deepEqual(parseStudyReport(report), report);
});
