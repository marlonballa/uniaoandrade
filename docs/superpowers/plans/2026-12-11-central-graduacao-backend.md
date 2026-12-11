# Central de Graduação (Fase 2: Backend Neon + APIs) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect the approved Central de Graduação frontend (`/graduacao` and `/admin/graduacao`) to Neon Postgres with transactional admin APIs, idempotent migration of real data (including any saved edits in `blog_donjak_editor_state`), optional Vercel Blob image uploads, and retirement of the legacy `/admin/blog` editor.

**Architecture:** Persist belts (9 colored + custom Dans), categories (17 initial + CRUD), and items (with 1-to-1 YouTube `video_id`/`video_title` and optional `image_url`) across three relational Neon tables (`graduation_belts`, `graduation_categories`, `graduation_items`). Route all admin mutations through a single session-protected transactional action endpoint (`POST /api/admin/graduation`) that reuses pure domain validation, executes atomic SQL via `@neondatabase/serverless`, calls `revalidatePath("/graduacao")`, and returns the fresh authoritative curriculum so the UI never drifts from Postgres.

**Tech Stack:** Next.js 16.3.3 (App Router, `runtime = "nodejs"`), React 19, TypeScript 5, `@neondatabase/serverless`, `@vercel/blob` (optional direct image upload), Node built-in test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-10-central-graduacao-design.md`

## Global Constraints

- Stack: Next.js 16.3.3 App Router + Neon Postgres (`frontend/lib/open-andrade/database.ts`) + signed admin session cookie (`frontend/lib/open-andrade/admin-session.ts`).
- Copy rules (`PRODUCT.md`): Brazilian Portuguese only for all user-facing strings and API error messages; never use em-dash; never use artificial contrast phrasing; never use emojis; never use competition or artificial urgency language; never invent curriculum content.
- Security: every route under `/api/admin/graduation/*` must check `hasValidAdminSession(request)` (401) and every `POST` route must also check `isSameOriginRequest(request)` (403); never return raw Postgres error strings or stack traces to clients; never accept `data:` or `javascript:` URLs in `image_url` on the backend API.
- Backwards compatibility: preserve `frontend/content/blog/kibon-donjak-faixas-coloridas.md` and `frontend/content/blog/bal-ki-sul-tecnicas-de-chutes.md` as initial seed sources and preserve any existing production edits stored in `public.blog_donjak_editor_state` during first-time seeding.
- Commit hygiene: keep Graduation backend commits isolated from unrelated pending CMS edits on `master` (never run `git add -A`).

## Review Focus

1. Stale Phase 1 `localStorage` overriding live Neon data on `/graduacao`: browsers that tested Phase 1 still hold `uniao-andrade:graduation-curriculum:v1`; when `persistenceMode === "database"`, `/graduacao` must ignore `GRADUATION_STORAGE_KEY` and render Neon's authoritative curriculum while keeping the student's personal `STUDY_CHECKLIST_STORAGE_KEY`.
2. Concurrent cold-start double-seeding on Vercel: two simultaneous initial requests on an empty database must serialize with `pg_advisory_xact_lock` plus `ON CONFLICT DO NOTHING` so belts, categories, and items are never duplicated or partially inserted.
3. Preserving existing production Kibon Donjak edits from `blog_donjak_editor_state`: first-time seeding must read `public.blog_donjak_editor_state` when the table and row exist (importing its edited sequences, videos, and archived movements), and gracefully fall back to the Markdown files when the legacy table does not exist.
4. Blocking `data:image/...` base64 bloat and unsafe URLs in Postgres: `POST /api/admin/graduation` must reject `data:`, `javascript:`, non-`http(s)`/non-`/` image URLs, and URLs over 2048 chars with HTTP 400 (`GraduationValidationError`).
5. Postgres constraint error mapping and expired sessions: unique violations (`23505`) and foreign-key restrictions (`23503`) must translate to HTTP 400 with clean Portuguese messages (never HTTP 500 or raw SQL errors), and HTTP 401 responses must halt mutations and show a direct link to `/admin/login`.

---

## File Structure

- `frontend/db/migrations/007_graduation_curriculum.sql`: Relational schema for `graduation_belts`, `graduation_categories`, and `graduation_items` with CHECK constraints, `ON DELETE RESTRICT` FKs, ordering indexes, and partial unique index on active item titles.
- `frontend/lib/graduation/rules.ts`: Tighten `updateItem` (auto-clear `videoTitle`/`imageAlt` when `videoId`/`imageUrl` is cleared), disambiguate renamed Dan slugs in `createDanBelt`, and export `validatePersistedImageUrl(url: string | null): string | null`.
- `frontend/lib/graduation/actions.ts`: Discriminated union `GraduationAdminAction`, strict runtime parser `parseGraduationAdminAction(raw: unknown): GraduationAdminAction`, and pure dispatcher `applyGraduationAction(curriculum, action): GraduationCurriculum`.
- `frontend/lib/graduation/actions.test.mjs`: `node --test` tests covering every action variant, malformed payloads, and Review Focus #4 (rejecting `data:` and invalid image URLs).
- `frontend/lib/graduation/seed-server.ts`: Extend `buildInitialGraduationCurriculum(options?: { donjakOverride?: DonjakSeedOverride })` to accept saved `blog_donjak_editor_state` levels and archived items cleanly.
- `frontend/lib/graduation/db.ts`: Server-only Neon Postgres repository (`isGraduationDatabaseConfigured`, `createGraduationRepository`, `readGraduationCurriculumFromDb`, `getPublicGraduationCurriculum`, `executeGraduationAdminAction`) with idempotent schema init, advisory-lock first seed, `blog_donjak_editor_state` preservation, atomic SQL transactions, and `23505`/`23503` error translation.
- `frontend/lib/graduation/db.test.mjs`: `node --test` tests using an injectable mock SQL runner verifying Review Focus #2 (advisory lock + idempotent seed), #3 (`blog_donjak_editor_state` preservation + missing-table fallback), and #5 (`23505`/`23503` mapping).
- `frontend/app/api/admin/graduation/route.ts`: Protected `GET` and `POST` handlers (`runtime = "nodejs"`) enforcing `hasValidAdminSession`, `isSameOriginRequest`, `revalidatePath("/graduacao")`, and `Cache-Control: no-store`.
- `frontend/app/api/admin/graduation/upload/route.ts`: Protected image-only Vercel Blob client upload handler (`image/jpeg`, `image/png`, `image/webp`, `image/avif`, max `5 MB`), returning 503 when `BLOB_READ_WRITE_TOKEN` is absent.
- `frontend/lib/graduation/api-client.ts`: Client-side typed HTTP adapter (`GraduationApiError`, `fetchAdminGraduation`, `runAdminGraduationAction`, `uploadGraduationImage`).
- `frontend/lib/graduation/api-client.test.mjs`: `node --test` tests verifying request serialization and HTTP 400/401/503 error handling.
- `frontend/app/graduacao/page.tsx` & `frontend/components/graduation/GraduationHub.tsx`: Read live curriculum via `getPublicGraduationCurriculum()` (`connection()`), pass `persistenceMode` so `"database"` mode ignores stale Phase 1 `GRADUATION_STORAGE_KEY` (Review Focus #1).
- `frontend/app/admin/graduacao/page.tsx`, `frontend/components/graduation-admin/GraduationAdminClient.tsx`, `frontend/components/graduation-admin/ItemDetailPanel.tsx`: Fix duplicate page title (`"Gestão de Graduação"`), connect admin CRUD + drag-and-drop to `/api/admin/graduation` in `"database"` mode, remove Phase 1 local banner in `"database"` mode, wire optional Vercel Blob upload in `ItemDetailPanel`, and handle expired sessions cleanly.
- `frontend/app/admin/blog/page.tsx`: Redirect legacy `/admin/blog` permanently to `/admin/graduacao`.

---

### Task 1: SQL Migration, Pure Action Contract, Validator Tightening, and Legacy Donjak Seed Support

**Files:**
- Create: `frontend/db/migrations/007_graduation_curriculum.sql`
- Modify: `frontend/lib/graduation/rules.ts`
- Modify: `frontend/lib/graduation/rules.test.mjs`
- Create: `frontend/lib/graduation/actions.ts`
- Create: `frontend/lib/graduation/actions.test.mjs`
- Modify: `frontend/lib/graduation/seed-server.ts`
- Modify: `frontend/lib/graduation/seed-server.test.mjs`

**Interfaces:**
- Consumes: `BeltLevel` from `@/lib/blog`; `ArchivedDonjakMovement` shape (`{ id, levelSlug, originalIndex, name, videos, archivedAt }`); all types and CRUD functions from `./types`, `./constants`, `./rules`
- Produces:
  - `frontend/db/migrations/007_graduation_curriculum.sql`: DDL for `public.graduation_belts`, `public.graduation_categories`, `public.graduation_items`, and `graduation_items_active_title_uidx`
  - `frontend/lib/graduation/rules.ts`: adds `validatePersistedImageUrl(input: string | null | undefined): string | null`; auto-clears `videoTitle` when `videoId` becomes `null` and `imageAlt` when `imageUrl` becomes `null` in `updateItem`; disambiguates colliding custom Dan slugs in `createDanBelt`
  - `frontend/lib/graduation/actions.ts`:
    - `GraduationAdminAction` discriminated union covering all 15 actions: `create-category`, `update-category`, `reorder-category`, `move-category`, `delete-category`, `create-dan`, `update-dan`, `delete-dan`, `create-item`, `update-item`, `reorder-item`, `move-item`, `archive-item`, `restore-item`, `delete-item`
    - `parseGraduationAdminAction(raw: unknown): GraduationAdminAction`
    - `applyGraduationAction(curriculum: GraduationCurriculum, action: GraduationAdminAction): GraduationCurriculum`
  - `frontend/lib/graduation/seed-server.ts`: `DonjakSeedOverride` type and `buildInitialGraduationCurriculum(options?: { donjakOverride?: DonjakSeedOverride }): GraduationCurriculum`

- [ ] **Step 1: Write failing tests in `rules.test.mjs`, `actions.test.mjs`, and `seed-server.test.mjs`**

Add tests asserting:
- In `rules.test.mjs`:
  - `validatePersistedImageUrl` accepts `null`, `""`, `https://...`, `http://...`, `/alunos/foto.jpg`, and throws `GraduationValidationError` on `data:image/png;base64,...`, `javascript:alert(1)`, `"foto.jpg"`, and strings over `2048` characters (Review Focus #4).
  - `updateItem(curriculum, id, { videoId: null })` clears both `videoId` and `videoTitle` to `null`; `updateItem(curriculum, id, { imageUrl: null })` clears both `imageUrl` and `imageAlt` to `null`.
  - `createDanBelt` succeeds with a disambiguated slug when creating `"1º Dan"` after an earlier `"1º Dan"` was renamed to `"Preta 1º Dan"`.
  - `permanentlyDeleteItem` on an active middle item reindexes remaining active sibling `order` contiguously (`0..n-1`).
- In `actions.test.mjs`:
  - `parseGraduationAdminAction` validates every one of the 15 action shapes, rejects unknown `type`, rejects missing required strings/integers, rejects `data:image/...` in `create-item` and `update-item` (Review Focus #4), and `applyGraduationAction` executes each action cleanly against a fixture curriculum.
- In `seed-server.test.mjs`:
  - `buildInitialGraduationCurriculum({ donjakOverride })` replaces Kibon Donjak sequences/videos with the override's `levels` and imports `donjakOverride.archive` as archived `GraduationItem` rows under `cat-kibon-donjak` with preserved `originalOrder`, `archivedAt`, and first video `videoId`/`videoTitle` (Review Focus #3).

- [ ] **Step 2: Run tests to verify they fail**

Run (from `frontend/`): `node --test lib/graduation/rules.test.mjs lib/graduation/actions.test.mjs lib/graduation/seed-server.test.mjs`
Expected: FAIL because `actions.ts` and the new validators/override option do not exist yet.

- [ ] **Step 3: Create `007_graduation_curriculum.sql`, `actions.ts`, and update `rules.ts` and `seed-server.ts`**

- `007_graduation_curriculum.sql`: define `public.graduation_belts`, `public.graduation_categories`, `public.graduation_items` matching the exact schema in the approved mind map (`ON DELETE RESTRICT` FKs, CHECK constraints on `belt_color` and `sort_order >= 0`, `graduation_items_category_belt_order_idx`, and partial unique index `graduation_items_active_title_uidx ON public.graduation_items (category_id, belt_slug, lower(btrim(title))) WHERE archived_at IS NULL`).
- `rules.ts`: implement `validatePersistedImageUrl`, auto-clear paired `videoTitle`/`imageAlt`, and disambiguate slug collisions in `createDanBelt`.
- `actions.ts`: implement `parseGraduationAdminAction` (enforcing `validatePersistedImageUrl` on `create-item`/`update-item` so no `data:` or unsafe URL can reach Neon) and `applyGraduationAction`.
- `seed-server.ts`: support `options?.donjakOverride` cleanly while keeping zero-argument `buildInitialGraduationCurriculum()` 100% backwards-compatible.

- [ ] **Step 4: Run tests, TypeScript, and ESLint**

Run (from `frontend/`): `node --test lib/open-andrade/pix.test.mjs lib/graduation/rules.test.mjs lib/graduation/actions.test.mjs lib/graduation/seed-server.test.mjs lib/graduation/storage.test.mjs; npx tsc --noEmit; npx eslint lib/graduation/rules.ts lib/graduation/actions.ts lib/graduation/seed-server.ts`
Expected: All tests PASS, 0 TS errors, 0 ESLint errors.

- [ ] **Step 5: Commit**

```powershell
git add frontend/db/migrations/007_graduation_curriculum.sql frontend/lib/graduation/rules.ts frontend/lib/graduation/rules.test.mjs frontend/lib/graduation/actions.ts frontend/lib/graduation/actions.test.mjs frontend/lib/graduation/seed-server.ts frontend/lib/graduation/seed-server.test.mjs
git commit -m "feat(graduation): add Neon SQL migration, admin action contract, and legacy Donjak seed support"
```

---

### Task 2: Neon Postgres Persistence Layer (`db.ts`) with Idempotent Seed and Transactional Mutations

**Files:**
- Create: `frontend/lib/graduation/db.ts`
- Create: `frontend/lib/graduation/db.test.mjs`

**Interfaces:**
- Consumes: `getSql` from `@/lib/open-andrade/database`; `GraduationCurriculum`, `GraduationBelt`, `GraduationCategory`, `GraduationItem` from `./types`; `GraduationValidationError` from `./rules`; `GraduationAdminAction`, `applyGraduationAction` from `./actions`; `buildInitialGraduationCurriculum`, `DonjakSeedOverride` from `./seed-server`
- Produces:
  - `frontend/lib/graduation/db.ts`:
    - `GraduationDatabaseUnavailableError extends Error`
    - `isGraduationDatabaseConfigured(): boolean`
    - `createGraduationRepository(sqlClient, deps?)`: injectable repository factory used by both production Neon calls and `db.test.mjs`
    - `readGraduationCurriculumFromDb(): Promise<GraduationCurriculum>`
    - `getPublicGraduationCurriculum(): Promise<{ curriculum: GraduationCurriculum; persistenceMode: "database" | "local" }>`
    - `executeGraduationAdminAction(action: GraduationAdminAction): Promise<GraduationCurriculum>`

- [ ] **Step 1: Write failing test suite `frontend/lib/graduation/db.test.mjs`**

Build a lightweight fake `SqlClient` supporting tagged template calls and `sql.transaction(queries)` (capturing queries and simulating rows/errors) to test `createGraduationRepository(fakeSql, { buildInitialCurriculum })`:
- **Idempotent advisory-lock seeding (Review Focus #2):** when `graduation_belts` returns 0 rows, repository executes `pg_advisory_xact_lock`, reads `blog_donjak_editor_state`, inserts belts, categories, and items using `ON CONFLICT DO NOTHING`, and does NOT re-seed when `graduation_belts` already has rows.
- **Preserving `blog_donjak_editor_state` (Review Focus #3):** when `blog_donjak_editor_state` returns a row with custom edited `levels` and `archive`, `buildInitialCurriculum` is invoked with `donjakOverride`; when querying `blog_donjak_editor_state` throws Postgres undefined-table error (`42P01`), seeding succeeds cleanly using the Markdown default without throwing.
- **Transactional mutations:** `executeGraduationAdminAction` reads current state from DB, validates and computes the next state via `applyGraduationAction`, writes the affected rows atomically inside `sql.transaction(...)` (e.g., updating category order, creating a Dan, creating/updating/moving/reordering/archiving/restoring/deleting an item, or deleting a category + its archived items), and returns the fresh DB state.
- **Postgres error translation (Review Focus #5):** Postgres error code `23505` translates to `GraduationValidationError` with clean Portuguese message; Postgres error code `23503` translates to `GraduationValidationError` with clean Portuguese message; unexpected DB errors do NOT expose raw SQL text.

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `node --test lib/graduation/db.test.mjs`
Expected: FAIL because `db.ts` does not exist yet.

- [ ] **Step 3: Implement `frontend/lib/graduation/db.ts`**

- Implement idempotent DDL statements matching `007_graduation_curriculum.sql` inside `ensureSchema()` (cached with module-level promise reset on failure, following `blog-admin.ts` pattern).
- Use `sql.transaction([...])` for atomic multi-statement writes (reordering categories/items, moving items across belts, deleting a category/Dan + its archived items, and initial seeding with `SELECT pg_advisory_xact_lock(7042026)`).
- Keep `getPublicGraduationCurriculum()` resilient: when `!isGraduationDatabaseConfigured()`, return `{ curriculum: buildInitialGraduationCurriculum(), persistenceMode: "local" }`; when configured, query Neon and return `{ curriculum, persistenceMode: "database" }` (catching unexpected transient DB outages with `console.error` + fallback to initial curriculum only so the public site never crashes with HTTP 500 if Neon is temporarily unreachable during a deploy!).
- Keep `executeGraduationAdminAction()` strict: throw `GraduationDatabaseUnavailableError` if `!isGraduationDatabaseConfigured()`, translate `23505`/`23503` to `GraduationValidationError`, and let `route.ts` return HTTP 503 on unexpected DB failures.

- [ ] **Step 4: Run tests, TypeScript, and ESLint**

Run (from `frontend/`): `node --test lib/graduation/db.test.mjs; npx tsc --noEmit; npx eslint lib/graduation/db.ts`
Expected: PASS (0 failures, 0 TS errors, 0 ESLint errors).

- [ ] **Step 5: Commit**

```powershell
git add frontend/lib/graduation/db.ts frontend/lib/graduation/db.test.mjs
git commit -m "feat(graduation): implement Neon Postgres repository with idempotent seeding and transactions"
```

---

### Task 3: Protected Admin API Routes (`/api/admin/graduation` & `/upload`) and Typed Client Adapter

**Files:**
- Create: `frontend/app/api/admin/graduation/route.ts`
- Create: `frontend/app/api/admin/graduation/upload/route.ts`
- Create: `frontend/lib/graduation/api-client.ts`
- Create: `frontend/lib/graduation/api-client.test.mjs`

**Interfaces:**
- Consumes: `hasValidAdminSession`, `isSameOriginRequest` from `@/lib/open-andrade/admin-session`; `revalidatePath` from `next/cache`; `handleUpload` / `upload` from `@vercel/blob/client`; `GraduationValidationError` from `@/lib/graduation/rules`; `GraduationAdminAction`, `parseGraduationAdminAction` from `@/lib/graduation/actions`; `GraduationDatabaseUnavailableError`, `isGraduationDatabaseConfigured`, `readGraduationCurriculumFromDb`, `executeGraduationAdminAction` from `@/lib/graduation/db`
- Produces:
  - `GET /api/admin/graduation` -> `{ curriculum: GraduationCurriculum; blobConfigured: boolean }` (`401` / `503`)
  - `POST /api/admin/graduation` -> `{ curriculum: GraduationCurriculum; blobConfigured: boolean }` (`400` / `401` / `403` / `503`) + calls `revalidatePath("/graduacao")`
  - `POST /api/admin/graduation/upload` -> Vercel Blob client upload token response (images only, max `5 MB`, `401` / `403` / `503`)
  - `frontend/lib/graduation/api-client.ts`:
    - `GraduationApiError extends Error` (`status: number`, `unauthorized: boolean`)
    - `AdminGraduationPayload = { curriculum: GraduationCurriculum; blobConfigured: boolean }`
    - `fetchAdminGraduation(): Promise<AdminGraduationPayload>`
    - `runAdminGraduationAction(action: GraduationAdminAction): Promise<AdminGraduationPayload>`
    - `uploadGraduationImage(file: File): Promise<string>`

- [ ] **Step 1: Write failing test suite `frontend/lib/graduation/api-client.test.mjs`**

Mock `globalThis.fetch` to test `fetchAdminGraduation` and `runAdminGraduationAction`:
- Sends `GET /api/admin/graduation` (`cache: "no-store"`) and parses `{ curriculum, blobConfigured }`.
- Sends `POST /api/admin/graduation` with `Content-Type: application/json` and exact action JSON body.
- Throws `GraduationApiError` with `status: 401` and `unauthorized: true` on HTTP 401 (Review Focus #5).
- Throws `GraduationApiError` with `status: 400`, `unauthorized: false`, and server's Portuguese `error` message on HTTP 400.
- Throws `GraduationApiError` with `status: 503` and clean fallback Portuguese message when response is non-JSON or network fails.

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `node --test lib/graduation/api-client.test.mjs`
Expected: FAIL because `api-client.ts` does not exist yet.

- [ ] **Step 3: Implement `route.ts`, `upload/route.ts`, and `api-client.ts`**

- `app/api/admin/graduation/route.ts`:
  - `export const runtime = "nodejs";`
  - `GET`: check `hasValidAdminSession(request)` (401), check `isGraduationDatabaseConfigured()` (503), return `readGraduationCurriculumFromDb()` + `blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN)` with `Cache-Control: no-store`.
  - `POST`: check `isSameOriginRequest(request)` (403), `hasValidAdminSession(request)` (401), `isGraduationDatabaseConfigured()` (503), parse JSON (400), validate via `parseGraduationAdminAction(body)` (400), execute `executeGraduationAdminAction(action)`, call `revalidatePath("/graduacao")`, return `{ curriculum, blobConfigured }` with `Cache-Control: no-store`. Catch `GraduationValidationError` -> 400, `GraduationDatabaseUnavailableError` -> 503, other errors -> `console.error` + 503 Portuguese message.
- `app/api/admin/graduation/upload/route.ts`:
  - `export const runtime = "nodejs";`
  - Check `process.env.BLOB_READ_WRITE_TOKEN` (503), `isSameOriginRequest(request)` (403), `hasValidAdminSession(request)` (401).
  - Use `handleUpload` from `@vercel/blob/client` allowing ONLY `["image/jpeg", "image/png", "image/webp", "image/avif"]`, `maximumSizeInBytes: 5 * 1024 * 1024`, `addRandomSuffix: true`.
- `lib/graduation/api-client.ts`: implement `GraduationApiError`, `fetchAdminGraduation`, `runAdminGraduationAction`, and `uploadGraduationImage` (using `upload` from `@vercel/blob/client` targeting `/api/admin/graduation/upload` with safe slugged pathname prefix `graduation/`).

- [ ] **Step 4: Run tests, TypeScript, and ESLint**

Run (from `frontend/`): `node --test lib/graduation/api-client.test.mjs; npx tsc --noEmit; npx eslint app/api/admin/graduation/ lib/graduation/api-client.ts`
Expected: PASS (0 failures, 0 TS errors, 0 ESLint errors).

- [ ] **Step 5: Commit**

```powershell
git add frontend/app/api/admin/graduation/route.ts frontend/app/api/admin/graduation/upload/route.ts frontend/lib/graduation/api-client.ts frontend/lib/graduation/api-client.test.mjs
git commit -m "feat(graduation): add protected Neon admin APIs, Blob image upload route, and client adapter"
```

---

### Task 4: Connect `/graduacao`, `/admin/graduacao`, and `/admin/blog` to Neon Backend

**Files:**
- Modify: `frontend/app/graduacao/page.tsx`
- Modify: `frontend/components/graduation/GraduationHub.tsx`
- Modify: `frontend/app/admin/graduacao/page.tsx`
- Modify: `frontend/components/graduation-admin/GraduationAdminClient.tsx`
- Modify: `frontend/components/graduation-admin/ItemDetailPanel.tsx`
- Modify: `frontend/app/admin/blog/page.tsx`
- Modify (working tree only if CMS-dirty): `frontend/package.json` (`"test"` script adding `actions.test.mjs`, `db.test.mjs`, `api-client.test.mjs`)

**Interfaces:**
- Consumes: `getPublicGraduationCurriculum`, `isGraduationDatabaseConfigured` from `@/lib/graduation/db`; `GraduationApiError`, `runAdminGraduationAction`, `uploadGraduationImage` from `@/lib/graduation/api-client`; `validatePersistedImageUrl` from `@/lib/graduation/rules`; `GraduationAdminAction` from `@/lib/graduation/actions`
- Produces:
  - Live Neon-backed `/graduacao` (no stale Phase 1 `localStorage` curriculum override in `"database"` mode; personal study checklist stays in `localStorage`)
  - Live Neon-backed `/admin/graduacao` (fixed tab title `"Gestão de Graduação"`, saving directly to `/api/admin/graduation`, busy/saving feedback, session-expired 401 prompt to `/admin/login`, optional Vercel Blob file upload when `blobConfigured` is true, and clean local fallback when `DATABASE_URL` is absent in dev)
  - Permanent redirect from `/admin/blog` to `/admin/graduacao`

- [ ] **Step 1: Wire `/graduacao` (`app/graduacao/page.tsx` & `GraduationHub.tsx`) to Neon**

- In `frontend/app/graduacao/page.tsx`: call `await connection()` and `const { curriculum, persistenceMode } = await getPublicGraduationCurriculum()`, passing `persistenceMode` to `<GraduationHub />`.
- In `frontend/components/graduation/GraduationHub.tsx`:
  - Add `persistenceMode?: "database" | "local"` prop (default `"database"`).
  - When `persistenceMode === "database"`, render `initialCurriculum` directly and do NOT read or subscribe to `GRADUATION_STORAGE_KEY` (Review Focus #1), keeping only `STUDY_CHECKLIST_STORAGE_KEY` hydration and cross-tab sync for the student's personal training marks.
  - When `persistenceMode === "local"`, retain existing `loadStoredCurriculum` + `subscribeCurriculumChanges` behavior for offline dev preview without `DATABASE_URL`.

- [ ] **Step 2: Wire `/admin/graduacao` (`app/admin/graduacao/page.tsx`, `GraduationAdminClient.tsx`, `ItemDetailPanel.tsx`) and redirect `/admin/blog`**

- In `frontend/app/admin/graduacao/page.tsx`:
  - Change metadata `title` from `"Gestão de Graduação | União Andrade"` to `"Gestão de Graduação"` (so `layout.tsx` template produces `"Gestão de Graduação | União Andrade"` without duplication).
  - Call `await connection()` + `const { curriculum, persistenceMode } = await getPublicGraduationCurriculum()`.
  - Pass `initialCurriculum={curriculum}`, `persistenceMode={persistenceMode}`, and `blobConfigured={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}` to `<GraduationAdminClient />`.
- In `frontend/components/graduation-admin/GraduationAdminClient.tsx`:
  - Accept `persistenceMode: "database" | "local"` and `blobConfigured: boolean`.
  - When `persistenceMode === "database"`:
    - Hide the amber Phase 1 local-preview banner and `"Restaurar dados iniciais"` button; show a clean subtle status indicator (`Conectado ao banco de dados · Alterações publicadas automaticamente em /graduacao`) plus the `Abrir /graduacao` link.
    - Dispatch every mutation (categories CRUD, drag-and-drop category reorder, Dans CRUD, items CRUD, drag-and-drop item reorder, archive/restore/permanent delete) asynchronously through `runAdminGraduationAction(action)`, setting `isSaving` state to disable concurrent conflicting clicks and updating `curriculum` directly from the authoritative Neon response.
    - If `GraduationApiError` has `unauthorized === true` (401), display a clear `role="alert"` banner with a link to `/admin/login` (`Sua sessão expirou. Faça login novamente para continuar salvando.`).
  - When `persistenceMode === "local"` (local dev without `DATABASE_URL`): keep the existing `localStorage` fallback and amber notice explaining that `DATABASE_URL` is not configured locally.
- In `frontend/components/graduation-admin/ItemDetailPanel.tsx`:
  - Accept `persistenceMode: "database" | "local"`, `blobConfigured: boolean`, and `isSaving?: boolean`.
  - Validate `imageUrl` before saving in `"database"` mode with `validatePersistedImageUrl` (showing an inline Portuguese error if someone enters an invalid path or `data:` URI).
  - When `persistenceMode === "database"`:
    - If `blobConfigured` is `true`, picking an image file validates image type/size (`<= 5 MB`), calls `uploadGraduationImage(file)` with uploading state, and fills `imageUrl` with the returned Vercel Blob URL.
    - If `blobConfigured` is `false`, hide/disable the local file picker and show a calm 1-line note (`Cole o link da imagem acima. O envio direto de arquivos é ativado ao configurar o Vercel Blob.`).
  - Also reset `fileInputRef.current.value = ""` on `"Trocar por URL"`.
- In `frontend/app/admin/blog/page.tsx`:
  - Replace `<BlogDonjakEditor />` with `permanentRedirect("/admin/graduacao")` (keeping `metadata` with `robots: { index: false, follow: false }`).
- Update `frontend/package.json` `"test"` script (in working tree only if `package.json` remains CMS-dirty) to include `lib/graduation/actions.test.mjs`, `lib/graduation/db.test.mjs`, and `lib/graduation/api-client.test.mjs`.

- [ ] **Step 3: Run full test suite, TypeScript, and ESLint**

Run (from `frontend/`): `npm test; npx next typegen; npx tsc --noEmit; npx eslint app/graduacao/ components/graduation/ app/admin/graduacao/ components/graduation-admin/ app/admin/blog/page.tsx`
Expected: All tests PASS, 0 TS errors, 0 ESLint errors.

- [ ] **Step 4: Commit**

```powershell
git add frontend/app/graduacao/page.tsx frontend/components/graduation/GraduationHub.tsx frontend/app/admin/graduacao/page.tsx frontend/components/graduation-admin/GraduationAdminClient.tsx frontend/components/graduation-admin/ItemDetailPanel.tsx frontend/app/admin/blog/page.tsx
git commit -m "feat(graduation): connect /graduacao and /admin/graduacao to Neon backend and retire /admin/blog"
```

---

### Task 5: End-to-End Verification (Tests, Lint, Types, Browser Check, and Real Neon Smoke Check)

**Files:**
- Verify only (fix any defects uncovered during verification)

**Interfaces:**
- Consumes: Complete Phase 1 + Phase 2 Graduation system (`/graduacao`, `/admin/graduacao`, `/admin/blog`, `/api/admin/graduation`, `/api/admin/graduation/upload`, Neon Postgres)

- [ ] **Step 1: Run full automated checks**

Run (from `frontend/`): `npm test; npm run lint; npx next typegen; npx tsc --noEmit`
Expected: All unit tests pass (all 7 test files: `pix`, `rules`, `actions`, `seed-server`, `storage`, `db`, `api-client`), 0 ESLint errors/warnings, 0 TypeScript errors.

- [ ] **Step 2: Interactive browser verification**

Restart `npm run dev` in `frontend/` and verify in the browser:
1. Open `http://localhost:3000/admin/blog` and confirm it redirects cleanly to `http://localhost:3000/admin/graduacao`.
2. Open `http://localhost:3000/admin/graduacao` and verify tab title is `"Gestão de Graduação | União Andrade"` (no duplicated suffix), no console errors, and correct persistence indicator (`database` if `DATABASE_URL` is configured in `.env.local`, or `local` preview notice if absent).
3. Open `http://localhost:3000/graduacao` and verify zero console errors, cumulative counts intact, and soft-navigation reset from `/graduacao?modo=categoria&categoria=kibon-donjak` back to `/graduacao` via the `Graduação` header link.
4. If `DATABASE_URL` is configured locally, verify a live round-trip write + reload + cleanup against Neon.

- [ ] **Step 3: Commit any verification fixes (if any)**

If Step 1 or Step 2 surfaces any bug, fix it with a test, re-run `npm test; npm run lint; npx tsc --noEmit`, and commit cleanly.
