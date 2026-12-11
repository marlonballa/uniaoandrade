import { upload } from "@vercel/blob/client";
import type { GraduationAdminAction } from "@/lib/graduation/actions";
import { slugifyGraduationName } from "@/lib/graduation/rules";
import type { GraduationCurriculum } from "@/lib/graduation/types";

export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_UPLOAD_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

const IMAGE_EXTENSION_BY_MIME: Record<(typeof ALLOWED_UPLOAD_IMAGE_TYPES)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export type AdminGraduationPayload = {
  curriculum: GraduationCurriculum;
  blobConfigured: boolean;
};

export class GraduationApiError extends Error {
  readonly status: number;
  readonly unauthorized: boolean;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "GraduationApiError";
    this.status = status;
    this.unauthorized = status === 401;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidCurriculumEnvelope(value: unknown): value is GraduationCurriculum {
  return (
    isRecord(value) &&
    value.schemaVersion === 1 &&
    Array.isArray(value.belts) &&
    Array.isArray(value.categories) &&
    Array.isArray(value.items)
  );
}

function isAdminGraduationPayload(value: unknown): value is AdminGraduationPayload {
  return (
    isRecord(value) &&
    isValidCurriculumEnvelope(value.curriculum) &&
    typeof value.blobConfigured === "boolean"
  );
}

function fallbackErrorMessage(status: number): string {
  if (status === 401) {
    return "Sua sessão expirou. Acesse a área administrativa novamente.";
  }
  if (status === 403) {
    return "Solicitação inválida. Atualize a página e tente novamente.";
  }
  return "Não foi possível concluir a solicitação. Tente novamente em instantes.";
}

async function requestGraduationApi(
  input: string,
  init: RequestInit,
): Promise<AdminGraduationPayload> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch {
    throw new GraduationApiError(
      "Não foi possível conectar ao servidor. Confira sua conexão e tente novamente.",
      0,
    );
  }

  let parsedBody: unknown = null;
  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    const serverError =
      isRecord(parsedBody) && typeof parsedBody.error === "string"
        ? parsedBody.error.trim()
        : "";
    throw new GraduationApiError(
      serverError || fallbackErrorMessage(response.status),
      response.status,
    );
  }

  if (!isAdminGraduationPayload(parsedBody)) {
    throw new GraduationApiError("A resposta do servidor veio em formato inesperado.", 502);
  }

  return parsedBody;
}

function buildSafeUploadPathname(file: Pick<File, "name" | "type">): string {
  const normalizedType = file.type
    .trim()
    .toLowerCase() as (typeof ALLOWED_UPLOAD_IMAGE_TYPES)[number];
  const extension = IMAGE_EXTENSION_BY_MIME[normalizedType] ?? "jpg";
  const dotIndex = file.name.lastIndexOf(".");
  const rawBase = dotIndex > 0 ? file.name.slice(0, dotIndex) : file.name;
  const slugBase = slugifyGraduationName(rawBase) || "imagem";
  return `graduation/${slugBase}.${extension}`;
}

export function validateUploadImageFile(
  file: Pick<File, "type" | "size">,
): { ok: true } | { ok: false; error: string } {
  const normalizedType = file.type.trim().toLowerCase();
  if (
    !ALLOWED_UPLOAD_IMAGE_TYPES.includes(
      normalizedType as (typeof ALLOWED_UPLOAD_IMAGE_TYPES)[number],
    )
  ) {
    return {
      ok: false,
      error: "Formato de imagem não suportado. Use JPG, PNG, WebP ou AVIF.",
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: "O arquivo selecionado está vazio ou inválido.",
    };
  }

  if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
    return {
      ok: false,
      error: "A imagem deve ter no máximo 5 MB.",
    };
  }

  return { ok: true };
}

export async function fetchAdminGraduation(): Promise<AdminGraduationPayload> {
  return requestGraduationApi("/api/admin/graduation", {
    method: "GET",
    cache: "no-store",
  });
}

export async function runAdminGraduationAction(
  action: GraduationAdminAction,
): Promise<AdminGraduationPayload> {
  return requestGraduationApi("/api/admin/graduation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(action),
    cache: "no-store",
  });
}

export async function uploadGraduationImage(file: File): Promise<string> {
  const validation = validateUploadImageFile(file);
  if (!validation.ok) {
    throw new GraduationApiError(validation.error, 400);
  }

  const pathname = buildSafeUploadPathname(file);
  try {
    const blob = await upload(pathname, file, {
      access: "public",
      handleUploadUrl: "/api/admin/graduation/upload",
    });
    if (!blob || typeof blob.url !== "string" || blob.url.trim().length === 0) {
      throw new GraduationApiError("Não foi possível obter o endereço da imagem enviada.", 502);
    }
    return blob.url;
  } catch (error) {
    if (error instanceof GraduationApiError) {
      throw error;
    }
    try {
      await fetchAdminGraduation();
    } catch (sessionError) {
      if (sessionError instanceof GraduationApiError && sessionError.unauthorized) {
        throw sessionError;
      }
    }
    throw new GraduationApiError(
      "Não foi possível enviar a imagem. Tente novamente ou cole um link externo.",
      500,
    );
  }
}
