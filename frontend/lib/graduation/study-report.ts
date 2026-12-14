import { GraduationValidationError } from "@/lib/graduation/rules";
import type { StudyAnswer, StudyFormat } from "@/lib/graduation/study-types";

export type StudyReportAnswer = {
  itemId: string;
  categoryId: string;
  itemBeltSlug: string;
  format: StudyFormat;
  correct: boolean;
  responseMs: number;
  position: number;
};

export type StudyReport = {
  sessionId: string;
  mode: "block" | "test";
  beltSlug: string;
  categoryId: string | null;
  elapsedMs: number;
  standardMs: number | null;
  total: number;
  correct: number;
  group: 1 | 2 | 3 | 4 | null;
  answers: StudyReportAnswer[];
};

const MAX_ID_LENGTH = 120;
const MAX_TOTAL = 60;
const MAX_ANSWERS = 120;
const MAX_MS = 3_600_000;
const MAX_POSITION = 200;
const FORMATS: readonly StudyFormat[] = [
  "choice",
  "media-to-name",
  "name-to-media",
  "match",
  "memory",
  "order",
];
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REPORT_KEYS = [
  "sessionId",
  "mode",
  "beltSlug",
  "categoryId",
  "elapsedMs",
  "standardMs",
  "total",
  "correct",
  "group",
  "answers",
];
const ANSWER_KEYS = [
  "itemId",
  "categoryId",
  "itemBeltSlug",
  "format",
  "correct",
  "responseMs",
  "position",
];

function invalid(): never {
  throw new GraduationValidationError("Relatório de estudo inválido.");
}

function asRecord(value: unknown, keys: string[]): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) invalid();
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !keys.includes(key))) invalid();
  if (keys.some((key) => !(key in record))) invalid();
  return record;
}

function readId(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_ID_LENGTH) invalid();
  return value as string;
}

function readInt(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    invalid();
  }
  return value as number;
}

export function parseStudyReport(input: unknown): StudyReport {
  const raw = asRecord(input, REPORT_KEYS);

  if (typeof raw.sessionId !== "string" || !UUID_V4.test(raw.sessionId)) invalid();
  if (raw.mode !== "block" && raw.mode !== "test") invalid();
  const mode = raw.mode as "block" | "test";

  const beltSlug = readId(raw.beltSlug);
  const categoryId = raw.categoryId === null ? null : readId(raw.categoryId);
  const elapsedMs = readInt(raw.elapsedMs, 0, MAX_MS);
  const total = readInt(raw.total, 1, MAX_TOTAL);
  const correct = readInt(raw.correct, 0, total);

  let standardMs: number | null;
  let group: 1 | 2 | 3 | 4 | null;
  if (mode === "test") {
    standardMs = readInt(raw.standardMs, 0, MAX_MS);
    group = readInt(raw.group, 1, 4) as 1 | 2 | 3 | 4;
  } else {
    if (raw.standardMs !== null || raw.group !== null) invalid();
    standardMs = null;
    group = null;
  }

  if (!Array.isArray(raw.answers) || raw.answers.length < 1 || raw.answers.length > MAX_ANSWERS) {
    invalid();
  }
  const answers = (raw.answers as unknown[]).map((entry): StudyReportAnswer => {
    const answer = asRecord(entry, ANSWER_KEYS);
    if (typeof answer.format !== "string" || !FORMATS.includes(answer.format as StudyFormat)) {
      invalid();
    }
    if (typeof answer.correct !== "boolean") invalid();
    return {
      itemId: readId(answer.itemId),
      categoryId: readId(answer.categoryId),
      itemBeltSlug: readId(answer.itemBeltSlug),
      format: answer.format as StudyFormat,
      correct: answer.correct as boolean,
      responseMs: readInt(answer.responseMs, 0, MAX_MS),
      position: readInt(answer.position, 0, MAX_POSITION),
    };
  });

  return {
    sessionId: raw.sessionId,
    mode,
    beltSlug,
    categoryId,
    elapsedMs,
    standardMs,
    total,
    correct,
    group,
    answers,
  };
}

/** Tempo em ms inteiro entre 0 e 1 hora: um bloco esquecido aberto nunca invalida o relatório. */
function clampMs(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_MS, Math.max(0, Math.round(value)));
}

export function buildStudyReport(input: {
  mode: "block" | "test";
  beltSlug: string;
  categoryId: string | null;
  elapsedMs: number;
  standardMs: number | null;
  total: number;
  correct: number;
  group: 1 | 2 | 3 | 4 | null;
  answers: StudyAnswer[];
}): StudyReport {
  const answers: StudyReportAnswer[] = [];
  input.answers.forEach((answer, position) => {
    for (const item of answer.items) {
      answers.push({
        itemId: item.itemId,
        categoryId: answer.categoryId,
        itemBeltSlug: item.itemBeltSlug,
        format: answer.format,
        correct: item.correct ?? answer.correct,
        responseMs: clampMs(answer.responseMs),
        position,
      });
    }
  });

  return {
    sessionId: crypto.randomUUID(),
    mode: input.mode,
    beltSlug: input.beltSlug,
    categoryId: input.categoryId,
    elapsedMs: clampMs(input.elapsedMs),
    standardMs: input.standardMs === null ? null : clampMs(input.standardMs),
    total: input.total,
    correct: input.correct,
    group: input.group,
    answers,
  };
}
