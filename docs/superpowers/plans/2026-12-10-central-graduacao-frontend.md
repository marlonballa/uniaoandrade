# Central de Graduação (Fase 1: Frontend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete interactive frontend for the União Andrade Graduation Center (`/graduacao` public study platform and `/admin/graduacao` full CRUD admin panel) seeded from real repository curriculum data and synchronized locally in the browser for approval before Phase 2 backend work.

**Architecture:** Isolate all curriculum types, cumulative exam rules, CRUD reducers, real Markdown seeding, and `localStorage` persistence under `frontend/lib/graduation/` so Phase 2 can replace only the storage adapter with Neon relational tables and API routes without rewriting screen components. Render `/graduacao` and `/admin/graduacao` as Next.js App Router pages that hydrate client workspaces from server-built real initial data.

**Tech Stack:** Next.js 16.3.3 (App Router), React 19, TypeScript 5, Tailwind CSS 4, `gray-matter`, Node built-in test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-10-central-graduacao-design.md`

## Global Constraints

- Stack: Next.js 16.3.3 App Router + Tailwind CSS 4 in `frontend/`. No new runtime npm dependencies required.
- Design system (`frontend/DESIGN.md`): use existing tokens (`navy-deep`, `navy`, `navy-light`, `paper`, `surface`, `ink`, `muted`, `line`, `red` as accent only) and fixed font roles (`font-brand` Bevan for brand mark, `font-display` Unbounded for headings, `font-sans` Space Grotesk for body and controls). Reuse `.belt-guide-belt--<color>` markers from `frontend/app/globals.css`.
- Copy rules (`PRODUCT.md`): Brazilian Portuguese only; never use em-dash; never use artificial contrast phrasing; never use emojis; never use competition or artificial urgency wording; never invent technical movements or curriculum content.
- Existing files: preserve `frontend/content/blog/kibon-donjak-faixas-coloridas.md`, `frontend/content/blog/bal-ki-sul-tecnicas-de-chutes.md`, Open Andrade flows, and pending CMS edits in `master`.
- Production safety: `/admin/graduacao` must enforce `hasValidAdminSession` whenever `NODE_ENV === "production"` or `hasAdminConfiguration()` is true; direct local preview is allowed only in non-production when no admin credentials are configured.

## Review Focus

1. Corrupted or incompatible `localStorage` JSON (or oversized local image upload > 500 KB): storage loader must fall back cleanly to `initialCurriculum` without throwing, and local image preview must reject files over 500 KB with a Portuguese error message.
2. Moving an item to another belt where an identical title already exists in the same category: `updateItem` must throw `GraduationValidationError` instead of duplicating titles or leaving gaps in `order`.
3. Restoring an archived item when its original index exceeds current list length: `restoreItem` must clamp the target index within `[0, activeItems.length]` and normalize `order` contiguously (`0..n-1`).
4. Deleting a category with active items vs archived-only items: `deleteCategory` must throw `GraduationValidationError` when active items exist, and must cascade-remove orphaned archived items when deleting a category with 0 active items.
5. Accent/case-insensitive student search and empty-category hiding: `buildCumulativeExamView` must match queries ignoring accents and casing across `title`, `subtitle`, and `notes`, and must omit visible categories with 0 cumulative items up to the selected belt.

---

## File Structure

- `frontend/lib/graduation/types.ts`: Shared TypeScript contract (`BeltSlug`, `GraduationBeltColor`, `GraduationBelt`, `GraduationCategory`, `GraduationItem`, `GraduationCurriculum`, `CumulativeItemView`, `CumulativeCategoryGroup`, `CumulativeExamSummary`).
- `frontend/lib/graduation/constants.ts`: `DEFAULT_GRADUATION_BELTS` (9 colored belts), `INITIAL_CATEGORY_NAMES` (17 ordered categories), `GRADUATION_MIGRATED_BLOG_SLUGS` (mapping `kibon-donjak-faixas-coloridas` and `bal-ki-sul-tecnicas-de-chutes` to `/graduacao` category slugs), storage keys, and max local image byte limit.
- `frontend/lib/graduation/rules.ts`: Pure domain helpers, cumulative exam builder, category progression builder, Dans CRUD (`createDanBelt`, `updateDanBelt`, `deleteDanBelt`), and immutable category/item CRUD + drag-and-drop move reducers (`moveCategoryToIndex`, `moveItemToIndex`).
- `frontend/lib/graduation/rules.test.mjs`: `node --test` unit tests for pure domain logic, Dans CRUD, drag-and-drop index moves, and Review Focus cases 2, 3, 4, and 5.
- `frontend/lib/graduation/seed-server.ts`: Server-only importer turning `kibon-donjak-faixas-coloridas.md` and `bal-ki-sul-tecnicas-de-chutes.md` into the initial `GraduationCurriculum` (9 initial belts, 17 categories; real data for Kibon Donjak, Bal Ki Sul, and Poomsae; 14 empty categories).
- `frontend/lib/graduation/seed-server.test.mjs`: `node --test` verification of real-data import counts, Poomsae extraction, and 1-to-1 video mapping.
- `frontend/lib/graduation/storage.ts`: Client persistence adapter (`localStorage` + `storage` event sync + student study checklist) with corruption/size guards (Review Focus case 1).
- `frontend/lib/graduation/storage.test.mjs`: `node --test` verification of storage fallback on corrupted JSON and image size validation.
- `frontend/app/globals.css`: Add `.belt-guide-belt--black` (Faixa Preta for Dans) alongside existing colored belt CSS variables.
- `frontend/components/graduation/BeltBadge.tsx`: Reusable belt strip visual marker (colored belts + black Dan belts) and belt pill component.
- `frontend/components/graduation/MediaModals.tsx`: On-demand YouTube player modal and reference image lightbox modal.
- `frontend/components/graduation/GraduationHub.tsx`: Complete public student study platform (`/graduacao`) with **Por Faixa (Meu Exame)** and **Por Categoria** modes, support for `?faixa=` and `?modo=categoria&categoria=` URL params, dynamic belts (9 colored + any created Dans), cumulative filtering, search, and local study checklist.
- `frontend/app/graduacao/page.tsx`: Public route loading initial curriculum and rendering `<Header />`, `<GraduationHub />`, `<Footer />`.
- `frontend/lib/routes.ts`: Add `/graduacao` (`Graduação`) to `ROUTES`, `NAV_LINKS`, and `FOOTER_LINKS`.
- `frontend/app/blog/page.tsx`, `frontend/app/blog/[slug]/page.tsx`, `frontend/app/sitemap.ts`: Remove `kibon-donjak-faixas-coloridas` and `bal-ki-sul-tecnicas-de-chutes` from `/blog` listing and `sitemap.ts`, and permanently redirect those two blog URLs to `/graduacao?modo=categoria&categoria=...`.
- `frontend/components/graduation-admin/CategoryManagerTab.tsx`: Full category CRUD UI (create, inline edit, drag-and-drop + `[↑][↓]` reorder, visibility toggle, safe delete).
- `frontend/components/graduation-admin/DanManagerTab.tsx`: Full Dans CRUD UI (view the 9 base colored belts, create new Dans such as `1º Dan`, `2º Dan`, edit Dan name/grade, delete Dans without active items).
- `frontend/components/graduation-admin/ItemDetailPanel.tsx`: Column 3 editor for item fields, belt/Dan move, 1-to-1 YouTube link/title, optional image URL/local file preview, and archive action.
- `frontend/components/graduation-admin/ArchiveTab.tsx`: Archived items list with restore and `<dialog>` permanent delete confirmation.
- `frontend/components/graduation-admin/GraduationAdminClient.tsx`: Admin workspace shell with Phase 1 local banner, tabs (`Editor`, `Categorias`, `Faixas e Dans`, `Arquivo`), and 3-column editor with HTML5 drag-and-drop item reordering.
- `frontend/app/admin/graduacao/page.tsx`: Protected admin route using existing admin password/session (with dev-only local preview when admin env is absent).
- `frontend/app/admin/page.tsx`: Add **Graduação** card linking to `/admin/graduacao`.

---

### Task 1: Domain Types, Constants, Pure Cumulative Rules, and CRUD Reducers

**Files:**
- Create: `frontend/lib/graduation/types.ts`
- Create: `frontend/lib/graduation/constants.ts`
- Create: `frontend/lib/graduation/rules.ts`
- Create: `frontend/lib/graduation/rules.test.mjs`

**Interfaces:**
- Consumes: `BeltColor` from `@/lib/blog`
- Produces:
  - `frontend/lib/graduation/types.ts`: `BeltSlug` (`string`), `GraduationBeltColor` (`BeltColor | "black"`), `GraduationBelt` (includes `isCustomDan: boolean`), `GraduationCategory`, `GraduationItem`, `GraduationCurriculum` (includes `belts: GraduationBelt[]`), `CumulativeScope`, `CumulativeItemView`, `CumulativeCategoryGroup`, `CumulativeExamSummary`, `CategoryBeltGroup`
  - `frontend/lib/graduation/constants.ts`: `DEFAULT_GRADUATION_BELTS: readonly GraduationBelt[]`, `INITIAL_CATEGORY_NAMES: readonly string[]`, `GRADUATION_MIGRATED_BLOG_SLUGS: Readonly<Record<string, string>>`, `GRADUATION_STORAGE_KEY`, `STUDY_CHECKLIST_STORAGE_KEY`, `MAX_LOCAL_IMAGE_BYTES` (`500 * 1024`)
  - `frontend/lib/graduation/rules.ts`:
    - `GraduationValidationError`
    - `slugifyGraduationName(value: string): string`
    - `extractYouTubeVideoId(input: string): string | null`
    - `getBeltIndex(belts: readonly GraduationBelt[], slug: BeltSlug): number`
    - `buildCumulativeExamView(curriculum: GraduationCurriculum, targetBelt: BeltSlug, options?: { scope?: CumulativeScope; categoryId?: string | null; query?: string }): CumulativeExamSummary`
    - `buildCategoryProgressionView(curriculum: GraduationCurriculum, categoryId: string): CategoryBeltGroup[]`
    - `createDanBelt(curriculum: GraduationCurriculum, input: { name: string; grade: string }): { curriculum: GraduationCurriculum; belt: GraduationBelt }`
    - `updateDanBelt(curriculum: GraduationCurriculum, beltSlug: BeltSlug, patch: { name?: string; grade?: string }): GraduationCurriculum`
    - `deleteDanBelt(curriculum: GraduationCurriculum, beltSlug: BeltSlug): GraduationCurriculum` (only allows deleting `isCustomDan: true` belts with 0 active items; purges archived items for that Dan)
    - `createCategory(curriculum: GraduationCurriculum, input: { name: string; description?: string; visible?: boolean }): { curriculum: GraduationCurriculum; category: GraduationCategory }`
    - `updateCategory(curriculum: GraduationCurriculum, categoryId: string, patch: { name?: string; description?: string; visible?: boolean }): GraduationCurriculum`
    - `reorderCategory(curriculum: GraduationCurriculum, categoryId: string, direction: -1 | 1): GraduationCurriculum`
    - `moveCategoryToIndex(curriculum: GraduationCurriculum, categoryId: string, targetIndex: number): GraduationCurriculum` (used by drag-and-drop)
    - `deleteCategory(curriculum: GraduationCurriculum, categoryId: string): GraduationCurriculum`
    - `createItem(curriculum: GraduationCurriculum, input: { categoryId: string; beltSlug: BeltSlug; title: string; subtitle?: string; notes?: string; videoId?: string | null; videoTitle?: string | null; imageUrl?: string | null; imageAlt?: string | null }): { curriculum: GraduationCurriculum; item: GraduationItem }`
    - `updateItem(curriculum: GraduationCurriculum, itemId: string, patch: { beltSlug?: BeltSlug; title?: string; subtitle?: string; notes?: string; videoId?: string | null; videoTitle?: string | null; imageUrl?: string | null; imageAlt?: string | null }): GraduationCurriculum`
    - `reorderItem(curriculum: GraduationCurriculum, itemId: string, direction: -1 | 1): GraduationCurriculum`
    - `moveItemToIndex(curriculum: GraduationCurriculum, itemId: string, targetIndex: number): GraduationCurriculum` (used by drag-and-drop)
    - `archiveItem(curriculum: GraduationCurriculum, itemId: string, archivedAt?: string): GraduationCurriculum`
    - `restoreItem(curriculum: GraduationCurriculum, itemId: string): GraduationCurriculum`
    - `permanentlyDeleteItem(curriculum: GraduationCurriculum, itemId: string): GraduationCurriculum`

- [ ] **Step 1: Write the failing test suite `frontend/lib/graduation/rules.test.mjs`**

Use the same `ts.transpileModule` loader pattern as `frontend/lib/open-andrade/pix.test.mjs` to import `./constants.ts` and `./rules.ts`. Include tests asserting:
- `DEFAULT_GRADUATION_BELTS` has 9 entries in exact order from `branca` (`10º e 9º gub`) to `vermelha-ponta-preta` (`1º gub`) and `INITIAL_CATEGORY_NAMES` has the exact 17 names in order (`Físico` ... `Filosofia do Taekwondo`).
- `createDanBelt` appends a `black` (`isCustomDan: true`) belt after `vermelha-ponta-preta`, `buildCumulativeExamView` for `1-dan` includes all 9 colored belts + `1-dan` items, `deleteDanBelt` blocks deleting base colored belts or Dans with active items and purges archived items when deleting an empty Dan.
- `extractYouTubeVideoId` accepts 11-char IDs, `youtu.be/<id>`, `youtube.com/watch?v=<id>`, `youtube.com/shorts/<id>`, and rejects invalid URLs.
- `buildCumulativeExamView` for `verde` includes `branca`, `amarela`, `amarela-ponta-verde`, and `verde` items in ascending belt order and `order`, marks `verde` items `isNewInTargetBelt: true` and earlier items `false`, respects `scope: "new-only"`, omits hidden categories and visible categories with 0 items up to `verde` (Review Focus #5), and matches `"taegeuk"` or `"defesa"` case-insensitively and accent-insensitively across `title`, `subtitle`, and `notes` (Review Focus #5).
- `createCategory`, `updateCategory`, `reorderCategory`, `moveCategoryToIndex` maintain contiguous `order` (`0..n-1`) and reject duplicate slugs/names.
- `deleteCategory` throws `GraduationValidationError` when active items exist, and removes both the category and any archived-only items belonging to it when 0 active items exist (Review Focus #4).
- `createItem`, `reorderItem`, `moveItemToIndex`, `updateItem` enforce uniqueness per `(categoryId, beltSlug, title)` (case-insensitive trimmed), allow identical titles on different belts, reject moving an item to a belt that already has the same title (Review Focus #2), and normalize `order` in both old and new belts after a move.
- `archiveItem`, `restoreItem`, `permanentlyDeleteItem` preserve `originalOrder`, clamp `restoreItem` when `originalOrder` exceeds current list length (Review Focus #3), and normalize `order` contiguously.

- [ ] **Step 2: Run the test to verify it fails**

Run (from `frontend/`): `node --test lib/graduation/rules.test.mjs`
Expected: FAIL because `constants.ts` and `rules.ts` do not exist yet.

- [ ] **Step 3: Implement `types.ts`, `constants.ts`, and `rules.ts`**

Create `frontend/lib/graduation/types.ts`, `frontend/lib/graduation/constants.ts`, and `frontend/lib/graduation/rules.ts` implementing the exact exported types, 9 belts, 17 initial category names, and pure functions listed in Interfaces. Use `crypto.randomUUID()` for generated IDs (falling back to deterministic suffix only if needed). Keep `rules.ts` completely free of `fs`, `window`, or React imports.

- [ ] **Step 4: Run tests to verify they pass**

Run (from `frontend/`): `node --test lib/graduation/rules.test.mjs`
Expected: PASS (all assertions green).

- [ ] **Step 5: Commit**

```powershell
git add frontend/lib/graduation/types.ts frontend/lib/graduation/constants.ts frontend/lib/graduation/rules.ts frontend/lib/graduation/rules.test.mjs
git commit -m "feat(graduation): add domain types, cumulative rules, and CRUD reducers"
```

---

### Task 2: Real-Data Markdown Importer and Client Storage Adapter

**Files:**
- Create: `frontend/lib/graduation/seed-server.ts`
- Create: `frontend/lib/graduation/seed-server.test.mjs`
- Create: `frontend/lib/graduation/storage.ts`
- Create: `frontend/lib/graduation/storage.test.mjs`
- Modify: `frontend/package.json` (`test` script)

**Interfaces:**
- Consumes: `getPostBySlug` from `@/lib/blog`; `GraduationCurriculum`, `GraduationItem`, `BeltSlug` from `./types`; `DEFAULT_GRADUATION_BELTS`, `INITIAL_CATEGORY_NAMES`, `GRADUATION_STORAGE_KEY`, `STUDY_CHECKLIST_STORAGE_KEY`, `MAX_LOCAL_IMAGE_BYTES` from `./constants`; `slugifyGraduationName` from `./rules`
- Produces:
  - `frontend/lib/graduation/seed-server.ts`: `buildInitialGraduationCurriculum(): GraduationCurriculum`
  - `frontend/lib/graduation/storage.ts`:
    - `loadStoredCurriculum(fallback: GraduationCurriculum): GraduationCurriculum`
    - `saveStoredCurriculum(curriculum: GraduationCurriculum): void`
    - `resetStoredCurriculum(fallback: GraduationCurriculum): GraduationCurriculum`
    - `subscribeCurriculumChanges(fallback: GraduationCurriculum, onChange: (next: GraduationCurriculum) => void): () => void`
    - `validateLocalImageSize(byteSize: number): { ok: true } | { ok: false; error: string }`
    - `loadStudyChecklist(): string[]`
    - `toggleStudyChecklistItem(itemId: string): string[]`
    - `clearStudyChecklist(): string[]`

- [ ] **Step 1: Write failing tests `seed-server.test.mjs` and `storage.test.mjs`**

In `frontend/lib/graduation/seed-server.test.mjs`:
- Assert `buildInitialGraduationCurriculum()` returns exactly 17 categories matching `INITIAL_CATEGORY_NAMES` in order (`0..16`).
- Assert `Kibon Donjak` imports all sequences across all 9 belts from `kibon-donjak-faixas-coloridas.md`, preserves `"Ap Kubi Bande Olgul Makki"` in both `branca` and `amarela`, maps `videoId: "BNCR5Y2kXFs"` (`Arae Makki`) onto `"Ap Kubi Bande Arae Makki"`, maps `videoId: "hj6DToSwJng"` (`Sonnal Makki`) onto `"Beom Seogui Sonnal Momtong Makki"` in `vermelha-ponta-preta`, and does not guess a video mapping for the 2 descriptive Azul strings.
- Assert `Bal Ki Sul` imports all 5 groups onto their entry belts (`branca`, `amarela`, `verde`, `azul`, `vermelha`) with exact sequence counts (`7`, `4`, `5`, `5`, `5`).
- Assert `Poomsae` imports all 9 forms (`Saju Poomsae` through `Taegeuk Pal Jang`) with `formNote` mapped to `subtitle`.
- Assert the remaining 14 categories have `0` items.

In `frontend/lib/graduation/storage.test.mjs` (Review Focus #1):
- Mock a minimal `localStorage` object on `globalThis.window` and assert `loadStoredCurriculum(fallback)` returns `fallback` when stored value is malformed JSON, missing `categories`/`items`, or wrong schema version.
- Assert `saveStoredCurriculum` + `loadStoredCurriculum` round-trips cleanly and `resetStoredCurriculum` clears the key and returns `fallback`.
- Assert `validateLocalImageSize(600 * 1024)` returns `{ ok: false, error: ... }` and `validateLocalImageSize(200 * 1024)` returns `{ ok: true }`.

- [ ] **Step 2: Run tests to verify they fail**

Run (from `frontend/`): `node --test lib/graduation/seed-server.test.mjs lib/graduation/storage.test.mjs`
Expected: FAIL because `seed-server.ts` and `storage.ts` do not exist yet.

- [ ] **Step 3: Implement `seed-server.ts` and `storage.ts`, and register tests in `frontend/package.json`**

- `seed-server.ts`: read `kibon-donjak-faixas-coloridas` and `bal-ki-sul-tecnicas-de-chutes` via `getPostBySlug`, generate stable deterministic IDs (`cat-<slug>`, `item-<categorySlug>-<beltSlug>-<index>`) so initial checklists and local state stay stable across reloads, and stamp `schemaVersion: 1`.
- `storage.ts`: guard all `window.localStorage` reads/writes with `try/catch`, validate parsed payload shape (`schemaVersion === 1`, array checks on `categories` and `items`), dispatch a custom window event (`uniao-andrade:graduation-updated`) alongside listening to `storage` so same-tab and cross-tab updates stay synchronized.
- Update `frontend/package.json` `"test"` script to: `"node --test lib/open-andrade/pix.test.mjs lib/graduation/rules.test.mjs lib/graduation/seed-server.test.mjs lib/graduation/storage.test.mjs"`.

- [ ] **Step 4: Run full test suite**

Run (from `frontend/`): `npm test`
Expected: PASS (all 4 test files green).

- [ ] **Step 5: Commit**

```powershell
git add frontend/lib/graduation/seed-server.ts frontend/lib/graduation/seed-server.test.mjs frontend/lib/graduation/storage.ts frontend/lib/graduation/storage.test.mjs frontend/package.json
git commit -m "feat(graduation): add real markdown seeder and resilient local storage adapter"
```

---

### Task 3: Public Student Learning Platform (`/graduacao`), Site Navigation, and Blog Consolidation

**Files:**
- Modify: `frontend/app/globals.css:275-290`
- Create: `frontend/components/graduation/BeltBadge.tsx`
- Create: `frontend/components/graduation/MediaModals.tsx`
- Create: `frontend/components/graduation/GraduationHub.tsx`
- Create: `frontend/app/graduacao/page.tsx`
- Modify: `frontend/lib/routes.ts:86-123`
- Modify: `frontend/app/blog/page.tsx:26-35`
- Modify: `frontend/app/blog/[slug]/page.tsx:19-35`
- Modify: `frontend/app/sitemap.ts:17-34`

**Interfaces:**
- Consumes: `GraduationCurriculum`, `GraduationBelt`, `GraduationItem`, `BeltSlug`, `CumulativeScope` from `@/lib/graduation/types`; `GRADUATION_MIGRATED_BLOG_SLUGS` from `@/lib/graduation/constants`; `buildCumulativeExamView`, `buildCategoryProgressionView` from `@/lib/graduation/rules`; `loadStoredCurriculum`, `subscribeCurriculumChanges`, `loadStudyChecklist`, `toggleStudyChecklistItem`, `clearStudyChecklist` from `@/lib/graduation/storage`; `buildInitialGraduationCurriculum` from `@/lib/graduation/seed-server`; `Header` and `Footer` from `@/components/*`
- Produces:
  - `.belt-guide-belt--black` CSS variables in `frontend/app/globals.css` (black main + gold/red-free deep black tip for Dan belts)
  - `BeltBadge({ beltColor, label?, compact? })` in `frontend/components/graduation/BeltBadge.tsx` (reused in Task 4 admin UI)
  - `YouTubeEmbedModal({ videoId, title, onClose })` and `ImageLightboxModal({ src, alt, onClose })` in `frontend/components/graduation/MediaModals.tsx` (reused in Task 4 admin UI)
  - Public route `/graduacao` linked from `Header`, `Footer`, and `sitemap.ts` via `ROUTES`, `NAV_LINKS`, and `FOOTER_LINKS`
  - Redirect of `/blog/kibon-donjak-faixas-coloridas` and `/blog/bal-ki-sul-tecnicas-de-chutes` to `/graduacao?modo=categoria&categoria=...`, removed from `/blog` listing and `sitemap.ts`

- [ ] **Step 1: Add `/graduacao` to `frontend/lib/routes.ts`, add `.belt-guide-belt--black` to `frontend/app/globals.css`, and consolidate the 2 graduation blog posts into `/graduacao`**

- `routes.ts`: Add `{ href: "/graduacao", label: "Graduação", title: "Central de Graduação", description: "Conteúdo oficial e cumulativo dos exames de faixa da União Andrade em Catanduva, organizado por graduação e categoria técnica." }` to `ROUTES`, `NAV_LINKS`, and `FOOTER_LINKS`.
- `globals.css`: Add `.belt-guide-belt--black` and `.belt-guide-level--black` (`--belt-guide-belt-main: #181a20; --belt-guide-belt-tip: #c9a23f; --belt-guide-belt-wash: #f2f2f4;` — black belt with subtle gold Dan tip bar).
- `app/blog/page.tsx` and `app/sitemap.ts`: filter out posts whose `slug` is in `GRADUATION_MIGRATED_BLOG_SLUGS`.
- `app/blog/[slug]/page.tsx`: if `slug` is in `GRADUATION_MIGRATED_BLOG_SLUGS`, call `permanentRedirect(\`/graduacao?modo=categoria&categoria=${targetCategorySlug}\`)` (and exclude them from `generateStaticParams`).

- [ ] **Step 2: Build shared visual components `BeltBadge.tsx` and `MediaModals.tsx`**

- `BeltBadge.tsx`: renders the `.belt-guide-belt belt-guide-belt--<beltColor>` strip from `globals.css` (supporting all 9 colored belts + `"black"` for Dans) with optional text label.
- `MediaModals.tsx`:
  - `YouTubeEmbedModal`: mounts the `https://www.youtube-nocookie.com/embed/<videoId>?rel=0` iframe only when open, closes on `Escape` or backdrop click, includes a direct YouTube fallback link.
  - `ImageLightboxModal`: displays enlarged reference image with caption/alt and close button.

- [ ] **Step 3: Build `GraduationHub.tsx` and `frontend/app/graduacao/page.tsx`**

Implement `GraduationHub.tsx` (`"use client"`) matching the approved design spec and `frontend/DESIGN.md`, rendering `curriculum.belts` dynamically (9 colored belts + any Dans added in `/admin/graduacao`) and honoring initial URL search params (`?faixa=<slug>` or `?modo=categoria&categoria=<slug>`):
- Hero in `bg-navy-deep` with `text-red` eyebrow (`CENTRAL DE GRADUAÇÃO`), `font-display` title (`Conteúdo oficial dos exames de faixa`), calm explanation of the cumulative rule (`O conteúdo é cumulativo: cada exame inclui os movimentos novos da sua faixa somados a tudo que foi estudado nas faixas anteriores.`), and mode switcher (`Estudar por faixa` vs `Explorar por categoria`).
- **Modo Estudar por faixa (padrão):**
  - Interactive belt/Dan selector bar displaying each graduation's `BeltBadge`, name, and grade (`10º e 9º gub` .. `1º gub` + any custom Dans).
  - Summary banner for the selected belt/Dan showing total required items (`X novos nesta graduação` + `Y de graduações anteriores`), local study checklist progress bar (`Z de N marcados como treinados`), and a `Zerar marcações` button when count > 0.
  - Controls bar: scope toggle (`Tudo do exame (cumulativo)` vs `Só novidades desta faixa`), search input (`Buscar movimento, tradução ou observação`), and category filter chips with counts.
  - Ordered category sections displaying each item with sequential execution number (`01`, `02`...), local checkbox (`Marcar como treinado`), combination `+` emphasis, origin badge (`Novo nesta faixa` in `bg-red/10 text-red-deep` vs previous belt `BeltBadge` + name), optional `subtitle`, expandable/inline `notes`, optional image thumbnail button opening `ImageLightboxModal`, and optional video button opening `YouTubeEmbedModal`.
  - Discreet note at the bottom of the list when there are visible categories still being filled in by the team, so students know the curriculum is actively maintained without showing empty cards.
- **Modo Explorar por categoria:**
  - Selectable cards for all visible categories that have at least 1 active item, displaying full belt-by-belt progression (`buildCategoryProgressionView`) across all belts and Dans.
- Hydrate from `loadStoredCurriculum(initialCurriculum)` inside `useEffect` and subscribe via `subscribeCurriculumChanges` so changes made in `/admin/graduacao` update `/graduacao` immediately.
- Create `frontend/app/graduacao/page.tsx` loading `buildInitialGraduationCurriculum()` on the server, passing `searchParams` (`faixa`, `modo`, `categoria`) into `<GraduationHub />`, and exporting metadata from `getRoute("/graduacao")`.

- [ ] **Step 4: Verify lint and typecheck**

Run (from `frontend/`): `npm run lint`
Expected: Exit code 0 with zero errors in the new graduation files.

- [ ] **Step 5: Commit**

```powershell
git add frontend/app/globals.css frontend/lib/routes.ts frontend/app/blog/page.tsx frontend/app/blog/[slug]/page.tsx frontend/app/sitemap.ts frontend/components/graduation/ frontend/app/graduacao/page.tsx
git commit -m "feat(graduation): build public cumulative study platform at /graduacao and consolidate blog guides"
```

---

### Task 4: Complete Admin CRUD Panel (`/admin/graduacao`) with Drag-and-Drop, Dans CRUD, and Admin Home Integration

**Files:**
- Create: `frontend/components/graduation-admin/CategoryManagerTab.tsx`
- Create: `frontend/components/graduation-admin/DanManagerTab.tsx`
- Create: `frontend/components/graduation-admin/ItemDetailPanel.tsx`
- Create: `frontend/components/graduation-admin/ArchiveTab.tsx`
- Create: `frontend/components/graduation-admin/GraduationAdminClient.tsx`
- Create: `frontend/app/admin/graduacao/page.tsx`
- Modify: `frontend/app/admin/page.tsx:13-27`

**Interfaces:**
- Consumes: `GraduationCurriculum`, `GraduationBelt`, `GraduationCategory`, `GraduationItem`, `BeltSlug` from `@/lib/graduation/types`; `MAX_LOCAL_IMAGE_BYTES` from `@/lib/graduation/constants`; all CRUD + Dan + drag-and-drop reducers (`moveCategoryToIndex`, `moveItemToIndex`, `createDanBelt`, `updateDanBelt`, `deleteDanBelt`, etc.) + `extractYouTubeVideoId` + `getBeltIndex` from `@/lib/graduation/rules`; `loadStoredCurriculum`, `saveStoredCurriculum`, `resetStoredCurriculum`, `validateLocalImageSize` from `@/lib/graduation/storage`; `buildInitialGraduationCurriculum` from `@/lib/graduation/seed-server`; `hasAdminConfiguration`, `hasValidAdminSession` from `@/lib/open-andrade/admin-session`; `BeltBadge` from `@/components/graduation/BeltBadge`; `YouTubeEmbedModal` from `@/components/graduation/MediaModals`
- Produces:
  - Complete interactive admin route `/admin/graduacao` with 4 tabs (`Editor`, `Categorias`, `Faixas e Dans`, `Arquivo`) and HTML5 drag-and-drop ordering for categories and movements
  - Third card **Graduação** on `/admin` linking to `/admin/graduacao`

- [ ] **Step 1: Build `CategoryManagerTab.tsx` and `DanManagerTab.tsx`**

- `CategoryManagerTab.tsx`:
  - New category form: name (required), short description (optional), initial visibility toggle.
  - Ordered list of all categories supporting **HTML5 drag-and-drop** (drag handle, visual drop target border, calls `moveCategoryToIndex`) AND `[↑][↓]` accessible buttons (`reorderCategory`), showing position (`01`..`17+`), name, description, active/archived counts, inline edit, visibility toggle, and safe delete (blocked with explanation when active items > 0; confirmation dialog when empty or archived-only).
- `DanManagerTab.tsx`:
  - Shows the 9 base colored belts (read-only base) followed by all custom **Dans** (`isCustomDan: true`).
  - Quick form to create a new Dan (auto-suggests next Dan number, e.g., `Preta 1º Dan` / `1º Dan`, `Preta 2º Dan` / `2º Dan`..., calls `createDanBelt`), inline edit for custom Dan name/grade (`updateDanBelt`), and safe delete for Dans with 0 active items (`deleteDanBelt`).

- [ ] **Step 2: Build `ItemDetailPanel.tsx` and `ArchiveTab.tsx`**

- `ItemDetailPanel.tsx` (Column 3):
  - Edits the selected `GraduationItem`: `title`, `subtitle` (tradução ou resumo curto), `beltSlug` (select across all belts including any created Dans to move the item), and `notes` (explicação ou observações).
  - **1-to-1 YouTube video section:** input accepting full YouTube URL or 11-char ID (`extractYouTubeVideoId`), optional `videoTitle`, thumbnail preview with button to preview in `YouTubeEmbedModal`, and `Remover vídeo` button.
  - **Optional image section:** URL input OR local file picker (validated with `validateLocalImageSize`, reading to data URL via `FileReader`), `imageAlt` input, thumbnail preview, and `Remover imagem` button.
  - **Archive button:** calls `archiveItem` with clear status feedback.
- `ArchiveTab.tsx`:
  - Lists archived items with origin category name, `BeltBadge`, archive timestamp, `Restaurar` button (`restoreItem`), and `Excluir definitivamente` button opening a native `<dialog>` confirmation modal (`permanentlyDeleteItem`).

- [ ] **Step 3: Build `GraduationAdminClient.tsx`, `frontend/app/admin/graduacao/page.tsx`, and update `frontend/app/admin/page.tsx`**

- `GraduationAdminClient.tsx`:
  - Top amber local-preview banner: `Prévia interativa local: alterações salvas neste navegador até conectarmos o banco.` with actions `Abrir /graduacao` (new tab) and `Restaurar dados iniciais` (with confirmation).
  - Admin header matching `frontend/app/admin/page.tsx` (`UNIÃO ANDRADE · ÁREA DA EQUIPE`), link back to `/admin`, and tab switcher: `Editor`, `Categorias (<count>)`, `Faixas e Dans (<count>)`, `Arquivo (<count>)`.
  - **Editor tab (3-column responsive grid, stacked on mobile):**
    - Column 1: Category selector dropdown + compact list of all belts (9 colored + any created Dans) showing `<novos> novos · <acumulados> no exame` for the selected category.
    - Column 2: Selected `(category, belt)` header, quick-add movement form (`Novo movimento` + `Adicionar`), and ordered movement list supporting **HTML5 drag-and-drop reordering** (visible grip handle, drag state styling, drop target highlight, calls `moveItemToIndex`) alongside `[↑][↓]` accessible buttons (`reorderItem`), selection highlight, and badges for video/image/notes.
    - Column 3: `<ItemDetailPanel />` for the active item (or a clean empty state prompting to select or add a movement).
  - Persists every mutation immediately via `saveStoredCurriculum` and surfaces any `GraduationValidationError` in an accessible `role="alert"` banner.
- `frontend/app/admin/graduacao/page.tsx`:
  - Enforce `hasValidAdminSession(request)` and redirect to `/admin/login` whenever `process.env.NODE_ENV === "production"` or `hasAdminConfiguration()` is true; in local development without admin credentials configured, allow direct preview. Pass `buildInitialGraduationCurriculum()` to `<GraduationAdminClient />`.
- `frontend/app/admin/page.tsx`:
  - Add the third tool card `{ href: "/admin/graduacao", eyebrow: "Graduação", title: "Graduação", description: "Gerencie categorias do exame, faixas e Dans, movimentos, ordem de execução e vídeos de estudo." }` and update the grid to `md:grid-cols-3`.

- [ ] **Step 4: Verify lint and tests**

Run (from `frontend/`): `npm test; npm run lint`
Expected: Both commands exit with code 0.

- [ ] **Step 5: Commit**

```powershell
git add frontend/components/graduation-admin/ frontend/app/admin/graduacao/page.tsx frontend/app/admin/page.tsx
git commit -m "feat(graduation): build full admin CRUD panel at /admin/graduacao"
```

---

### Task 5: Production Build Verification and Interactive Browser Smoke Check

**Files:**
- Verify only (fix any issues found during build or browser smoke check)

**Interfaces:**
- Consumes: `/graduacao` and `/admin/graduacao` built in Tasks 1 through 4

- [ ] **Step 1: Run full test suite, ESLint, and Next.js production build**

Run (from `frontend/`): `npm test; npm run lint; npm run build`
Expected: All tests PASS, ESLint exits 0, and `next build` succeeds with `/graduacao` and `/admin/graduacao` compiled cleanly.

- [ ] **Step 2: Run end-to-end interactive browser verification**

Start the local Next.js dev server (`npm run dev` in `frontend/`) and verify in the browser (desktop + mobile viewport):
1. Open `/graduacao`: verify Hero, 9-belt selector, cumulative counts increasing from `Branca` to `Vermelha ponta preta` (including `Bal Ki Sul`, `Kibon Donjak`, and `Poomsae`), `Novo nesta faixa` vs previous belt badges, search (`taegeuk`), `Só novidades desta faixa` toggle, local study checklist checkbox, YouTube modal opening on click, and `Explorar por categoria` mode.
2. Open `/admin/graduacao`: verify the 17 initial categories in order, create a new test category, reorder a category via drag-and-drop and arrow buttons, create a custom `1º Dan` belt in `Faixas e Dans`, add a movement to `Físico` on `Faixa Branca` and one on `1º Dan` with subtitle + notes + YouTube link, reorder movements via drag-and-drop, archive and restore a movement.
3. Return to `/graduacao`: confirm the new movement in `Físico` appears automatically on `Branca` AND cumulatively on `1º Dan` tagged `Faixa Branca`, and confirm `/blog` no longer lists Kibon Donjak or Bal Ki Sul while `/blog/kibon-donjak-faixas-coloridas` redirects to `/graduacao?modo=categoria&categoria=kibon-donjak`.
4. Click `Restaurar dados iniciais` in `/admin/graduacao` and confirm zero console errors and clean initial state.

- [ ] **Step 3: Commit any fixes from verification (if any)**

If Step 1 or Step 2 revealed any bug or responsive polish fix, commit it cleanly and re-run `npm test; npm run lint; npm run build`.
