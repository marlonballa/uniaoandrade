ALTER TABLE public.graduation_items
  ADD COLUMN IF NOT EXISTS extra_video_ids text[] NOT NULL DEFAULT '{}';
