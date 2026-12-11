CREATE TABLE IF NOT EXISTS public.graduation_belts (
  slug text PRIMARY KEY,
  name text NOT NULL,
  grade text NOT NULL,
  belt_color text NOT NULL CHECK (
    belt_color IN (
      'white',
      'yellow',
      'yellow-green',
      'green',
      'green-blue',
      'blue',
      'blue-red',
      'red',
      'red-black',
      'black'
    )
  ),
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  is_custom_dan boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.graduation_categories (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  visible boolean NOT NULL DEFAULT true,
  cumulative boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.graduation_items (
  id text PRIMARY KEY,
  category_id text NOT NULL REFERENCES public.graduation_categories(id) ON DELETE RESTRICT,
  belt_slug text NOT NULL REFERENCES public.graduation_belts(slug) ON DELETE RESTRICT,
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  video_id text,
  video_title text,
  image_url text,
  image_alt text,
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  archived_at timestamptz,
  original_order integer CHECK (original_order IS NULL OR original_order >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS graduation_belts_sort_order_idx
  ON public.graduation_belts (sort_order);

CREATE INDEX IF NOT EXISTS graduation_categories_sort_order_idx
  ON public.graduation_categories (sort_order);

CREATE INDEX IF NOT EXISTS graduation_items_category_belt_order_idx
  ON public.graduation_items (category_id, belt_slug, sort_order)
  WHERE archived_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS graduation_items_active_title_uidx
  ON public.graduation_items (category_id, belt_slug, lower(btrim(title)))
  WHERE archived_at IS NULL;
