import { isCategoryAnswerStyle, isItemAnswerType } from "./answer-style";
import {
  GRADUATION_STORAGE_KEY,
  MAX_LOCAL_IMAGE_BYTES,
  STUDY_CHECKLIST_STORAGE_KEY,
} from "./constants";
import type {
  GraduationBelt,
  GraduationCategory,
  GraduationCurriculum,
  GraduationItem,
} from "./types";

export const GRADUATION_UPDATED_EVENT = "uniao-andrade:graduation-updated";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidBelt(value: unknown): value is GraduationBelt {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.slug === "string" &&
    value.slug.length > 0 &&
    typeof value.name === "string" &&
    typeof value.grade === "string" &&
    typeof value.beltColor === "string" &&
    typeof value.order === "number" &&
    Number.isFinite(value.order) &&
    typeof value.isCustomDan === "boolean"
  );
}

function isValidCategory(value: unknown): value is GraduationCategory {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.slug === "string" &&
    typeof value.name === "string" &&
    typeof value.description === "string" &&
    typeof value.order === "number" &&
    Number.isFinite(value.order) &&
    typeof value.visible === "boolean" &&
    (value.cumulative === undefined || typeof value.cumulative === "boolean") &&
    (value.answerStyle === undefined || isCategoryAnswerStyle(value.answerStyle))
  );
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}

function isValidItem(value: unknown): value is GraduationItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.categoryId === "string" &&
    value.categoryId.length > 0 &&
    typeof value.beltSlug === "string" &&
    value.beltSlug.length > 0 &&
    typeof value.title === "string" &&
    value.title.trim().length > 0 &&
    typeof value.subtitle === "string" &&
    typeof value.notes === "string" &&
    isNullableString(value.videoId) &&
    isNullableString(value.videoTitle) &&
    (value.extraVideoIds === undefined ||
      (Array.isArray(value.extraVideoIds) &&
        value.extraVideoIds.every((id) => typeof id === "string"))) &&
    (value.answerItems === undefined ||
      (Array.isArray(value.answerItems) &&
        value.answerItems.every((entry) => typeof entry === "string"))) &&
    (value.answerType === undefined || isItemAnswerType(value.answerType)) &&
    isNullableString(value.imageUrl) &&
    isNullableString(value.imageAlt) &&
    typeof value.order === "number" &&
    Number.isFinite(value.order) &&
    isNullableString(value.archivedAt) &&
    isNullableFiniteNumber(value.originalOrder)
  );
}

function isValidCurriculum(value: unknown): value is GraduationCurriculum {
  if (!isRecord(value)) {
    return false;
  }
  return (
    value.schemaVersion === 1 &&
    Array.isArray(value.belts) &&
    value.belts.length > 0 &&
    value.belts.every(isValidBelt) &&
    Array.isArray(value.categories) &&
    value.categories.every(isValidCategory) &&
    Array.isArray(value.items) &&
    value.items.every(isValidItem)
  );
}

function dispatchCurriculumUpdated(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.dispatchEvent(new CustomEvent(GRADUATION_UPDATED_EVENT));
  } catch {
    // Ignore environments without CustomEvent dispatch support
  }
}

function normalizeChecklistIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string" && entry.length > 0 && !seen.has(entry)) {
      seen.add(entry);
      result.push(entry);
    }
  }
  return result;
}

export function loadStoredCurriculum(fallback: GraduationCurriculum): GraduationCurriculum {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(GRADUATION_STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isValidCurriculum(parsed)) {
      return fallback;
    }
    return {
      ...parsed,
      categories: parsed.categories.map((category) => ({
        ...category,
        cumulative:
          typeof category.cumulative === "boolean"
            ? category.cumulative
            : category.slug !== "fisico",
      })),
    };
  } catch {
    return fallback;
  }
}

export function saveStoredCurriculum(
  curriculum: GraduationCurriculum,
): { ok: true } | { ok: false; error: string } {
  if (typeof window === "undefined") {
    return { ok: true };
  }

  try {
    window.localStorage.setItem(GRADUATION_STORAGE_KEY, JSON.stringify(curriculum));
    dispatchCurriculumUpdated();
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        "Não foi possível salvar neste navegador porque o limite de armazenamento local foi atingido. Use uma imagem menor ou informe um link externo.",
    };
  }
}

export function resetStoredCurriculum(fallback: GraduationCurriculum): GraduationCurriculum {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    window.localStorage.removeItem(GRADUATION_STORAGE_KEY);
    dispatchCurriculumUpdated();
  } catch {
    // Ignore storage access errors
  }

  return fallback;
}

export function subscribeCurriculumChanges(
  fallback: GraduationCurriculum,
  onChange: (next: GraduationCurriculum) => void,
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleCustomUpdate = () => {
    onChange(loadStoredCurriculum(fallback));
  };

  const handleStorageEvent = (event: StorageEvent) => {
    if (event.key === GRADUATION_STORAGE_KEY || event.key === null) {
      onChange(loadStoredCurriculum(fallback));
    }
  };

  window.addEventListener(GRADUATION_UPDATED_EVENT, handleCustomUpdate);
  window.addEventListener("storage", handleStorageEvent);

  return () => {
    window.removeEventListener(GRADUATION_UPDATED_EVENT, handleCustomUpdate);
    window.removeEventListener("storage", handleStorageEvent);
  };
}

export function validateLocalImageSize(
  byteSize: number,
): { ok: true } | { ok: false; error: string } {
  if (typeof byteSize !== "number" || !Number.isFinite(byteSize) || byteSize <= 0) {
    return {
      ok: false,
      error: "Selecione uma imagem válida para enviar.",
    };
  }

  if (byteSize > MAX_LOCAL_IMAGE_BYTES) {
    const maxKb = Math.round(MAX_LOCAL_IMAGE_BYTES / 1024);
    return {
      ok: false,
      error: `A imagem selecionada excede o limite de ${maxKb} KB para armazenamento local.`,
    };
  }

  return { ok: true };
}

export function loadStudyChecklist(): string[] {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(STUDY_CHECKLIST_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return normalizeChecklistIds(parsed);
  } catch {
    return [];
  }
}

export function toggleStudyChecklistItem(itemId: string): string[] {
  const current = loadStudyChecklist();
  if (typeof itemId !== "string" || itemId.length === 0) {
    return current;
  }

  const next = current.includes(itemId)
    ? current.filter((entry) => entry !== itemId)
    : [...current, itemId];

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STUDY_CHECKLIST_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  }

  return next;
}

export function clearStudyChecklist(): string[] {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(STUDY_CHECKLIST_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }

  return [];
}
