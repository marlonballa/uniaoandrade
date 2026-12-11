CREATE TABLE IF NOT EXISTS public.publication_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.publications (
  slug text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  publication_date date NOT NULL DEFAULT CURRENT_DATE,
  category_id uuid NOT NULL REFERENCES public.publication_categories(id) ON DELETE RESTRICT,
  related_href text NOT NULL DEFAULT '/blog',
  related_label text NOT NULL DEFAULT 'Blog da União Andrade',
  cover_image text,
  cover_alt text,
  cover_caption text,
  mosaic jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(mosaic) = 'array'),
  gallery jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(gallery) = 'array'),
  video_stories jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(video_stories) = 'array'),
  donjak_levels jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(donjak_levels) = 'array'),
  bal_ki_sul_levels jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(bal_ki_sul_levels) = 'array'),
  content_blocks jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(content_blocks) = 'array'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS publications_status_date_idx
  ON public.publications (status, publication_date DESC);
CREATE INDEX IF NOT EXISTS publications_category_idx
  ON public.publications (category_id);

CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  event_date date NOT NULL,
  category_id uuid NOT NULL REFERENCES public.event_categories(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  admin_path text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS events_category_date_idx
  ON public.events (category_id, event_date DESC);
