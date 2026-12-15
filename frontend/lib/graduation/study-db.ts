import "server-only";

import { getSql } from "@/lib/open-andrade/database";
import {
  adaptNeonSql,
  GraduationDatabaseUnavailableError,
  readGraduationCurriculumFromDb,
  type GraduationSqlClient,
} from "./db";
import type { StudyReport } from "./study-report";
import { buildLearningSummary, type LearningSummary } from "./study-learning";

export type StudyRepository = {
  saveReport(report: StudyReport): Promise<void>;
  readLearningSummary(filter: { beltSlug: string | null; days: number }): Promise<LearningSummary>;
};

export function createStudyRepository(sql: GraduationSqlClient): StudyRepository {
  let schemaReadyPromise: Promise<void> | undefined;

  async function runSchema(): Promise<void> {
    await sql`
      CREATE TABLE IF NOT EXISTS public.graduation_study_sessions (
        session_id uuid PRIMARY KEY,
        mode text NOT NULL CHECK (mode IN ('block', 'test')),
        belt_slug text NOT NULL,
        category_id text NULL,
        elapsed_ms integer NOT NULL,
        standard_ms integer NULL,
        total smallint NOT NULL,
        correct smallint NOT NULL,
        result_group smallint NULL CHECK (result_group BETWEEN 1 AND 4),
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS public.graduation_study_answers (
        id bigserial PRIMARY KEY,
        session_id uuid NOT NULL REFERENCES public.graduation_study_sessions (session_id) ON DELETE CASCADE,
        item_id text NOT NULL,
        category_id text NOT NULL,
        item_belt_slug text NOT NULL,
        format text NOT NULL,
        correct boolean NOT NULL,
        response_ms integer NOT NULL,
        position smallint NOT NULL
      )
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS graduation_study_sessions_created_at_idx
        ON public.graduation_study_sessions (created_at)
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS graduation_study_answers_item_id_idx
        ON public.graduation_study_answers (item_id)
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS graduation_study_answers_session_id_idx
        ON public.graduation_study_answers (session_id)
    `;
  }

  function ensureSchema(): Promise<void> {
    if (!schemaReadyPromise) {
      schemaReadyPromise = runSchema().catch((error) => {
        schemaReadyPromise = undefined;
        throw error;
      });
    }
    return schemaReadyPromise;
  }

  async function saveReport(report: StudyReport): Promise<void> {
    await ensureSchema();

    const rows = JSON.stringify(
      report.answers.map((answer) => ({
        item_id: answer.itemId,
        category_id: answer.categoryId,
        item_belt_slug: answer.itemBeltSlug,
        format: answer.format,
        correct: answer.correct,
        response_ms: answer.responseMs,
        position: answer.position,
      })),
    );

    await sql.transaction([
      sql`
        INSERT INTO public.graduation_study_sessions
          (session_id, mode, belt_slug, category_id, elapsed_ms, standard_ms, total, correct, result_group)
        VALUES
          (${report.sessionId}, ${report.mode}, ${report.beltSlug}, ${report.categoryId},
           ${report.elapsedMs}, ${report.standardMs}, ${report.total}, ${report.correct}, ${report.group})
        ON CONFLICT (session_id) DO NOTHING
      `,
      sql`
        INSERT INTO public.graduation_study_answers
          (session_id, item_id, category_id, item_belt_slug, format, correct, response_ms, position)
        SELECT ${report.sessionId}::uuid, r.item_id, r.category_id, r.item_belt_slug, r.format,
               r.correct, r.response_ms, r.position
        FROM jsonb_to_recordset(${rows}::jsonb) AS r(
          item_id text, category_id text, item_belt_slug text, format text,
          correct boolean, response_ms integer, position smallint
        )
        WHERE EXISTS (
          SELECT 1 FROM public.graduation_study_sessions s
          WHERE s.session_id = ${report.sessionId}::uuid
        )
        AND NOT EXISTS (
          SELECT 1 FROM public.graduation_study_answers a
          WHERE a.session_id = ${report.sessionId}::uuid
        )
      `,
    ]);
  }

  async function readLearningSummary(filter: {
    beltSlug: string | null;
    days: number;
  }): Promise<LearningSummary> {
    await ensureSchema();
    const { beltSlug, days } = filter;

    const [sessionRows, statRows] = await Promise.all([
      sql`
        SELECT mode, total, correct, result_group
        FROM public.graduation_study_sessions
        WHERE created_at >= now() - make_interval(days => ${days})
          AND (${beltSlug}::text IS NULL OR belt_slug = ${beltSlug}::text)
      `,
      sql`
        SELECT a.item_id, a.item_belt_slug, a.format,
               count(*)::int AS answers,
               count(*) FILTER (WHERE NOT a.correct)::int AS errors
        FROM public.graduation_study_answers a
        JOIN public.graduation_study_sessions s ON s.session_id = a.session_id
        WHERE s.created_at >= now() - make_interval(days => ${days})
          AND (${beltSlug}::text IS NULL OR s.belt_slug = ${beltSlug}::text)
        GROUP BY a.item_id, a.item_belt_slug, a.format
      `,
    ]);

    const curriculum = await readGraduationCurriculumFromDb();
    return buildLearningSummary(
      {
        sessions: sessionRows.map((row) => ({
          mode: String(row.mode),
          total: Number(row.total),
          correct: Number(row.correct),
          resultGroup: row.result_group == null ? null : Number(row.result_group),
        })),
        itemStats: statRows.map((row) => ({
          itemId: String(row.item_id),
          itemBeltSlug: String(row.item_belt_slug),
          format: String(row.format),
          answers: Number(row.answers),
          errors: Number(row.errors),
        })),
      },
      curriculum,
    );
  }

  return { saveReport, readLearningSummary };
}

let cachedDatabaseUrl: string | undefined;
let cachedRepository: StudyRepository | undefined;

export function getStudyRepository(): StudyRepository {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new GraduationDatabaseUnavailableError(
      "O banco de dados não está configurado neste ambiente.",
    );
  }
  if (!cachedRepository || cachedDatabaseUrl !== databaseUrl) {
    cachedDatabaseUrl = databaseUrl;
    cachedRepository = createStudyRepository(adaptNeonSql(getSql()));
  }
  return cachedRepository;
}
