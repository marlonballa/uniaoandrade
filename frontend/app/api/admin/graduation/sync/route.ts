import {
  GraduationDatabaseUnavailableError,
  isGraduationDatabaseConfigured,
  normalizeActorName,
  syncGraduationAdmin,
} from "@/lib/graduation/db";
import { hasValidAdminSession, isSameOriginRequest } from "@/lib/open-andrade/admin-session";

export const runtime = "nodejs";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

function shortString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed.slice(0, max);
}

/**
 * Aviso periódico do Construtor aberto: registra quem está com ele aberto (e em qual item),
 * devolve quem mais está online e, se o conteúdo mudou, o currículo novo.
 */
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Solicitação inválida." }, { status: 403, headers: NO_STORE_HEADERS });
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

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    body = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return Response.json({ error: "Os dados enviados estão inválidos." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const clientId = shortString(body.clientId, 64);
  if (!clientId) {
    return Response.json({ error: "Os dados enviados estão inválidos." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  try {
    const result = await syncGraduationAdmin({
      clientId,
      name: normalizeActorName(body.name) ?? "",
      itemId: shortString(body.itemId, 120),
      editing: body.editing === true,
      knownRevision:
        typeof body.revision === "number" && Number.isFinite(body.revision) ? Math.trunc(body.revision) : null,
    });
    return Response.json(
      { ...result, blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN) },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    const message =
      error instanceof GraduationDatabaseUnavailableError
        ? error.message
        : "Não foi possível sincronizar agora. Tente novamente em instantes.";
    return Response.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
