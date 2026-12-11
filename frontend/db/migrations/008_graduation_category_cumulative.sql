ALTER TABLE public.graduation_categories
  ADD COLUMN IF NOT EXISTS cumulative boolean NOT NULL DEFAULT true;

UPDATE public.graduation_categories
SET cumulative = false,
    updated_at = now()
WHERE slug = 'fisico';
