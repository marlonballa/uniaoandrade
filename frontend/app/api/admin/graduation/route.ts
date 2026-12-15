import { revalidatePath } from "next/cache";
import { parseGraduationAdminAction } from "@/lib/graduation/actions";
import {
  executeGraduationAdminAction,
  GraduationConflictError,
  GraduationDatabaseUnavailableError,
  normalizeActorName,
  readGraduationRevision,
  isGraduationDatabaseConfigured,
  readGraduationCurriculumFromDb,
} from "@/lib/graduation/db";
import { GraduationValidationError } from "@/lib/graduation/rules";
import { hasValidAdminSession, isSameOriginRequest } from "@/lib/open-andrade/admin-session";

export const runtime = "nodejs";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

function decodeHeader(value: string | null): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  if (!hasValidAdminSession(request)) {
    return Response.json(
      { error: "Acesse a área administrativa para continuar." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (!isGraduationDatabaseConfigured()) {
    return Response.json(
      { error: "O banco de dados ainda não está configurado neste ambiente." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const [curriculum, revision] = await Promise.all([
      readGraduationCurriculumFromDb(),
      readGraduationRevision(),
    ]);
    return Response.json(
      {
        curriculum,
        revision,
        blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    console.error("[graduation-api] Falha ao carregar currículo.");
    return Response.json(
      { error: "Não foi possível carregar o currículo de graduação. Tente novamente em instantes." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json(
      { error: "Solicitação inválida." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  if (!hasValidAdminSession(request)) {
    return Response.json(
      { error: "Sua sessão expirou. Acesse a área administrativa novamente." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (!isGraduationDatabaseConfigured()) {
    return Response.json(
      { error: "O banco de dados ainda não está configurado neste ambiente." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Os dados enviados estão inválidos." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const action = parseGraduationAdminAction(body);
    const actor = normalizeActorName(decodeHeader(request.headers.get("x-admin-name")));
    const curriculum = await executeGraduationAdminAction(action, { actor });
    const revision = await readGraduationRevision();
    revalidatePath("/graduacao");
    return Response.json(
      {
        curriculum,
        revision,
        blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof GraduationConflictError) {
      return Response.json(
        { error: error.message, conflict: true, current: error.current },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }
    if (error instanceof GraduationValidationError) {
      return Response.json(
        { error: error.message },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    if (error instanceof GraduationDatabaseUnavailableError) {
      return Response.json(
        { error: error.message },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }
    console.error("[graduation-api] Falha ao salvar alteração.");
    return Response.json(
      { error: "Não foi possível salvar a alteração. Tente novamente em instantes." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
