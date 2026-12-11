import "server-only";

import { getAllPosts, getPostBySlug, type BlogContentBlock, type BlogPost } from "@/lib/blog";
import type { CmsAdminData, CmsCategory, CmsEvent, CmsPublication } from "@/lib/cms-types";
import { getSql } from "@/lib/open-andrade/database";

const CATEGORY_SEEDS = [
  { slug: "infantil", name: "Taekwondo Infantil", order: 1 },
  { slug: "adulto", name: "Taekwondo Adulto", order: 2 },
  { slug: "tecnico", name: "Técnico", order: 3 },
] as const;

let schemaReady: Promise<void> | undefined;
let seedReady: Promise<void> | undefined;

async function ensureCmsSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS public.publication_categories (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE,
          name text NOT NULL, sort_order integer NOT NULL DEFAULT 0,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS public.event_categories (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE,
          name text NOT NULL, sort_order integer NOT NULL DEFAULT 0,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS public.publications (
          slug text PRIMARY KEY, title text NOT NULL, description text NOT NULL,
          publication_date date NOT NULL DEFAULT CURRENT_DATE,
          category_id uuid NOT NULL REFERENCES public.publication_categories(id) ON DELETE RESTRICT,
          related_href text NOT NULL DEFAULT '/blog', related_label text NOT NULL DEFAULT 'Blog da União Andrade',
          cover_image text, cover_alt text, cover_caption text,
          mosaic jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(mosaic) = 'array'),
          gallery jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(gallery) = 'array'),
          video_stories jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(video_stories) = 'array'),
          donjak_levels jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(donjak_levels) = 'array'),
          bal_ki_sul_levels jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(bal_ki_sul_levels) = 'array'),
          content_blocks jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(content_blocks) = 'array'),
          status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
          updated_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS publications_status_date_idx ON public.publications (status, publication_date DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS publications_category_idx ON public.publications (category_id)`;
      await sql`
        CREATE TABLE IF NOT EXISTS public.events (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE,
          title text NOT NULL, description text NOT NULL DEFAULT '', event_date date NOT NULL,
          category_id uuid NOT NULL REFERENCES public.event_categories(id) ON DELETE RESTRICT,
          status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
          admin_path text, updated_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS events_category_date_idx ON public.events (category_id, event_date DESC)`;
    })().catch((error) => {
      schemaReady = undefined;
      throw error;
    });
  }
  return schemaReady;
}

function toJson<T>(value: unknown, fallback: T): T {
  if (typeof value === "string") {
    try { return JSON.parse(value) as T; } catch { return fallback; }
  }
  return (value as T | null | undefined) ?? fallback;
}

function makeLegacyBlocks(post: BlogPost): BlogContentBlock[] {
  const blocks: BlogContentBlock[] = [];
  if (post.content.trim()) blocks.push({ id: `legacy-${post.slug}-text`, type: "text", markdown: post.content });
  if (post.videoStories.length) {
    blocks.push({
      id: `legacy-${post.slug}-stories`,
      type: "stories",
      placement: post.mosaic.length >= 6 ? "hero" : "inline",
      title: post.mosaic.length >= 6 ? "Stories do festival" : "Stories da publicação",
      description: "Toque em uma bolinha para assistir aos clipes agrupados por movimento.",
      stories: post.videoStories,
    });
  }
  if (post.donjakLevels.length) blocks.push({ id: `legacy-${post.slug}-donjak`, type: "donjak-guide", levels: post.donjakLevels });
  if (post.balKiSulLevels.length) blocks.push({ id: `legacy-${post.slug}-bal-ki-sul`, type: "bal-ki-sul-guide", levels: post.balKiSulLevels });
  if (post.gallery.length) blocks.push({ id: `legacy-${post.slug}-gallery`, type: "gallery", title: "Registros do festival", images: post.gallery });
  return blocks;
}

async function seedInitialContent() {
  if (!seedReady) {
    seedReady = (async () => {
      await ensureCmsSchema();
      const sql = getSql();
      for (const category of CATEGORY_SEEDS) {
        await sql`
          INSERT INTO public.publication_categories (slug, name, sort_order)
          VALUES (${category.slug}, ${category.name}, ${category.order})
          ON CONFLICT (slug) DO NOTHING
        `;
      }
      await sql`
        INSERT INTO public.event_categories (slug, name, sort_order)
        VALUES ('competicoes', 'Competições', 1)
        ON CONFLICT (slug) DO NOTHING
      `;

      for (const post of getAllPosts()) {
        const category = await sql`
          SELECT id FROM public.publication_categories WHERE slug = ${post.cluster} LIMIT 1
        `;
        if (!category[0]) continue;
        await sql`
          INSERT INTO public.publications (
            slug, title, description, publication_date, category_id, related_href, related_label,
            cover_image, cover_alt, cover_caption, mosaic, gallery, video_stories,
            donjak_levels, bal_ki_sul_levels, content_blocks, status
          ) VALUES (
            ${post.slug}, ${post.title}, ${post.description}, ${post.date}, ${String(category[0].id)},
            ${post.relatedHref || "/blog"}, ${post.relatedLabel || "Blog da União Andrade"},
            ${post.coverImage ?? null}, ${post.coverAlt ?? null}, ${post.coverCaption ?? null},
            ${JSON.stringify(post.mosaic)}::jsonb, ${JSON.stringify(post.gallery)}::jsonb,
            ${JSON.stringify(post.videoStories)}::jsonb, ${JSON.stringify(post.donjakLevels)}::jsonb,
            ${JSON.stringify(post.balKiSulLevels)}::jsonb, ${JSON.stringify(makeLegacyBlocks(post))}::jsonb,
            'published'
          ) ON CONFLICT (slug) DO NOTHING
        `;
      }

      const eventCategory = await sql`SELECT id FROM public.event_categories WHERE slug = 'competicoes' LIMIT 1`;
      if (eventCategory[0]) {
        await sql`
          INSERT INTO public.events (slug, title, description, event_date, category_id, status, admin_path)
          VALUES (
            'open-andrade-2026', 'Open Andrade de Taekwondo',
            'Torneio interno da União Andrade, com disputas de Kyorugui e Poomsae.',
            '2026-11-15', ${String(eventCategory[0].id)}, 'published', '/admin/open-andrade'
          ) ON CONFLICT (slug) DO NOTHING
        `;
      }
    })().catch((error) => {
      seedReady = undefined;
      throw error;
    });
  }
  return seedReady;
}

function rowToPublication(row: Record<string, unknown>): CmsPublication {
  const contentBlocks = toJson<BlogContentBlock[]>(row.contentBlocks, []);
  const donjakLevels = toJson<BlogPost["donjakLevels"]>(row.donjakLevels, []);
  const balKiSulLevels = toJson<BlogPost["balKiSulLevels"]>(row.balKiSulLevels, []);
  const heroStoryBlocks = contentBlocks.filter((block): block is Extract<BlogContentBlock, { type: "stories" }> => block.type === "stories" && block.placement === "hero");
  return {
    slug: String(row.slug),
    title: String(row.title),
    description: String(row.description),
    date: String(row.date).slice(0, 10),
    cluster: "tecnico",
    relatedHref: String(row.relatedHref || "/blog"),
    relatedLabel: String(row.relatedLabel || "Blog da União Andrade"),
    content: contentBlocks.filter((block) => block.type === "text").map((block) => block.markdown).join("\n\n"),
    coverImage: typeof row.coverImage === "string" ? row.coverImage : undefined,
    coverAlt: typeof row.coverAlt === "string" ? row.coverAlt : undefined,
    coverCaption: typeof row.coverCaption === "string" ? row.coverCaption : undefined,
    mosaic: toJson<BlogPost["mosaic"]>(row.mosaic, []),
    gallery: toJson<BlogPost["gallery"]>(row.gallery, []),
    videoStories: heroStoryBlocks.flatMap((block) => block.stories).length
      ? heroStoryBlocks.flatMap((block) => block.stories)
      : toJson<BlogPost["videoStories"]>(row.videoStories, []),
    donjakLevels,
    balKiSulLevels,
    contentBlocks,
    categoryId: String(row.categoryId),
    categoryName: String(row.categoryName),
    status: row.status === "draft" ? "draft" : "published",
    updatedAt: row.updatedAt ? new Date(row.updatedAt as string | Date).toISOString() : null,
  };
}

export async function getPublicCmsPosts(): Promise<BlogPost[]> {
  try {
    await seedInitialContent();
    const sql = getSql();
    const rows = await sql`
      SELECT p.slug, p.title, p.description, p.publication_date AS date,
        p.related_href AS "relatedHref", p.related_label AS "relatedLabel",
        p.cover_image AS "coverImage", p.cover_alt AS "coverAlt", p.cover_caption AS "coverCaption",
        p.mosaic, p.gallery, p.video_stories AS "videoStories", p.donjak_levels AS "donjakLevels",
        p.bal_ki_sul_levels AS "balKiSulLevels", p.content_blocks AS "contentBlocks",
        p.category_id AS "categoryId", c.name AS "categoryName", c.slug AS "categorySlug",
        p.status, p.updated_at AS "updatedAt"
      FROM public.publications p
      JOIN public.publication_categories c ON c.id = p.category_id
      WHERE p.status = 'published'
      ORDER BY p.publication_date DESC, p.created_at DESC
    `;
    return rows.map((row) => {
      const publication = rowToPublication(row as Record<string, unknown>);
      return { ...publication, cluster: publicationCluster(String(row.categorySlug)) };
    });
  } catch {
    return getAllPosts();
  }
}

function publicationCluster(slug: string): BlogPost["cluster"] {
  return slug === "infantil" || slug === "adulto" ? slug : "tecnico";
}

export async function getPublicCmsPost(slug: string): Promise<BlogPost | undefined> {
  try {
    await seedInitialContent();
    const sql = getSql();
    const rows = await sql`
      SELECT p.slug, p.title, p.description, p.publication_date AS date,
        p.related_href AS "relatedHref", p.related_label AS "relatedLabel",
        p.cover_image AS "coverImage", p.cover_alt AS "coverAlt", p.cover_caption AS "coverCaption",
        p.mosaic, p.gallery, p.video_stories AS "videoStories", p.donjak_levels AS "donjakLevels",
        p.bal_ki_sul_levels AS "balKiSulLevels", p.content_blocks AS "contentBlocks",
        p.category_id AS "categoryId", c.name AS "categoryName", c.slug AS "categorySlug",
        p.status, p.updated_at AS "updatedAt"
      FROM public.publications p
      JOIN public.publication_categories c ON c.id = p.category_id
      WHERE p.slug = ${slug} AND p.status = 'published'
      LIMIT 1
    `;
    if (rows[0]) {
      const publication = rowToPublication(rows[0] as Record<string, unknown>);
      return { ...publication, cluster: publicationCluster(String(rows[0].categorySlug)) };
    }
    return undefined;
  } catch {
    // Markdown keeps existing article routes available if the database is unavailable.
  }
  return getPostBySlug(slug);
}

export async function getCmsAdminData(): Promise<CmsAdminData> {
  await seedInitialContent();
  const sql = getSql();
  const [publicationCategoryRows, eventCategoryRows, publicationRows, eventRows] = await Promise.all([
    sql`SELECT c.id, c.name, c.slug, c.sort_order AS "sortOrder", COUNT(p.slug)::int AS "itemCount" FROM public.publication_categories c LEFT JOIN public.publications p ON p.category_id = c.id GROUP BY c.id ORDER BY c.sort_order, c.name`,
    sql`SELECT c.id, c.name, c.slug, c.sort_order AS "sortOrder", COUNT(e.id)::int AS "itemCount" FROM public.event_categories c LEFT JOIN public.events e ON e.category_id = c.id GROUP BY c.id ORDER BY c.sort_order, c.name`,
    sql`SELECT p.slug, p.title, p.description, p.publication_date AS date, p.related_href AS "relatedHref", p.related_label AS "relatedLabel", p.cover_image AS "coverImage", p.cover_alt AS "coverAlt", p.cover_caption AS "coverCaption", p.mosaic, p.gallery, p.video_stories AS "videoStories", p.donjak_levels AS "donjakLevels", p.bal_ki_sul_levels AS "balKiSulLevels", p.content_blocks AS "contentBlocks", p.category_id AS "categoryId", c.name AS "categoryName", p.status, p.updated_at AS "updatedAt" FROM public.publications p JOIN public.publication_categories c ON c.id = p.category_id ORDER BY p.updated_at DESC, p.publication_date DESC`,
    sql`SELECT e.id, e.slug, e.title, e.description, e.event_date AS "eventDate", e.category_id AS "categoryId", c.name AS "categoryName", e.status, e.admin_path AS "adminPath", e.updated_at AS "updatedAt" FROM public.events e JOIN public.event_categories c ON c.id = e.category_id ORDER BY e.event_date DESC, e.created_at DESC`,
  ]);
  return {
    publicationCategories: publicationCategoryRows.map((row) => ({
      id: String(row.id), name: String(row.name), slug: String(row.slug),
      sortOrder: Number(row.sortOrder), itemCount: Number(row.itemCount),
    } satisfies CmsCategory)),
    eventCategories: eventCategoryRows.map((row) => ({
      id: String(row.id), name: String(row.name), slug: String(row.slug),
      sortOrder: Number(row.sortOrder), itemCount: Number(row.itemCount),
    } satisfies CmsCategory)),
    publications: publicationRows.map((row) => rowToPublication(row as Record<string, unknown>)),
    events: eventRows.map((row) => ({
      id: String(row.id), slug: String(row.slug), title: String(row.title),
      description: String(row.description), eventDate: String(row.eventDate).slice(0, 10),
      categoryId: String(row.categoryId), categoryName: String(row.categoryName),
      status: row.status === "draft" ? "draft" : "published",
      adminPath: typeof row.adminPath === "string" ? row.adminPath : null,
      updatedAt: new Date(row.updatedAt as string | Date).toISOString(),
    } satisfies CmsEvent)),
    blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
  };
}

export async function saveCmsCategory(kind: "event" | "publication", nameValue: unknown, action: "create" | "rename" | "delete", idValue?: unknown) {
  const name = typeof nameValue === "string" ? nameValue.trim() : "";
  const id = typeof idValue === "string" ? idValue : "";
  if (action !== "delete" && (!name || name.length > 60)) throw new Error("O nome da categoria deve ter de 1 a 60 caracteres.");
  if (action !== "create" && !/^[0-9a-f-]{36}$/i.test(id)) throw new Error("A categoria selecionada é inválida.");
  await ensureCmsSchema();
  const sql = getSql();
  if (action === "delete") {
    try {
      const rows = kind === "event"
        ? await sql`DELETE FROM public.event_categories WHERE id = ${id} RETURNING id`
        : await sql`DELETE FROM public.publication_categories WHERE id = ${id} RETURNING id`;
      if (!rows.length) throw new Error("A categoria não foi encontrada.");
    } catch (error) {
      if (error instanceof Error && error.message === "A categoria não foi encontrada.") throw error;
      throw new Error("Esta categoria está vinculada a registros e não pode ser removida.");
    }
    return;
  }
  const slug = name.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) throw new Error("Use letras ou números no nome da categoria.");
  try {
    if (action === "create") {
      if (kind === "event") await sql`INSERT INTO public.event_categories (slug, name, sort_order) VALUES (${slug}, ${name}, 99)`;
      else await sql`INSERT INTO public.publication_categories (slug, name, sort_order) VALUES (${slug}, ${name}, 99)`;
    } else if (kind === "event") {
      await sql`UPDATE public.event_categories SET name = ${name}, slug = ${slug} WHERE id = ${id}`;
    } else {
      await sql`UPDATE public.publication_categories SET name = ${name}, slug = ${slug} WHERE id = ${id}`;
    }
  } catch {
    throw new Error("Já existe uma categoria com esse nome.");
  }
}

