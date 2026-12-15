import {
  GraduationDatabaseUnavailableError,
  isGraduationDatabaseConfigured,
} from "@/lib/graduation/db";
import { getStudyRepository } from "@/lib/graduation/study-db";
import { hasValidAdminSession } from "@/lib/open-andrade/admin-session";

export const runtime = "nodejs";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const ALLOWED_DAYS = new Set([7, 30, 90]);
const BELT_SLUG_PATTERN = /^[a-z0-9-]{1,64}$/;

export async function GET(request: Request) {
  if (!hasValidAdminSession(request)) {
    return Response.json(
      { error: "Acesse a área administrativa para continuar." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const params = new URL(request.url).searchParams;
  const rawDays = params.get("dias");
  const days = rawDays === null ? 30 : Number(rawDays);
  const rawBelt = params.get("faixa");
  const beltSlug = rawBelt === null || rawBelt === "" || rawBelt === "todas" ? null : rawBelt;

  if (!ALLOWED_DAYS.has(days) || (beltSlug !== null && !BELT_SLUG_PATTERN.test(beltSlug))) {
    return Response.json(
      { error: "Filtro inválido." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (!isGraduationDatabaseConfigured()) {
    return Response.json(
      { error: "O banco de dados ainda não está configurado neste ambiente." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const summary = await getStudyRepository().readLearningSummary({ beltSlug, days });
    return Response.json(summary, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[graduation-learning-api] Falha ao agregar respostas.");
    const message =
      error instanceof GraduationDatabaseUnavailableError
        ? error.message
        : "Não foi possível carregar os dados de aprendizado. Tente novamente em instantes.";
    return Response.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
