import { handleUpload } from "@vercel/blob/client";
import { hasValidAdminSession, isSameOriginRequest } from "@/lib/open-andrade/admin-session";

export const runtime = "nodejs";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const TOKEN_AUTH_ERROR = "Acesse a área administrativa para enviar arquivos.";

export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return Response.json(
      {
        error:
          "O envio direto de imagens ainda não está configurado. Cole um link externo ou configure o Vercel Blob.",
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Os dados do arquivo estão inválidos." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const result = await handleUpload({
      request,
      body: body as Parameters<typeof handleUpload>[0]["body"],
      onBeforeGenerateToken: async (_pathname, _clientPayload, multipart) => {
        if (!isSameOriginRequest(request) || !hasValidAdminSession(request)) {
          throw new Error(TOKEN_AUTH_ERROR);
        }
        return {
          allowedContentTypes: ALLOWED_IMAGE_TYPES,
          maximumSizeInBytes: MAX_IMAGE_BYTES,
          addRandomSuffix: true,
          tokenPayload: multipart ? "graduation-image-multipart" : "graduation-image",
        };
      },
    });

    return Response.json(result, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[graduation-upload] Falha ao preparar o envio da imagem.");
    if (error instanceof Error && error.message === TOKEN_AUTH_ERROR) {
      return Response.json(
        { error: TOKEN_AUTH_ERROR },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }
    return Response.json(
      { error: "Não foi possível preparar o envio da imagem. Confira o formato e tente novamente." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
}
