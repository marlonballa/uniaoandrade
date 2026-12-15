import "server-only";

import type { BeltLevel } from "@/lib/blog";
import { getSql } from "@/lib/open-andrade/database";
import { applyGraduationAction, type GraduationAdminAction } from "./actions";
import { GraduationValidationError } from "./rules";
import { isCategoryAnswerStyle, isItemAnswerType } from "./answer-style";
import {
  buildInitialGraduationCurriculum,
  type DonjakArchivedOverride,
  type DonjakSeedOverride,
} from "./seed-server";
import type {
  BeltSlug,
  GraduationBelt,
  GraduationBeltColor,
  GraduationCategory,
  GraduationCurriculum,
  GraduationItem,
} from "./types";

const LEGACY_DONJAK_SLUG = "kibon-donjak-faixas-coloridas";

export class GraduationDatabaseUnavailableError extends Error {
  constructor(message = "Não foi possível acessar o banco de dados. Tente novamente em instantes.") {
    super(message);
    this.name = "GraduationDatabaseUnavailableError";
  }
}

export type GraduationPersistenceMode = "database" | "local";

export type GraduationSqlQuery = Promise<Record<string, unknown>[]>;

export type GraduationSqlClient = {
  (strings: TemplateStringsArray, ...values: unknown[]): GraduationSqlQuery;
  transaction: (queries: GraduationSqlQuery[]) => Promise<Record<string, unknown>[][]>;
};

/** Quem está com o Construtor aberto agora (aviso a cada ~15 s). */
export type GraduationAdminPresence = {
  clientId: string;
  name: string;
  itemId: string | null;
  editing: boolean;
};

export type GraduationSyncResult = {
  revision: number;
  presence: GraduationAdminPresence[];
  /** Só vem quando a revisão mudou desde a que o cliente informou. */
  curriculum?: GraduationCurriculum;
};

export type GraduationActionContext = {
  /** Nome que a pessoa informou no aparelho; vira "Editado por". */
  actor?: string | null;
};

export type GraduationRepository = {
  ensureSchemaAndSeed(): Promise<void>;
  readCurriculum(): Promise<GraduationCurriculum>;
  readRevision(): Promise<number>;
  executeAction(action: GraduationAdminAction, context?: GraduationActionContext): Promise<GraduationCurriculum>;
  sync(input: {
    clientId: string;
    name: string;
    itemId: string | null;
    editing: boolean;
    knownRevision: number | null;
  }): Promise<GraduationSyncResult>;
};

/** Outra pessoa salvou o item depois que você abriu a edição. */
export class GraduationConflictError extends Error {
  constructor(
    readonly current: GraduationItem | null,
    message = "Este item foi alterado em outro lugar depois que você começou a editar.",
  ) {
    super(message);
    this.name = "GraduationConflictError";
  }
}

const PRESENCE_TTL_SECONDS = 45;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clampSortOrder(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.trunc(value));
}

function normalizeTimestamp(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
  }
  return null;
}

function extractPgErrorMetadata(error: unknown): { code?: string; constraint?: string } {
  const candidates: unknown[] = [error];
  if (isRecord(error)) {
    if ("sourceError" in error) {
      candidates.push(error.sourceError);
    }
    if ("cause" in error) {
      candidates.push(error.cause);
    }
  }

  for (const candidate of candidates) {
    if (!isRecord(candidate)) {
      continue;
    }
    const code = typeof candidate.code === "string" ? candidate.code : undefined;
    const constraint = typeof candidate.constraint === "string" ? candidate.constraint : undefined;
    if (code || constraint) {
      return { code, constraint };
    }
  }

  return {};
}

function translateDatabaseError(error: unknown, fallbackMessage: string): never {
  if (
    error instanceof GraduationValidationError ||
    error instanceof GraduationDatabaseUnavailableError ||
    error instanceof GraduationConflictError
  ) {
    throw error;
  }

  const { code, constraint } = extractPgErrorMetadata(error);

  if (code === "23505") {
    if (constraint === "graduation_items_active_title_uidx") {
      throw new GraduationValidationError(
        "Já existe um movimento ativo com esse título nesta categoria e faixa.",
      );
    }
    if (constraint === "graduation_categories_slug_key") {
      throw new GraduationValidationError("Já existe uma categoria cadastrada com esse nome.");
    }
    if (constraint === "graduation_belts_pkey") {
      throw new GraduationValidationError(
        "Já existe uma graduação cadastrada com esse identificador.",
      );
    }
    throw new GraduationValidationError(
      "Já existe um registro com esse nome ou identificador neste local.",
    );
  }

  if (code === "23503") {
    throw new GraduationValidationError(
      "Não é possível concluir a remoção porque ainda existem itens vinculados.",
    );
  }

  console.error("[graduation-db] Falha na operação com o banco de dados:", error);
  throw new GraduationDatabaseUnavailableError(fallbackMessage);
}

function extractDonjakOverride(rawState: unknown): DonjakSeedOverride | undefined {
  let parsed: unknown = rawState;
  if (typeof rawState === "string") {
    try {
      parsed = JSON.parse(rawState) as unknown;
    } catch {
      return undefined;
    }
  }

  if (!isRecord(parsed) || !Array.isArray(parsed.levels) || parsed.levels.length === 0) {
    return undefined;
  }

  const levels = parsed.levels.filter(
    (entry): entry is BeltLevel =>
      isRecord(entry) &&
      typeof entry.slug === "string" &&
      entry.slug.trim().length > 0 &&
      Array.isArray(entry.sequences) &&
      entry.sequences.every((sequence) => typeof sequence === "string"),
  );

  if (levels.length === 0) {
    return undefined;
  }

  let archive: DonjakArchivedOverride[] | undefined;
  if (Array.isArray(parsed.archive)) {
    const validArchive: DonjakArchivedOverride[] = [];
    for (const rawEntry of parsed.archive) {
      if (
        !isRecord(rawEntry) ||
        typeof rawEntry.id !== "string" ||
        typeof rawEntry.levelSlug !== "string" ||
        typeof rawEntry.name !== "string" ||
        typeof rawEntry.archivedAt !== "string"
      ) {
        continue;
      }

      const videos = Array.isArray(rawEntry.videos)
        ? rawEntry.videos.filter(
            (video): video is { title: string; videoId: string } =>
              isRecord(video) &&
              typeof video.title === "string" &&
              typeof video.videoId === "string",
          )
        : undefined;

      validArchive.push({
        id: rawEntry.id,
        levelSlug: rawEntry.levelSlug,
        originalIndex:
          typeof rawEntry.originalIndex === "number" ? clampSortOrder(rawEntry.originalIndex) : 0,
        name: rawEntry.name,
        videos,
        archivedAt: rawEntry.archivedAt,
      });
    }
    archive = validArchive;
  }

  return archive ? { levels, archive } : { levels };
}

function mapBeltRow(row: Record<string, unknown>): GraduationBelt {
  return {
    slug: String(row.slug) as BeltSlug,
    name: String(row.name),
    grade: String(row.grade),
    beltColor: String(row.belt_color) as GraduationBeltColor,
    order: Number(row.sort_order),
    isCustomDan: Boolean(row.is_custom_dan),
    editedAt: normalizeTimestamp(row.edited_at),
    editedBy: row.edited_by == null || row.edited_by === "" ? null : String(row.edited_by),
  };
}

function mapCategoryRow(row: Record<string, unknown>): GraduationCategory {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    description: row.description == null ? "" : String(row.description),
    order: Number(row.sort_order),
    visible: Boolean(row.visible),
    cumulative: row.cumulative === undefined ? true : Boolean(row.cumulative),
    answerStyle: isCategoryAnswerStyle(row.answer_style) ? row.answer_style : "auto",
    editedAt: normalizeTimestamp(row.edited_at),
    editedBy: row.edited_by == null || row.edited_by === "" ? null : String(row.edited_by),
  };
}

function mapItemRow(row: Record<string, unknown>): GraduationItem {
  return {
    id: String(row.id),
    categoryId: String(row.category_id),
    beltSlug: String(row.belt_slug) as BeltSlug,
    title: String(row.title),
    subtitle: row.subtitle == null ? "" : String(row.subtitle),
    notes: row.notes == null ? "" : String(row.notes),
    videoId: row.video_id == null ? null : String(row.video_id),
    videoTitle: row.video_title == null ? null : String(row.video_title),
    extraVideoIds: Array.isArray(row.extra_video_ids)
      ? row.extra_video_ids.filter((id): id is string => typeof id === "string" && id.length > 0)
      : [],
    answerItems: Array.isArray(row.answer_items)
      ? row.answer_items.filter((entry): entry is string => typeof entry === "string" && entry.length > 0)
      : [],
    ...(isItemAnswerType(row.answer_type) ? { answerType: row.answer_type } : {}),
    imageUrl: row.image_url == null ? null : String(row.image_url),
    imageAlt: row.image_alt == null ? null : String(row.image_alt),
    order: Number(row.sort_order),
    archivedAt: normalizeTimestamp(row.archived_at),
    originalOrder: row.original_order == null ? null : Number(row.original_order),
    editedAt: normalizeTimestamp(row.edited_at),
    editedBy: row.edited_by == null || row.edited_by === "" ? null : String(row.edited_by),
  };
}

export function adaptNeonSql(sql: ReturnType<typeof getSql>): GraduationSqlClient {
  return Object.assign(
    (strings: TemplateStringsArray, ...values: unknown[]): GraduationSqlQuery =>
      sql(strings, ...values),
    {
      transaction: (queries: GraduationSqlQuery[]): Promise<Record<string, unknown>[][]> =>
        sql.transaction(
          queries as Parameters<typeof sql.transaction>[0],
        ) as Promise<Record<string, unknown>[][]>,
    },
  );
}

export function isGraduationDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function createGraduationRepository(
  sql: GraduationSqlClient,
  deps?: {
    buildInitialCurriculum?: (options?: {
      donjakOverride?: DonjakSeedOverride;
    }) => GraduationCurriculum;
  },
): GraduationRepository {
  const buildSeedCurriculum = deps?.buildInitialCurriculum ?? buildInitialGraduationCurriculum;
  let schemaReadyPromise: Promise<void> | undefined;

  async function runSchemaAndSeed(): Promise<void> {
    await sql`
      CREATE TABLE IF NOT EXISTS public.graduation_belts (
        slug text PRIMARY KEY,
        name text NOT NULL,
        grade text NOT NULL,
        belt_color text NOT NULL CHECK (
          belt_color IN (
            'white',
            'yellow',
            'yellow-green',
            'green',
            'green-blue',
            'blue',
            'blue-red',
            'red',
            'red-black',
            'black'
          )
        ),
        sort_order integer NOT NULL CHECK (sort_order >= 0),
        is_custom_dan boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS public.graduation_categories (
        id text PRIMARY KEY,
        slug text NOT NULL UNIQUE,
        name text NOT NULL,
        description text NOT NULL DEFAULT '',
        sort_order integer NOT NULL CHECK (sort_order >= 0),
        visible boolean NOT NULL DEFAULT true,
        cumulative boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    const cumulativeColumnCheck = await sql`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'graduation_categories'
        AND column_name = 'cumulative'
      LIMIT 1
    `;
    if (cumulativeColumnCheck.length === 0) {
      await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(7042027)`,
        sql`
          ALTER TABLE public.graduation_categories
          ADD COLUMN IF NOT EXISTS cumulative boolean NOT NULL DEFAULT true
        `,
        sql`
          UPDATE public.graduation_categories
          SET cumulative = false,
              updated_at = now()
          WHERE slug = 'fisico'
        `,
      ]);
    }

    await sql`
      CREATE TABLE IF NOT EXISTS public.graduation_items (
        id text PRIMARY KEY,
        category_id text NOT NULL REFERENCES public.graduation_categories(id) ON DELETE RESTRICT,
        belt_slug text NOT NULL REFERENCES public.graduation_belts(slug) ON DELETE RESTRICT,
        title text NOT NULL,
        subtitle text NOT NULL DEFAULT '',
        notes text NOT NULL DEFAULT '',
        video_id text,
        video_title text,
        image_url text,
        image_alt text,
        sort_order integer NOT NULL CHECK (sort_order >= 0),
        archived_at timestamptz,
        original_order integer CHECK (original_order IS NULL OR original_order >= 0),
        extra_video_ids text[] NOT NULL DEFAULT '{}',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    await sql`
      ALTER TABLE public.graduation_categories
      ADD COLUMN IF NOT EXISTS answer_style text NOT NULL DEFAULT 'auto'
    `;

    await sql`
      ALTER TABLE public.graduation_items
      ADD COLUMN IF NOT EXISTS extra_video_ids text[] NOT NULL DEFAULT '{}'
    `;

    await sql`
      ALTER TABLE public.graduation_items
      ADD COLUMN IF NOT EXISTS answer_items text[] NOT NULL DEFAULT '{}'
    `;

    await sql`
      ALTER TABLE public.graduation_items
      ADD COLUMN IF NOT EXISTS answer_type text NOT NULL DEFAULT ''
    `;

    // Última edição de conteúdo (não muda só por reordenar) e quem fez.
    for (const statement of [
      sql`ALTER TABLE public.graduation_items ADD COLUMN IF NOT EXISTS edited_at timestamptz`,
      sql`ALTER TABLE public.graduation_items ADD COLUMN IF NOT EXISTS edited_by text`,
      sql`ALTER TABLE public.graduation_categories ADD COLUMN IF NOT EXISTS edited_at timestamptz`,
      sql`ALTER TABLE public.graduation_categories ADD COLUMN IF NOT EXISTS edited_by text`,
      sql`ALTER TABLE public.graduation_belts ADD COLUMN IF NOT EXISTS edited_at timestamptz`,
      sql`ALTER TABLE public.graduation_belts ADD COLUMN IF NOT EXISTS edited_by text`,
    ]) {
      await statement;
    }

    // Revisão do conteúdo: sobe a cada alteração; os admins abertos comparam para saber se baixam de novo.
    await sql`
      CREATE TABLE IF NOT EXISTS public.graduation_sync (
        id integer PRIMARY KEY CHECK (id = 1),
        revision bigint NOT NULL DEFAULT 0,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS public.graduation_admin_presence (
        client_id text PRIMARY KEY,
        name text NOT NULL DEFAULT '',
        item_id text,
        editing boolean NOT NULL DEFAULT false,
        seen_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS graduation_belts_sort_order_idx
        ON public.graduation_belts (sort_order)
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS graduation_categories_sort_order_idx
        ON public.graduation_categories (sort_order)
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS graduation_items_category_belt_order_idx
        ON public.graduation_items (category_id, belt_slug, sort_order)
        WHERE archived_at IS NULL
    `;

    await sql`
      CREATE UNIQUE INDEX IF NOT EXISTS graduation_items_active_title_uidx
        ON public.graduation_items (category_id, belt_slug, lower(btrim(title)))
        WHERE archived_at IS NULL
    `;

    const existingBelts = await sql`
      SELECT slug FROM public.graduation_belts LIMIT 1
    `;
    if (existingBelts.length > 0) {
      return;
    }

    let donjakOverride: DonjakSeedOverride | undefined;
    try {
      const legacyRows = await sql`
        SELECT state
        FROM public.blog_donjak_editor_state
        WHERE slug = ${LEGACY_DONJAK_SLUG}
        LIMIT 1
      `;
      if (legacyRows.length > 0) {
        donjakOverride = extractDonjakOverride(legacyRows[0].state);
      }
    } catch {
      donjakOverride = undefined;
    }

    const initialCurriculum = buildSeedCurriculum(
      donjakOverride ? { donjakOverride } : undefined,
    );

    const seedQueries: GraduationSqlQuery[] = [
      sql`SELECT pg_advisory_xact_lock(7042026)`,
    ];

    for (const belt of initialCurriculum.belts) {
      seedQueries.push(
        sql`
          INSERT INTO public.graduation_belts (
            slug, name, grade, belt_color, sort_order, is_custom_dan
          )
          VALUES (
            ${belt.slug},
            ${belt.name},
            ${belt.grade},
            ${belt.beltColor},
            ${clampSortOrder(belt.order)},
            ${belt.isCustomDan}
          )
          ON CONFLICT (slug) DO NOTHING
        `,
      );
    }

    for (const category of initialCurriculum.categories) {
      seedQueries.push(
        sql`
          INSERT INTO public.graduation_categories (
            id, slug, name, description, sort_order, visible, cumulative, answer_style
          )
          VALUES (
            ${category.id},
            ${category.slug},
            ${category.name},
            ${category.description},
            ${clampSortOrder(category.order)},
            ${category.visible},
            ${category.cumulative},
            ${category.answerStyle ?? "auto"}
          )
          ON CONFLICT DO NOTHING
        `,
      );
    }

    for (const item of initialCurriculum.items) {
      seedQueries.push(
        sql`
          INSERT INTO public.graduation_items (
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
            answer_type
          )
          VALUES (
            ${item.id},
            ${item.categoryId},
            ${item.beltSlug},
            ${item.title},
            ${item.subtitle},
            ${item.notes},
            ${item.videoId},
            ${item.videoTitle},
            ${item.imageUrl},
            ${item.imageAlt},
            ${clampSortOrder(item.order)},
            ${item.archivedAt},
            ${item.originalOrder === null ? null : clampSortOrder(item.originalOrder)},
            ${item.extraVideoIds ?? []},
            ${item.answerItems ?? []},
            ${item.answerType ?? ""}
          )
          ON CONFLICT DO NOTHING
        `,
      );
    }

    await sql.transaction(seedQueries);
  }

  function ensureSchemaAndSeed(): Promise<void> {
    if (!schemaReadyPromise) {
      schemaReadyPromise = runSchemaAndSeed().catch((error) => {
        schemaReadyPromise = undefined;
        translateDatabaseError(
          error,
          "Não foi possível preparar o banco de dados. Tente novamente em instantes.",
        );
      });
    }
    return schemaReadyPromise;
  }

  async function readCurriculumRows(): Promise<GraduationCurriculum> {
    const [beltRows, categoryRows, itemRows] = await Promise.all([
      sql`
        SELECT slug, name, grade, belt_color, sort_order, is_custom_dan, edited_at, edited_by
        FROM public.graduation_belts
        ORDER BY sort_order ASC
      `,
      sql`
        SELECT id, slug, name, description, sort_order, visible, cumulative, answer_style, edited_at, edited_by
        FROM public.graduation_categories
        ORDER BY sort_order ASC
      `,
      sql`
        SELECT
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
          edited_at,
          edited_by
        FROM public.graduation_items
        ORDER BY sort_order ASC, id ASC
      `,
    ]);

    return {
      schemaVersion: 1,
      belts: beltRows.map(mapBeltRow),
      categories: categoryRows.map(mapCategoryRow),
      items: itemRows.map(mapItemRow),
    };
  }

  async function readCurriculum(): Promise<GraduationCurriculum> {
    await ensureSchemaAndSeed();
    try {
      return await readCurriculumRows();
    } catch (error) {
      translateDatabaseError(
        error,
        "Não foi possível carregar os dados do banco de dados. Tente novamente em instantes.",
      );
    }
  }

  function buildChangedCategoryOrderQueries(
    current: GraduationCurriculum,
    next: GraduationCurriculum,
  ): GraduationSqlQuery[] {
    const currentOrderById = new Map<string, number>(
      current.categories.map((category) => [category.id, category.order]),
    );
    const queries: GraduationSqlQuery[] = [];
    for (const category of next.categories) {
      const previousOrder = currentOrderById.get(category.id);
      if (previousOrder !== undefined && previousOrder !== category.order) {
        queries.push(
          sql`
            UPDATE public.graduation_categories
            SET sort_order = ${clampSortOrder(category.order)},
                updated_at = now()
            WHERE id = ${category.id}
          `,
        );
      }
    }
    return queries;
  }

  function buildChangedBeltOrderQueries(
    current: GraduationCurriculum,
    next: GraduationCurriculum,
  ): GraduationSqlQuery[] {
    const currentOrderBySlug = new Map<BeltSlug, number>(
      current.belts.map((belt) => [belt.slug, belt.order]),
    );
    const queries: GraduationSqlQuery[] = [];
    for (const belt of next.belts) {
      const previousOrder = currentOrderBySlug.get(belt.slug);
      if (previousOrder !== undefined && previousOrder !== belt.order) {
        queries.push(
          sql`
            UPDATE public.graduation_belts
            SET sort_order = ${clampSortOrder(belt.order)},
                updated_at = now()
            WHERE slug = ${belt.slug}
          `,
        );
      }
    }
    return queries;
  }

  function buildChangedItemOrderQueries(
    current: GraduationCurriculum,
    next: GraduationCurriculum,
    excludeItemId?: string,
  ): GraduationSqlQuery[] {
    const currentOrderById = new Map<string, number>(
      current.items.map((item) => [item.id, item.order]),
    );
    const queries: GraduationSqlQuery[] = [];
    for (const item of next.items) {
      if (item.id === excludeItemId) {
        continue;
      }
      const previousOrder = currentOrderById.get(item.id);
      if (previousOrder !== undefined && previousOrder !== item.order) {
        queries.push(
          sql`
            UPDATE public.graduation_items
            SET sort_order = ${clampSortOrder(item.order)},
                updated_at = now()
            WHERE id = ${item.id}
          `,
        );
      }
    }
    return queries;
  }

  function buildActionQueries(
    current: GraduationCurriculum,
    next: GraduationCurriculum,
    action: GraduationAdminAction,
  ): GraduationSqlQuery[] {
    switch (action.type) {
      case "create-category": {
        const existingIds = new Set(current.categories.map((category) => category.id));
        const created = next.categories.find((category) => !existingIds.has(category.id));
        if (!created) {
          return [];
        }
        return [
          ...buildChangedCategoryOrderQueries(current, next),
          sql`
            INSERT INTO public.graduation_categories (
              id, slug, name, description, sort_order, visible, cumulative, answer_style
            )
            VALUES (
              ${created.id},
              ${created.slug},
              ${created.name},
              ${created.description},
              ${clampSortOrder(created.order)},
              ${created.visible},
              ${created.cumulative},
              ${created.answerStyle ?? "auto"}
            )
          `,
        ];
      }

      case "update-category": {
        const updated = next.categories.find((category) => category.id === action.categoryId);
        if (!updated) {
          return [];
        }
        return [
          sql`
            UPDATE public.graduation_categories
            SET slug = ${updated.slug},
                name = ${updated.name},
                description = ${updated.description},
                visible = ${updated.visible},
                cumulative = ${updated.cumulative},
                answer_style = ${updated.answerStyle ?? "auto"},
                updated_at = now()
            WHERE id = ${updated.id}
          `,
        ];
      }

      case "reorder-category":
      case "move-category": {
        return buildChangedCategoryOrderQueries(current, next);
      }

      case "delete-category": {
        return [
          sql`
            DELETE FROM public.graduation_items
            WHERE category_id = ${action.categoryId}
              AND archived_at IS NOT NULL
          `,
          sql`
            DELETE FROM public.graduation_categories
            WHERE id = ${action.categoryId}
          `,
          ...buildChangedCategoryOrderQueries(current, next),
        ];
      }

      case "create-dan": {
        const existingSlugs = new Set(current.belts.map((belt) => belt.slug));
        const created = next.belts.find((belt) => !existingSlugs.has(belt.slug));
        if (!created) {
          return [];
        }
        return [
          ...buildChangedBeltOrderQueries(current, next),
          sql`
            INSERT INTO public.graduation_belts (
              slug, name, grade, belt_color, sort_order, is_custom_dan
            )
            VALUES (
              ${created.slug},
              ${created.name},
              ${created.grade},
              ${created.beltColor},
              ${clampSortOrder(created.order)},
              ${created.isCustomDan}
            )
          `,
        ];
      }

      case "update-dan": {
        const updated = next.belts.find((belt) => belt.slug === action.beltSlug);
        if (!updated) {
          return [];
        }
        return [
          sql`
            UPDATE public.graduation_belts
            SET name = ${updated.name},
                grade = ${updated.grade},
                updated_at = now()
            WHERE slug = ${updated.slug}
          `,
        ];
      }

      case "delete-dan": {
        return [
          sql`
            DELETE FROM public.graduation_items
            WHERE belt_slug = ${action.beltSlug}
              AND archived_at IS NOT NULL
          `,
          sql`
            DELETE FROM public.graduation_belts
            WHERE slug = ${action.beltSlug}
          `,
          ...buildChangedBeltOrderQueries(current, next),
        ];
      }

      case "create-item": {
        const existingIds = new Set(current.items.map((item) => item.id));
        const created = next.items.find((item) => !existingIds.has(item.id));
        if (!created) {
          return [];
        }
        return [
          ...buildChangedItemOrderQueries(current, next, created.id),
          sql`
            INSERT INTO public.graduation_items (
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
              answer_type
            )
            VALUES (
              ${created.id},
              ${created.categoryId},
              ${created.beltSlug},
              ${created.title},
              ${created.subtitle},
              ${created.notes},
              ${created.videoId},
              ${created.videoTitle},
              ${created.imageUrl},
              ${created.imageAlt},
              ${clampSortOrder(created.order)},
              ${created.archivedAt},
              ${created.originalOrder === null ? null : clampSortOrder(created.originalOrder)},
              ${created.extraVideoIds ?? []},
              ${created.answerItems ?? []},
              ${created.answerType ?? ""}
            )
          `,
        ];
      }

      case "update-item": {
        const updated = next.items.find((item) => item.id === action.itemId);
        if (!updated) {
          return [];
        }
        return [
          sql`
            UPDATE public.graduation_items
            SET belt_slug = ${updated.beltSlug},
                title = ${updated.title},
                subtitle = ${updated.subtitle},
                notes = ${updated.notes},
                video_id = ${updated.videoId},
                video_title = ${updated.videoTitle},
                image_url = ${updated.imageUrl},
                image_alt = ${updated.imageAlt},
                sort_order = ${clampSortOrder(updated.order)},
                extra_video_ids = ${updated.extraVideoIds ?? []},
                answer_items = ${updated.answerItems ?? []},
                answer_type = ${updated.answerType ?? ""},
                updated_at = now()
            WHERE id = ${updated.id}
          `,
          ...buildChangedItemOrderQueries(current, next, updated.id),
        ];
      }

      case "reorder-item":
      case "move-item": {
        return buildChangedItemOrderQueries(current, next);
      }

      case "archive-item": {
        const archived = next.items.find((item) => item.id === action.itemId);
        if (!archived) {
          return [];
        }
        return [
          sql`
            UPDATE public.graduation_items
            SET archived_at = ${archived.archivedAt},
                original_order = ${archived.originalOrder === null ? null : clampSortOrder(archived.originalOrder)},
                updated_at = now()
            WHERE id = ${archived.id}
          `,
          ...buildChangedItemOrderQueries(current, next, archived.id),
        ];
      }

      case "restore-item": {
        const restored = next.items.find((item) => item.id === action.itemId);
        if (!restored) {
          return [];
        }
        return [
          sql`
            UPDATE public.graduation_items
            SET archived_at = NULL,
                original_order = NULL,
                sort_order = ${clampSortOrder(restored.order)},
                updated_at = now()
            WHERE id = ${restored.id}
          `,
          ...buildChangedItemOrderQueries(current, next, restored.id),
        ];
      }

      case "delete-item": {
        return [
          sql`
            DELETE FROM public.graduation_items
            WHERE id = ${action.itemId}
          `,
          ...buildChangedItemOrderQueries(current, next),
        ];
      }

      default: {
        const exhaustiveCheck: never = action;
        throw new GraduationValidationError(
          `Ação administrativa desconhecida: ${String((exhaustiveCheck as { type?: unknown })?.type ?? "")}`,
        );
      }
    }
  }

  async function readRevision(): Promise<number> {
    await ensureSchemaAndSeed();
    try {
      const rows = await sql`SELECT revision FROM public.graduation_sync WHERE id = 1`;
      return rows.length > 0 ? Number(rows[0].revision) : 0;
    } catch (error) {
      translateDatabaseError(error, "Não foi possível sincronizar agora. Tente novamente em instantes.");
    }
  }

  /** Itens, categorias e faixas cujo conteúdo mudou (ignora só reordenar). */
  function buildEditStampQueries(
    current: GraduationCurriculum,
    next: GraduationCurriculum,
    actor: string | null,
  ): GraduationSqlQuery[] {
    const strip = <T extends { order: number }>(entity: T) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { order, editedAt, editedBy, ...rest } = entity as T & { editedAt?: unknown; editedBy?: unknown };
      return JSON.stringify(rest);
    };
    const changed = <T extends { order: number }>(before: T[], after: T[], key: (entity: T) => string) => {
      const previous = new Map(before.map((entity) => [key(entity), strip(entity)]));
      return after.filter((entity) => previous.get(key(entity)) !== strip(entity)).map(key);
    };
    const queries: GraduationSqlQuery[] = [];
    for (const id of changed(current.items, next.items, (item) => item.id)) {
      queries.push(sql`UPDATE public.graduation_items SET edited_at = now(), edited_by = ${actor} WHERE id = ${id}`);
    }
    for (const id of changed(current.categories, next.categories, (category) => category.id)) {
      queries.push(
        sql`UPDATE public.graduation_categories SET edited_at = now(), edited_by = ${actor} WHERE id = ${id}`,
      );
    }
    for (const slug of changed(current.belts, next.belts, (belt) => belt.slug)) {
      queries.push(sql`UPDATE public.graduation_belts SET edited_at = now(), edited_by = ${actor} WHERE slug = ${slug}`);
    }
    return queries;
  }

  async function executeAction(
    action: GraduationAdminAction,
    context?: GraduationActionContext,
  ): Promise<GraduationCurriculum> {
    await ensureSchemaAndSeed();

    let current: GraduationCurriculum;
    try {
      current = await readCurriculumRows();
    } catch (error) {
      translateDatabaseError(
        error,
        "Não foi possível salvar no banco de dados. Tente novamente em instantes.",
      );
    }

    // Edição concorrente: o item mudou depois que esta pessoa abriu o formulário.
    if (action.type === "update-item" && action.expectedEditedAt !== undefined && !action.force) {
      const existing = current.items.find((item) => item.id === action.itemId) ?? null;
      const currentEditedAt = existing?.editedAt ?? null;
      if (existing && currentEditedAt !== action.expectedEditedAt) {
        throw new GraduationConflictError(existing);
      }
    }

    const next = applyGraduationAction(current, action);
    const queries = buildActionQueries(current, next, action);
    const actor = normalizeActorName(context?.actor);

    try {
      if (queries.length > 0) {
        await sql.transaction([
          ...queries,
          ...buildEditStampQueries(current, next, actor),
          sql`
            INSERT INTO public.graduation_sync (id, revision, updated_at)
            VALUES (1, 1, now())
            ON CONFLICT (id) DO UPDATE
            SET revision = public.graduation_sync.revision + 1,
                updated_at = now()
          `,
        ]);
      }
      return await readCurriculumRows();
    } catch (error) {
      translateDatabaseError(
        error,
        "Não foi possível salvar no banco de dados. Tente novamente em instantes.",
      );
    }
  }

  async function sync(input: {
    clientId: string;
    name: string;
    itemId: string | null;
    editing: boolean;
    knownRevision: number | null;
  }): Promise<GraduationSyncResult> {
    await ensureSchemaAndSeed();
    try {
      const [, presenceRows, revisionRows] = await sql.transaction([
        sql`
          INSERT INTO public.graduation_admin_presence (client_id, name, item_id, editing, seen_at)
          VALUES (${input.clientId}, ${input.name}, ${input.itemId}, ${input.editing}, now())
          ON CONFLICT (client_id) DO UPDATE
          SET name = EXCLUDED.name,
              item_id = EXCLUDED.item_id,
              editing = EXCLUDED.editing,
              seen_at = now()
        `,
        sql`
          SELECT client_id, name, item_id, editing
          FROM public.graduation_admin_presence
          WHERE seen_at > now() - make_interval(secs => ${PRESENCE_TTL_SECONDS})
          ORDER BY seen_at DESC
        `,
        sql`SELECT revision FROM public.graduation_sync WHERE id = 1`,
        sql`DELETE FROM public.graduation_admin_presence WHERE seen_at < now() - interval '1 day'`,
      ]);
      const revision = revisionRows.length > 0 ? Number(revisionRows[0].revision) : 0;
      const presence = presenceRows.map((row) => ({
        clientId: String(row.client_id),
        name: String(row.name ?? ""),
        itemId: row.item_id == null ? null : String(row.item_id),
        editing: Boolean(row.editing),
      }));
      if (input.knownRevision === revision) {
        return { revision, presence };
      }
      return { revision, presence, curriculum: await readCurriculumRows() };
    } catch (error) {
      translateDatabaseError(error, "Não foi possível sincronizar agora. Tente novamente em instantes.");
    }
  }

  return {
    ensureSchemaAndSeed,
    readCurriculum,
    readRevision,
    executeAction,
    sync,
  };
}

let cachedDatabaseUrl: string | undefined;
let cachedRepository: GraduationRepository | undefined;

function getConfiguredRepository(): GraduationRepository {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new GraduationDatabaseUnavailableError(
      "O banco de dados não está configurado neste ambiente.",
    );
  }

  if (!cachedRepository || cachedDatabaseUrl !== databaseUrl) {
    cachedDatabaseUrl = databaseUrl;
    cachedRepository = createGraduationRepository(adaptNeonSql(getSql()));
  }

  return cachedRepository;
}

export async function readGraduationCurriculumFromDb(): Promise<GraduationCurriculum> {
  return getConfiguredRepository().readCurriculum();
}

export async function executeGraduationAdminAction(
  action: GraduationAdminAction,
  context?: GraduationActionContext,
): Promise<GraduationCurriculum> {
  return getConfiguredRepository().executeAction(action, context);
}

export async function readGraduationRevision(): Promise<number> {
  return getConfiguredRepository().readRevision();
}

export async function syncGraduationAdmin(
  input: Parameters<GraduationRepository["sync"]>[0],
): Promise<GraduationSyncResult> {
  return getConfiguredRepository().sync(input);
}

/** Nome livre informado no aparelho: só texto curto, sem quebras. */
export function normalizeActorName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim().slice(0, 40);
  return name === "" ? null : name;
}

export async function getPublicGraduationCurriculum(): Promise<{
  curriculum: GraduationCurriculum;
  persistenceMode: GraduationPersistenceMode;
}> {
  if (!isGraduationDatabaseConfigured()) {
    return {
      curriculum: buildInitialGraduationCurriculum(),
      persistenceMode: "local",
    };
  }

  try {
    const curriculum = await readGraduationCurriculumFromDb();
    return {
      curriculum,
      persistenceMode: "database",
    };
  } catch (error) {
    console.error(
      "[graduation-db] Falha ao carregar currículo público do banco; exibindo currículo inicial em modo database.",
      error,
    );
    return {
      curriculum: buildInitialGraduationCurriculum(),
      persistenceMode: "database",
    };
  }
}
