CREATE TABLE public.games (
  id text PRIMARY KEY,
  name_a text NOT NULL,
  name_b text NOT NULL,
  token_a text NOT NULL,
  token_b text NOT NULL,
  answers_a jsonb,
  answers_b jsonb,
  done_a_at timestamptz,
  done_b_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.games TO service_role;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;