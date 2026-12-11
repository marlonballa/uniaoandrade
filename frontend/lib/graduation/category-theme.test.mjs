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

Module._extensions[".tsx"] = (loadedModule, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });

  loadedModule._compile(compiled.outputText, filename);
};

const loadModule = Module.createRequire(import.meta.url);
const React = loadModule("react");
const { renderToStaticMarkup } = loadModule("react-dom/server");
const {
  CATEGORY_RULE_LEGEND_ITEMS,
  getCategoryRuleTheme,
  resolveCategoryRowCumulative,
  formatBeltDisplayTitle,
  getStudyItemRowPresentation,
  getEditorEmptyStateCopy,
} = loadModule("./category-theme.ts");

test("getCategoryRuleTheme returns full-card cumulative blue and single-belt carmine tokens", () => {
  const cumulative = getCategoryRuleTheme(true);
  assert.equal(cumulative.kind, "cumulative");
  assert.equal(cumulative.cardClass, "graduation-card-cumulative");
  assert.equal(cumulative.softCardClass, "graduation-card-cumulative-soft");
  assert.equal(cumulative.headerClass, "graduation-card-cumulative-header");
  assert.equal(cumulative.swatchClass, "graduation-swatch-cumulative");
  assert.ok(cumulative.selectedRingClass.includes("border-navy-deep"));
  assert.ok(!cumulative.selectedRingClass.includes("bg-navy-deep"));
  assert.equal(cumulative.positionBadgeClass, "bg-navy-deep text-paper");
  assert.equal(cumulative.subtextClass, "text-[#394368]");
  assert.equal(cumulative.dividerClass, "divide-[#9fb0dc]/55");
  assert.equal(cumulative.accentNumberClass, "text-navy-deep");

  const singleBelt = getCategoryRuleTheme(false);
  assert.equal(singleBelt.kind, "single-belt");
  assert.equal(singleBelt.cardClass, "graduation-card-single");
  assert.equal(singleBelt.softCardClass, "graduation-card-single-soft");
  assert.equal(singleBelt.headerClass, "graduation-card-single-header");
  assert.equal(singleBelt.swatchClass, "graduation-swatch-single");
  assert.ok(singleBelt.selectedRingClass.includes("border-red-deep"));
  assert.ok(!singleBelt.selectedRingClass.includes("bg-navy-deep"));
  assert.ok(!singleBelt.selectedRingClass.includes("bg-red-deep"));
  assert.equal(singleBelt.positionBadgeClass, "bg-red-deep text-paper");
  assert.equal(singleBelt.subtextClass, "text-[#6e2b29]");
  assert.equal(singleBelt.dividerClass, "divide-[#e09694]/55");
  assert.equal(singleBelt.accentNumberClass, "text-red-deep");
});

test("resolveCategoryRowCumulative applies editCumulative only to the category currently being edited", () => {
  assert.equal(
    resolveCategoryRowCumulative({
      categoryId: "cat-kibon",
      categoryCumulative: true,
      editingId: "cat-kibon",
      editCumulative: false,
    }),
    false,
  );

  assert.equal(
    resolveCategoryRowCumulative({
      categoryId: "cat-fisico",
      categoryCumulative: false,
      editingId: "cat-fisico",
      editCumulative: true,
    }),
    true,
  );

  assert.equal(
    resolveCategoryRowCumulative({
      categoryId: "cat-poomsae",
      categoryCumulative: true,
      editingId: "cat-kibon",
      editCumulative: false,
    }),
    true,
  );

  assert.equal(
    resolveCategoryRowCumulative({
      categoryId: "cat-fisico",
      categoryCumulative: false,
      editingId: "cat-kibon",
      editCumulative: true,
    }),
    false,
  );

  assert.equal(
    resolveCategoryRowCumulative({
      categoryId: "cat-kibon",
      categoryCumulative: true,
      editingId: null,
      editCumulative: false,
    }),
    true,
  );
});

test("formatBeltDisplayTitle and getStudyItemRowPresentation handle Novo label, tooltips, and card surface classes", () => {
  const branca = { name: "Branca", isCustomDan: false, beltColor: "white" };
  const verde = { name: "Verde", isCustomDan: false, beltColor: "green" };
  const dan1 = { name: "1º Dan", isCustomDan: true, beltColor: "black" };

  assert.equal(formatBeltDisplayTitle(branca), "Faixa Branca");
  assert.equal(formatBeltDisplayTitle(dan1), "1º Dan");

  const cumulativeNew = getStudyItemRowPresentation({
    cumulative: true,
    isNewInTargetBelt: true,
    originBelt: verde,
    isChecked: false,
    insideColoredCard: true,
  });
  assert.equal(cumulativeNew.showInlineNewLabel, true);
  assert.equal(cumulativeNew.inlineNewText, "Novo");
  assert.equal(cumulativeNew.beltColor, "green");
  assert.equal(cumulativeNew.beltTooltip, "Faixa Verde");
  assert.equal(cumulativeNew.rowSurfaceClass, "bg-transparent");
  assert.ok(!cumulativeNew.rowSurfaceClass.includes("bg-paper"));

  const cumulativePreviousChecked = getStudyItemRowPresentation({
    cumulative: true,
    isNewInTargetBelt: false,
    originBelt: branca,
    isChecked: true,
    insideColoredCard: true,
  });
  assert.equal(cumulativePreviousChecked.showInlineNewLabel, false);
  assert.equal(cumulativePreviousChecked.beltColor, "white");
  assert.equal(cumulativePreviousChecked.beltTooltip, "Faixa Branca");
  assert.equal(cumulativePreviousChecked.rowSurfaceClass, "bg-white/55");
  assert.ok(!cumulativePreviousChecked.rowSurfaceClass.includes("bg-paper"));

  const singleBeltNew = getStudyItemRowPresentation({
    cumulative: false,
    isNewInTargetBelt: true,
    originBelt: dan1,
    isChecked: false,
    insideColoredCard: true,
  });
  assert.equal(singleBeltNew.showInlineNewLabel, false);
  assert.equal(singleBeltNew.beltColor, "black");
  assert.equal(singleBeltNew.beltTooltip, "1º Dan");
  assert.equal(singleBeltNew.rowSurfaceClass, "bg-transparent");

  const outsideCardUnchecked = getStudyItemRowPresentation({
    cumulative: true,
    isNewInTargetBelt: false,
    originBelt: branca,
    isChecked: false,
    insideColoredCard: false,
  });
  assert.equal(outsideCardUnchecked.rowSurfaceClass, "bg-paper");

  const outsideCardChecked = getStudyItemRowPresentation({
    cumulative: true,
    isNewInTargetBelt: false,
    originBelt: branca,
    isChecked: true,
    insideColoredCard: false,
  });
  assert.equal(outsideCardChecked.rowSurfaceClass, "bg-surface/75");
});

test("getEditorEmptyStateCopy and all exported copy respect single-belt semantics and mechanical writing rules", () => {
  const cumulativeCopy = getEditorEmptyStateCopy(true);
  const singleCopy = getEditorEmptyStateCopy(false);

  assert.ok(cumulativeCopy.title.length > 0);
  assert.ok(cumulativeCopy.description.length > 0);
  assert.ok(singleCopy.title.length > 0);
  assert.ok(singleCopy.description.length > 0);

  const singleDescLower = singleCopy.description.toLowerCase();
  assert.ok(
    singleDescLower.includes("própria faixa") || singleDescLower.includes("faixa selecionada"),
    "Expected single-belt empty state description to explain restriction to the selected belt",
  );
  assert.ok(
    !singleDescLower.includes("faixas anteriores"),
    "Expected single-belt empty state not to mention previous belts",
  );
  assert.ok(
    !singleDescLower.includes("incluídos automaticamente"),
    "Expected single-belt empty state not to mention automatic inclusion",
  );

  assert.equal(CATEGORY_RULE_LEGEND_ITEMS.length, 2);
  assert.equal(CATEGORY_RULE_LEGEND_ITEMS[0].kind, "cumulative");
  assert.equal(CATEGORY_RULE_LEGEND_ITEMS[0].swatchClass, "graduation-swatch-cumulative");
  assert.equal(CATEGORY_RULE_LEGEND_ITEMS[1].kind, "single-belt");
  assert.equal(CATEGORY_RULE_LEGEND_ITEMS[1].swatchClass, "graduation-swatch-single");

  const exportedStrings = [
    ...CATEGORY_RULE_LEGEND_ITEMS.flatMap((item) => [
      item.swatchClass,
      item.label,
      item.description,
    ]),
    ...Object.values(getCategoryRuleTheme(true)),
    ...Object.values(getCategoryRuleTheme(false)),
    cumulativeCopy.title,
    cumulativeCopy.description,
    singleCopy.title,
    singleCopy.description,
  ];

  const bannedPhrases = [
    "não é ",
    "silencioso",
    "silenciosa",
    "segredo",
    "clareza",
    "ninguém te conta",
    "coisas que ninguém te conta",
    "ninguém fala sobre",
  ];
  const bannedTailwindPalettes = ["gray-", "emerald-", "amber-"];
  const emojiRegex = /\p{Extended_Pictographic}/u;

  for (const text of exportedStrings) {
    assert.equal(typeof text, "string");
    assert.ok(!text.includes("\u2014"), `Found forbidden em-dash in: ${text}`);
    assert.ok(!emojiRegex.test(text), `Found forbidden emoji in: ${text}`);

    const lower = text.toLowerCase();
    for (const banned of bannedPhrases) {
      assert.ok(!lower.includes(banned), `Found banned phrase "${banned}" in: ${text}`);
    }
    for (const palette of bannedTailwindPalettes) {
      assert.ok(!lower.includes(palette), `Found forbidden Tailwind palette "${palette}" in: ${text}`);
    }
  }
});

test("globals.css defines official category color tokens and all 8 graduation card/swatch classes", () => {
  const globalsCss = fs.readFileSync(
    path.resolve(testDirectory, "../../app/globals.css"),
    "utf8",
  );

  for (const token of [
    "--cat-cum-bg: #e7ecf8",
    "--cat-cum-bg-soft: #eef2fb",
    "--cat-cum-header: #dbe3f5",
    "--cat-cum-border: #9fb0dc",
    "--cat-cum-text: var(--navy-deep)",
    "--cat-cum-muted: #394368",
    "--cat-single-bg: #fce9e8",
    "--cat-single-bg-soft: #fdf1f0",
    "--cat-single-header: #f9dad8",
    "--cat-single-border: #e09694",
    "--cat-single-text: #2a1010",
    "--cat-single-muted: #6e2b29",
    ".graduation-card-cumulative",
    ".graduation-card-cumulative-soft",
    ".graduation-card-cumulative-header",
    ".graduation-swatch-cumulative",
    ".graduation-card-single",
    ".graduation-card-single-soft",
    ".graduation-card-single-header",
    ".graduation-swatch-single",
  ]) {
    assert.ok(globalsCss.includes(token), `Expected globals.css to contain ${token}`);
  }
});

test("BeltBadge renders accessible role/aria-label/title when icon-only with title and preserves aria-hidden otherwise", () => {
  const { BeltBadge } = loadModule("../../components/graduation/BeltBadge.tsx");

  const iconOnlyWithTitle = renderToStaticMarkup(
    React.createElement(BeltBadge, {
      beltColor: "white",
      compact: true,
      title: "Faixa Branca",
    }),
  );
  assert.ok(iconOnlyWithTitle.includes('role="img"'));
  assert.ok(iconOnlyWithTitle.includes('aria-label="Faixa Branca"'));
  assert.ok(iconOnlyWithTitle.includes('title="Faixa Branca"'));
  assert.ok(!iconOnlyWithTitle.includes("aria-hidden"));

  const iconOnlyDecorative = renderToStaticMarkup(
    React.createElement(BeltBadge, {
      beltColor: "green",
      compact: true,
    }),
  );
  assert.ok(iconOnlyDecorative.includes('aria-hidden="true"'));
  assert.ok(!iconOnlyDecorative.includes('role="img"'));

  const labeledWithTitle = renderToStaticMarkup(
    React.createElement(BeltBadge, {
      beltColor: "black",
      label: "1º Dan",
      title: "1º Dan",
    }),
  );
  assert.ok(labeledWithTitle.includes('aria-hidden="true"'));
  assert.ok(!labeledWithTitle.includes('role="img"'));
  assert.ok(labeledWithTitle.includes("<span>1º Dan</span>"));
});

test("CategoryRuleLegend renders accessible note bar with blue and carmine swatches in standard and compact variants", () => {
  const { CategoryRuleLegend } = loadModule(
    "../../components/graduation/CategoryRuleLegend.tsx",
  );

  const standardHtml = renderToStaticMarkup(
    React.createElement(CategoryRuleLegend, { className: "mb-4" }),
  );
  assert.ok(standardHtml.includes('role="note"'));
  assert.ok(standardHtml.includes('aria-label="Legenda das cores das categorias"'));
  assert.ok(standardHtml.includes("Legenda:"));
  assert.ok(standardHtml.includes("graduation-swatch-cumulative"));
  assert.ok(standardHtml.includes("graduation-swatch-single"));
  assert.ok(standardHtml.includes("Card azul:"));
  assert.ok(standardHtml.includes("cumulativo (inclui faixas anteriores)"));
  assert.ok(standardHtml.includes("Card carmim:"));
  assert.ok(standardHtml.includes("somente a faixa atual"));
  assert.ok(standardHtml.includes("mb-4"));

  const compactHtml = renderToStaticMarkup(
    React.createElement(CategoryRuleLegend, { compact: true }),
  );
  assert.ok(compactHtml.includes("flex-col"));
});
