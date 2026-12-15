CREATE TABLE IF NOT EXISTS public.graduation_study_sessions (
  session_id uuid PRIMARY KEY,
  mode text NOT NULL CHECK (mode IN ('block', 'test')),
  belt_slug text NOT NULL,
  category_id text NULL,
  elapsed_ms integer NOT NULL,
  standard_ms integer NULL,
  total smallint NOT NULL,
  correct smallint NOT NULL,
  result_group smallint NULL CHECK (result_group BETWEEN 1 AND 4),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.graduation_study_answers (
  id bigserial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.graduation_study_sessions (session_id) ON DELETE CASCADE,
  item_id text NOT NULL,
  category_id text NOT NULL,
  item_belt_slug text NOT NULL,
  format text NOT NULL,
  correct boolean NOT NULL,
  response_ms integer NOT NULL,
  position smallint NOT NULL
);

CREATE INDEX IF NOT EXISTS graduation_study_sessions_created_at_idx
  ON public.graduation_study_sessions (created_at);

CREATE INDEX IF NOT EXISTS graduation_study_answers_item_id_idx
  ON public.graduation_study_answers (item_id);

CREATE INDEX IF NOT EXISTS graduation_study_answers_session_id_idx
  ON public.graduation_study_answers (session_id);
