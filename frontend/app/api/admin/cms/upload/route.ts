import { handleUpload } from "@vercel/blob/client";
import { hasValidAdminSession, isSameOriginRequest } from "@/lib/open-andrade/admin-session";

export const runtime = "nodejs";

const ALLOWED_TYPES = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif",
  "video/mp4", "video/webm", "video/quicktime",
];

export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return Response.json({ error: "O envio de arquivos ainda não está conectado. Use um link ou peça à equipe para configurar o armazenamento." }, { status: 503 });
  }
  if (!isSameOriginRequest(request)) return Response.json({ error: "Solicitação inválida." }, { status: 403 });
  if (!hasValidAdminSession(request)) return Response.json({ error: "Sua sessão expirou. Acesse a área administrativa novamente." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Os dados do arquivo estão inválidos." }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      request,
      body: body as Parameters<typeof handleUpload>[0]["body"],
      onBeforeGenerateToken: async (_pathname, _clientPayload, multipart) => {
        if (!isSameOriginRequest(request) || !hasValidAdminSession(request)) {
          throw new Error("Acesse a área administrativa para enviar arquivos.");
        }
        return {
          allowedContentTypes: ALLOWED_TYPES,
          maximumSizeInBytes: 100 * 1024 * 1024,
          addRandomSuffix: true,
          tokenPayload: multipart ? "cms-video-or-image-multipart" : "cms-video-or-image",
        };
      },
    });
    return Response.json(result);
  } catch (error) {
    console.error("[cms] Falha ao iniciar o envio de mídia.", error);
    return Response.json({ error: error instanceof Error ? error.message : "Não foi possível enviar o arquivo." }, { status: 400 });
  }
}
