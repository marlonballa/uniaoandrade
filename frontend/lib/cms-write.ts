import "server-only";

import type { BlogContentBlock, BlogMosaicImage, BlogPost, BlogVideoStory } from "@/lib/blog";
import { getSql } from "@/lib/open-andrade/database";
import { getCmsAdminData } from "@/lib/cms";

type RecordValue = Record<string, unknown>;

function record(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, label: string, max = 500, required = true) {
  if (typeof value !== "string") {
    if (!required) return "";
    throw new Error(`Preencha ${label}.`);
  }
  const normalized = value.trim();
  if (required && !normalized) throw new Error(`Preencha ${label}.`);
  if (normalized.length > max) throw new Error(`${label} deve ter até ${max} caracteres.`);
  return normalized;
}

function slugValue(value: unknown) {
  const slug = text(value, "o endereço da publicação", 100).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Use letras sem acento, números e hífens no endereço.");
  return slug;
}

function httpOrLocalUrl(value: unknown, label: string, required = false) {
  const raw = text(value, label, 2000, required);
  if (!raw) return "";
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
    return url.toString();
  } catch {
    throw new Error(`${label} precisa ser um link http ou https válido.`);
  }
}

function imageRow(value: unknown): { src: string; alt: string; caption: string } {
  if (!record(value)) throw new Error("Uma imagem está em formato inválido.");
  return {
    src: httpOrLocalUrl(value.src, "o endereço da imagem", false),
    alt: text(value.alt, "a descrição da imagem", 250, false),
    caption: text(value.caption, "a legenda da imagem", 500, false),
  };
}

function normalizeStories(value: unknown): BlogVideoStory[] {
  if (!Array.isArray(value) || value.length > 30) throw new Error("A lista de stories está inválida.");
  return value.map((rawStory) => {
    if (!record(rawStory) || !Array.isArray(rawStory.clips) || rawStory.clips.length > 60) throw new Error("Um grupo de stories está inválido.");
    return {
      title: text(rawStory.title, "o nome do grupo de vídeos", 100, false),
      description: text(rawStory.description, "a descrição do grupo de vídeos", 400, false),
      clips: rawStory.clips.map((rawClip) => {
        if (!record(rawClip)) throw new Error("Um vídeo está em formato inválido.");
        return {
          video: httpOrLocalUrl(rawClip.video, "o endereço do vídeo", false),
          poster: httpOrLocalUrl(rawClip.poster, "a imagem de capa do vídeo", false),
          alt: text(rawClip.alt, "a descrição do vídeo", 250, false),
        };
      }),
    };
  });
}

function normalizeBlocks(value: unknown): BlogContentBlock[] {
  if (!Array.isArray(value) || value.length > 100) throw new Error("A lista de blocos está inválida ou é longa demais.");
  return value.map((rawBlock, index) => {
    if (!record(rawBlock)) throw new Error(`O bloco ${index + 1} está inválido.`);
    const id = text(rawBlock.id, "o identificador do bloco", 80);
    if (rawBlock.type === "text") return { id, type: "text", markdown: text(rawBlock.markdown, "o texto do bloco", 30000, false) };
    if (rawBlock.type === "image") return { id, type: "image", ...imageRow(rawBlock) };
    if (rawBlock.type === "gallery") {
      if (!Array.isArray(rawBlock.images) || rawBlock.images.length > 40) throw new Error("A galeria precisa ter até 40 imagens.");
      return { id, type: "gallery", title: text(rawBlock.title, "o título da galeria", 120, false), images: rawBlock.images.map(imageRow) };
    }
    if (rawBlock.type === "photo-album") {
      const url = httpOrLocalUrl(rawBlock.url, "o link do álbum", false);
      if (url) {
        const hostname = new URL(url).hostname;
        if (hostname !== "photos.app.goo.gl" && hostname !== "photos.google.com") throw new Error("Use um link compartilhado do Google Fotos para o álbum.");
      }
      return { id, type: "photo-album", title: text(rawBlock.title, "o título do álbum", 120, false), description: text(rawBlock.description, "a descrição do álbum", 500, false), url };
    }
    if (rawBlock.type === "stories") {
      return {
        id,
        type: "stories",
        placement: rawBlock.placement === "hero" ? "hero" : "inline",
        title: text(rawBlock.title, "o título da seção de vídeos", 120, false),
        description: text(rawBlock.description, "a descrição da seção de vídeos", 400, false),
        stories: normalizeStories(rawBlock.stories),
      };
    }
    if (rawBlock.type === "donjak-guide" || rawBlock.type === "bal-ki-sul-guide") {
      const levels = rawBlock.levels;
      if (!Array.isArray(levels) || levels.length > 20) throw new Error("O guia técnico está inválido.");
      return { id, type: rawBlock.type, levels } as BlogContentBlock;
    }
    throw new Error(`O tipo de bloco ${index + 1} não é aceito.`);
  });
}

function dateValue(value: unknown, label: string) {
  const date = text(value, label, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`))) {
    throw new Error(`${label} precisa ser uma data válida.`);
  }
  return date;
}

function categoryId(value: unknown) {
  const id = text(value, "uma categoria", 36);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Escolha uma categoria válida.");
  return id;
}

function jsonField<T>(source: RecordValue, key: string, fallback: T) {
  const value = source[key];
  if (value === undefined || value === null) return fallback;
  if (typeof value === "string") {
    try { return JSON.parse(value) as T; } catch { return fallback; }
  }
  return value as T;
}

function normalizeMosaic(value: unknown): BlogMosaicImage[] {
  if (!Array.isArray(value) || value.length > 12) throw new Error("O mosaico pode ter até 12 fotos.");
  return value.map((rawImage) => {
    if (!record(rawImage)) throw new Error("Uma foto do mosaico está inválida.");
    const zoom = typeof rawImage.zoom === "number" && Number.isFinite(rawImage.zoom) ? Math.min(2, Math.max(1, rawImage.zoom)) : undefined;
    return {
      src: httpOrLocalUrl(rawImage.src, "o endereço da foto do mosaico", false),
      alt: text(rawImage.alt, "a descrição da foto do mosaico", 250, false),
      ...(zoom ? { zoom } : {}),
      ...(typeof rawImage.focus === "string" ? { focus: text(rawImage.focus, "o foco da foto", 80, false) } : {}),
    };
  });
}

export async function saveCmsPublication(value: unknown, currentSlugValue?: unknown) {
  if (!record(value)) throw new Error("Os dados da publicação estão inválidos.");
  const slug = slugValue(value.slug);
  const currentSlug = currentSlugValue ? slugValue(currentSlugValue) : "";
  const title = text(value.title, "o título", 180);
  const description = text(value.description, "a introdução", 500);
  const date = dateValue(value.date, "a data da publicação");
  const category = categoryId(value.categoryId);
  const relatedHref = httpOrLocalUrl(value.relatedHref || "/blog", "o link relacionado", true);
  const relatedLabel = text(value.relatedLabel || "Blog da União Andrade", "o texto do link relacionado", 120);
  const contentBlocks = normalizeBlocks(value.contentBlocks);
  const coverImage = httpOrLocalUrl(value.coverImage, "a foto de capa", false);
  const coverAlt = text(value.coverAlt, "a descrição da foto de capa", 250, false);
  const coverCaption = text(value.coverCaption, "a legenda da foto de capa", 500, false);
  const mosaic = normalizeMosaic(value.mosaic ?? []);
  const gallery = contentBlocks.filter((block) => block.type === "gallery").flatMap((block) => block.images);
  const videoStories = contentBlocks.filter((block) => block.type === "stories").flatMap((block) => block.stories);
  const donjakLevels = contentBlocks.find((block) => block.type === "donjak-guide")?.levels ?? jsonField<BlogPost["donjakLevels"]>(value, "donjakLevels", []);
  const balKiSulLevels = contentBlocks.find((block) => block.type === "bal-ki-sul-guide")?.levels ?? jsonField<BlogPost["balKiSulLevels"]>(value, "balKiSulLevels", []);
  const status = value.status === "published" ? "published" : "draft";
  if (status === "published" && !contentBlocks.some((block) => block.type === "text" && block.markdown.trim())) {
    throw new Error("Adicione pelo menos um bloco de texto antes de publicar.");
  }
  if (status === "published") {
    if (mosaic.length > 0 && (mosaic.length < 6 || mosaic.some((image) => !image.src))) throw new Error("O mosaico do topo precisa ter pelo menos seis fotos completas.");
    for (const block of contentBlocks) {
      if (block.type === "image" && !block.src) throw new Error("Complete o endereço de cada foto antes de publicar.");
      if (block.type === "gallery" && (!block.images.length || block.images.some((image) => !image.src))) throw new Error("Complete as fotos da galeria antes de publicar.");
      if (block.type === "photo-album" && (!block.title || !block.url)) throw new Error("Complete o título e o link do álbum do Google Fotos antes de publicar.");
      if (block.type === "stories" && (!block.stories.length || block.stories.some((story) => !story.title || !story.clips.length || story.clips.some((clip) => !clip.video)))) throw new Error("Complete o nome e os vídeos de cada grupo de stories antes de publicar.");
    }
  }

  const data = await getCmsAdminData();
  if (!data.publicationCategories.some((item) => item.id === category)) throw new Error("A categoria escolhida não existe.");
  const sql = getSql();
  if (currentSlug) {
    const rows = await sql`
      UPDATE public.publications SET slug = ${slug}, title = ${title}, description = ${description},
        publication_date = ${date}, category_id = ${category}, related_href = ${relatedHref},
        related_label = ${relatedLabel}, cover_image = ${coverImage || null}, cover_alt = ${coverAlt || null},
        cover_caption = ${coverCaption || null}, mosaic = ${JSON.stringify(mosaic)}::jsonb,
        gallery = ${JSON.stringify(gallery)}::jsonb, video_stories = ${JSON.stringify(videoStories)}::jsonb,
        donjak_levels = ${JSON.stringify(donjakLevels)}::jsonb, bal_ki_sul_levels = ${JSON.stringify(balKiSulLevels)}::jsonb,
        content_blocks = ${JSON.stringify(contentBlocks)}::jsonb, status = ${status}, updated_at = now()
      WHERE slug = ${currentSlug} RETURNING slug
    `;
    if (!rows[0]) throw new Error("A publicação não foi encontrada. Atualize a lista e tente novamente.");
  } else {
    await sql`
      INSERT INTO public.publications (
        slug, title, description, publication_date, category_id, related_href, related_label,
        cover_image, cover_alt, cover_caption, mosaic, gallery, video_stories,
        donjak_levels, bal_ki_sul_levels, content_blocks, status
      ) VALUES (
        ${slug}, ${title}, ${description}, ${date}, ${category}, ${relatedHref}, ${relatedLabel},
        ${coverImage || null}, ${coverAlt || null}, ${coverCaption || null}, ${JSON.stringify(mosaic)}::jsonb,
        ${JSON.stringify(gallery)}::jsonb, ${JSON.stringify(videoStories)}::jsonb,
        ${JSON.stringify(donjakLevels)}::jsonb, ${JSON.stringify(balKiSulLevels)}::jsonb,
        ${JSON.stringify(contentBlocks)}::jsonb, ${status}
      )
    `;
  }
  return { slug };
}

export async function saveCmsEvent(value: unknown, currentIdValue?: unknown) {
  if (!record(value)) throw new Error("Os dados do evento estão inválidos.");
  const slug = slugValue(value.slug);
  const title = text(value.title, "o nome do evento", 180);
  const description = text(value.description, "a descrição do evento", 1000, false);
  const eventDate = dateValue(value.eventDate, "a data do evento");
  const category = categoryId(value.categoryId);
  const status = value.status === "published" ? "published" : "draft";
  const adminPath = value.adminPath ? httpOrLocalUrl(value.adminPath, "o endereço do painel do evento") : "";
  if (adminPath && !adminPath.startsWith("/admin/")) throw new Error("O atalho administrativo precisa apontar para uma página interna do painel.");
  const data = await getCmsAdminData();
  if (!data.eventCategories.some((item) => item.id === category)) throw new Error("A categoria escolhida não existe.");
  const sql = getSql();
  const id = currentIdValue ? text(currentIdValue, "o identificador do evento", 36) : "";
  if (id) {
    const rows = await sql`
      UPDATE public.events SET slug = ${slug}, title = ${title}, description = ${description},
        event_date = ${eventDate}, category_id = ${category}, status = ${status},
        admin_path = ${adminPath || null}, updated_at = now()
      WHERE id = ${id} RETURNING id
    `;
    if (!rows[0]) throw new Error("O evento não foi encontrado. Atualize a lista e tente novamente.");
  } else {
    await sql`
      INSERT INTO public.events (slug, title, description, event_date, category_id, status, admin_path)
      VALUES (${slug}, ${title}, ${description}, ${eventDate}, ${category}, ${status}, ${adminPath || null})
    `;
  }
  return { slug };
}

