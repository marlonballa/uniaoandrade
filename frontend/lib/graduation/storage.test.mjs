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
      esModuleInterop: true,
    },
  });

  loadedModule._compile(compiled.outputText, filename);
};

const loadModule = Module.createRequire(import.meta.url);
const {
  DEFAULT_GRADUATION_BELTS,
  GRADUATION_STORAGE_KEY,
  STUDY_CHECKLIST_STORAGE_KEY,
  MAX_LOCAL_IMAGE_BYTES,
} = loadModule("./constants.ts");
const {
  GRADUATION_UPDATED_EVENT,
  loadStoredCurriculum,
  saveStoredCurriculum,
  resetStoredCurriculum,
  subscribeCurriculumChanges,
  validateLocalImageSize,
  loadStudyChecklist,
  toggleStudyChecklistItem,
  clearStudyChecklist,
} = loadModule("./storage.ts");

function createFallbackCurriculum() {
  return {
    schemaVersion: 1,
    belts: DEFAULT_GRADUATION_BELTS.map((belt) => ({ ...belt })),
    categories: [
      {
        id: "cat-kibon-donjak",
        slug: "kibon-donjak",
        name: "Kibon Donjak",
        description: "",
        order: 0,
        visible: true,
        cumulative: true,
      },
    ],
    items: [
      {
        id: "item-kibon-donjak-branca-0",
        categoryId: "cat-kibon-donjak",
        beltSlug: "branca",
        title: "Ap Kubi Bande Arae Makki",
        subtitle: "",
        notes: "",
        videoId: null,
        videoTitle: null,
        imageUrl: null,
        imageAlt: null,
        order: 0,
        archivedAt: null,
        originalOrder: null,
      },
    ],
  };
}

function createMockWindow() {
  const store = new Map();
  const target = new EventTarget();

  const mockWindow = {
    localStorage: {
      getItem(key) {
        return store.has(key) ? store.get(key) : null;
      },
      setItem(key, value) {
        store.set(key, String(value));
      },
      removeItem(key) {
        store.delete(key);
      },
      clear() {
        store.clear();
      },
    },
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };

  return { mockWindow, store };
}

async function withMockWindow(fn) {
  const previousWindow = globalThis.window;
  const { mockWindow, store } = createMockWindow();
  globalThis.window = mockWindow;
  try {
    await fn({ mockWindow, store });
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
  }
}

test("SSR safety: storage helpers handle missing window cleanly without throwing", () => {
  const previousWindow = globalThis.window;
  delete globalThis.window;
  try {
    const fallback = createFallbackCurriculum();
    assert.equal(GRADUATION_UPDATED_EVENT, "uniao-andrade:graduation-updated");
    assert.deepEqual(loadStoredCurriculum(fallback), fallback);
    assert.deepEqual(saveStoredCurriculum(fallback), { ok: true });
    assert.deepEqual(resetStoredCurriculum(fallback), fallback);
    const unsubscribe = subscribeCurriculumChanges(fallback, () => {
      throw new Error("Should not fire in SSR");
    });
    assert.equal(typeof unsubscribe, "function");
    assert.doesNotThrow(() => unsubscribe());
    assert.deepEqual(loadStudyChecklist(), []);
    assert.deepEqual(toggleStudyChecklistItem("item-1"), ["item-1"]);
    assert.deepEqual(clearStudyChecklist(), []);
  } finally {
    if (previousWindow !== undefined) {
      globalThis.window = previousWindow;
    }
  }
});

test("loadStoredCurriculum falls back cleanly on missing, corrupt, or invalid curriculum payloads", async () => {
  const fallback = createFallbackCurriculum();

  await withMockWindow(({ store }) => {
    assert.deepEqual(loadStoredCurriculum(fallback), fallback);

    store.set(GRADUATION_STORAGE_KEY, "{not-valid-json");
    assert.deepEqual(loadStoredCurriculum(fallback), fallback);

    store.set(GRADUATION_STORAGE_KEY, JSON.stringify({ schemaVersion: 2, belts: fallback.belts, categories: [], items: [] }));
    assert.deepEqual(loadStoredCurriculum(fallback), fallback);

    store.set(GRADUATION_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, belts: [], categories: [], items: [] }));
    assert.deepEqual(loadStoredCurriculum(fallback), fallback);

    store.set(GRADUATION_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, belts: fallback.belts, categories: "invalid", items: [] }));
    assert.deepEqual(loadStoredCurriculum(fallback), fallback);

    store.set(GRADUATION_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, belts: fallback.belts, categories: [], items: null }));
    assert.deepEqual(loadStoredCurriculum(fallback), fallback);

    const baseItem = fallback.items[0];
    const { archivedAt: _omittedArchivedAt, ...itemWithoutArchivedAt } = baseItem;
    void _omittedArchivedAt;

    const invalidItems = [
      itemWithoutArchivedAt,
      { ...baseItem, videoId: 123 },
      { ...baseItem, videoTitle: 456 },
      { ...baseItem, imageUrl: false },
      { ...baseItem, imageAlt: {} },
      { ...baseItem, archivedAt: 999 },
      { ...baseItem, originalOrder: "0" },
      { ...baseItem, categoryId: "" },
      { ...baseItem, beltSlug: "" },
      { ...baseItem, title: "" },
    ];

    for (const invalidItem of invalidItems) {
      store.set(
        GRADUATION_STORAGE_KEY,
        JSON.stringify({
          schemaVersion: 1,
          belts: fallback.belts,
          categories: fallback.categories,
          items: [invalidItem],
        }),
      );
      assert.deepEqual(loadStoredCurriculum(fallback), fallback);
    }
  });
});

test("saveStoredCurriculum and resetStoredCurriculum persist, dispatch update events, and restore fallback", async () => {
  const fallback = createFallbackCurriculum();

  await withMockWindow(({ mockWindow, store }) => {
    const updated = {
      ...fallback,
      items: [
        ...fallback.items,
        {
          ...fallback.items[0],
          id: "item-custom-1",
          title: "Ap Kubi Baro Arae Makki",
          order: 1,
        },
      ],
    };

    const events = [];
    const unsubscribe = subscribeCurriculumChanges(fallback, (next) => {
      events.push(next);
    });

    assert.deepEqual(saveStoredCurriculum(updated), { ok: true });
    assert.deepEqual(loadStoredCurriculum(fallback), updated);
    assert.equal(events.length, 1);
    assert.deepEqual(events[0], updated);

    // Storage event from another tab (matching key)
    const external = { ...fallback, items: [] };
    store.set(GRADUATION_STORAGE_KEY, JSON.stringify(external));
    const matchingStorageEvent = new Event("storage");
    matchingStorageEvent.key = GRADUATION_STORAGE_KEY;
    mockWindow.dispatchEvent(matchingStorageEvent);
    assert.equal(events.length, 2);
    assert.deepEqual(events[1], external);

    // Storage event with key === null (localStorage.clear())
    store.clear();
    const clearStorageEvent = new Event("storage");
    clearStorageEvent.key = null;
    mockWindow.dispatchEvent(clearStorageEvent);
    assert.equal(events.length, 3);
    assert.deepEqual(events[2], fallback);

    // Storage event for unrelated key should be ignored
    const unrelatedEvent = new Event("storage");
    unrelatedEvent.key = "unrelated-key";
    mockWindow.dispatchEvent(unrelatedEvent);
    assert.equal(events.length, 3);

    // resetStoredCurriculum removes storage key, dispatches event, and returns fallback
    assert.deepEqual(saveStoredCurriculum(updated), { ok: true });
    assert.equal(events.length, 4);
    const resetResult = resetStoredCurriculum(fallback);
    assert.deepEqual(resetResult, fallback);
    assert.equal(store.has(GRADUATION_STORAGE_KEY), false);
    assert.equal(events.length, 5);
    assert.deepEqual(events[4], fallback);

    unsubscribe();
    assert.deepEqual(saveStoredCurriculum(updated), { ok: true });
    assert.equal(events.length, 5);
  });
});

test("saveStoredCurriculum surfaces QuotaExceededError without dispatching update events", async () => {
  const fallback = createFallbackCurriculum();

  await withMockWindow(({ mockWindow }) => {
    const events = [];
    const unsubscribe = subscribeCurriculumChanges(fallback, (next) => {
      events.push(next);
    });

    mockWindow.localStorage.setItem = () => {
      const error = new Error("Storage quota exceeded");
      error.name = "QuotaExceededError";
      throw error;
    };

    const result = saveStoredCurriculum(fallback);
    assert.equal(result.ok, false);
    assert.equal(
      result.error,
      "Não foi possível salvar neste navegador porque o limite de armazenamento local foi atingido. Use uma imagem menor ou informe um link externo.",
    );
    assert.equal(result.error.includes("\u2014"), false);
    assert.equal(events.length, 0);

    unsubscribe();
  });
});

test("validateLocalImageSize validates byte bounds and emits clean Portuguese errors", () => {
  assert.deepEqual(validateLocalImageSize(1), { ok: true });
  assert.deepEqual(validateLocalImageSize(MAX_LOCAL_IMAGE_BYTES), { ok: true });

  for (const invalidSize of [0, -10, Number.NaN, MAX_LOCAL_IMAGE_BYTES + 1]) {
    const result = validateLocalImageSize(invalidSize);
    assert.equal(result.ok, false);
    assert.ok(result.error.length > 0);
    assert.equal(result.error.includes("\u2014"), false);
  }
});

test("study checklist helpers load, deduplicate, toggle, and clear safely", async () => {
  await withMockWindow(({ store }) => {
    assert.deepEqual(loadStudyChecklist(), []);

    store.set(STUDY_CHECKLIST_STORAGE_KEY, "{broken");
    assert.deepEqual(loadStudyChecklist(), []);

    store.set(STUDY_CHECKLIST_STORAGE_KEY, JSON.stringify(["a", "b", "a", 123, ""]));
    assert.deepEqual(loadStudyChecklist(), ["a", "b"]);

    assert.deepEqual(toggleStudyChecklistItem("c"), ["a", "b", "c"]);
    assert.deepEqual(loadStudyChecklist(), ["a", "b", "c"]);

    assert.deepEqual(toggleStudyChecklistItem("b"), ["a", "c"]);
    assert.deepEqual(loadStudyChecklist(), ["a", "c"]);

    assert.deepEqual(clearStudyChecklist(), []);
    assert.equal(store.has(STUDY_CHECKLIST_STORAGE_KEY), false);
    assert.deepEqual(loadStudyChecklist(), []);
  });
});
