import { revalidatePath } from "next/cache";
import { getCmsAdminData, saveCmsCategory } from "@/lib/cms";
import { saveCmsEvent, saveCmsPublication } from "@/lib/cms-write";
import { hasValidAdminSession, isSameOriginRequest } from "@/lib/open-andrade/admin-session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!hasValidAdminSession(request)) {
    return Response.json({ error: "Acesse a área administrativa para continuar." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    return Response.json(await getCmsAdminData(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[cms] Falha ao carregar os dados administrativos.", error);
    return Response.json({ error: "Não foi possível carregar os dados. Confira a conexão do banco e tente novamente." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return Response.json({ error: "Solicitação inválida." }, { status: 403 });
  if (!hasValidAdminSession(request)) return Response.json({ error: "Sua sessão expirou. Acesse a área administrativa novamente." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Os dados enviados estão inválidos." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || !("action" in body) || typeof body.action !== "string") {
    return Response.json({ error: "Escolha uma ação válida." }, { status: 400 });
  }

  try {
    const payload = body as Record<string, unknown>;
    if (payload.action === "save-publication") {
      const currentSlug = typeof payload.currentSlug === "string" ? payload.currentSlug : undefined;
      const result = await saveCmsPublication(payload.publication, currentSlug);
      revalidatePath("/blog");
      revalidatePath(`/blog/${result.slug}`);
      if (currentSlug && currentSlug !== result.slug) revalidatePath(`/blog/${currentSlug}`);
      revalidatePath("/sitemap.xml");
      return Response.json(result, { headers: { "Cache-Control": "no-store" } });
    }
    if (payload.action === "save-event") {
      const result = await saveCmsEvent(payload.event, payload.currentId);
      return Response.json(result, { headers: { "Cache-Control": "no-store" } });
    }
    if (payload.action === "save-category") {
      if (payload.kind !== "event" && payload.kind !== "publication") throw new Error("Escolha Eventos ou Publicações.");
      if (payload.categoryAction !== "create" && payload.categoryAction !== "rename" && payload.categoryAction !== "delete") throw new Error("A ação da categoria é inválida.");
      await saveCmsCategory(payload.kind, payload.name, payload.categoryAction, payload.id);
      revalidatePath("/blog");
      return Response.json({ saved: true }, { headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ error: "A ação solicitada não é reconhecida." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível salvar as alterações.";
    return Response.json({ error: message }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
