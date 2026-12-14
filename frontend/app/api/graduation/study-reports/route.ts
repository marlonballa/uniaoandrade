import { isGraduationDatabaseConfigured } from "@/lib/graduation/db";
import { getStudyRepository } from "@/lib/graduation/study-db";
import { parseStudyReport } from "@/lib/graduation/study-report";
import { isSameOriginRequest } from "@/lib/open-andrade/admin-session";
import { consumeRateLimit } from "@/lib/open-andrade/rate-limit";

export const runtime = "nodejs";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json(
      { error: "Solicitação inválida." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  let report;
  try {
    report = parseStudyReport(await request.json());
  } catch {
    // Corpo ilegível, JSON inválido ou GraduationValidationError.
    return Response.json(
      { error: "Relatório de estudo inválido." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (!isGraduationDatabaseConfigured()) {
    return new Response(null, { status: 202, headers: NO_STORE_HEADERS });
  }

  try {
    const limit = await consumeRateLimit(request, "study-report", 30, 600);
    if (!limit.allowed) {
      return Response.json(
        { error: "Muitas solicitações. Tente novamente em instantes." },
        {
          status: 429,
          headers: { ...NO_STORE_HEADERS, "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    }
  } catch {
    console.error("[study-reports] Falha ao verificar limite de requisições.");
    return Response.json(
      { error: "Serviço indisponível no momento." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await getStudyRepository().saveReport(report);
    return new Response(null, { status: 204, headers: NO_STORE_HEADERS });
  } catch {
    console.error("[study-reports] Falha ao gravar relatório.");
    return Response.json(
      { error: "Serviço indisponível no momento." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
