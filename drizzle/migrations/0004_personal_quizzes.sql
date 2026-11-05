CREATE TABLE public.quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  answers jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.quizzes TO authenticated;
GRANT ALL ON public.quizzes TO service_role;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads own quiz" ON public.quizzes FOR SELECT TO authenticated USING (auth.uid() = owner_id);

CREATE TABLE public.quiz_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  responder_name text NOT NULL,
  answers jsonb NOT NULL,
  score int NOT NULL,
  summary jsonb,
  seen boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.quiz_responses (owner_id, created_at DESC);
GRANT SELECT, UPDATE ON public.quiz_responses TO authenticated;
GRANT ALL ON public.quiz_responses TO service_role;
ALTER TABLE public.quiz_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads own responses" ON public.quiz_responses FOR SELECT TO authenticated USING (auth.uid() = owner_id);
CREATE POLICY "owner marks own responses" ON public.quiz_responses FOR UPDATE TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
ALTER PUBLICATION supabase_realtime ADD TABLE public.quiz_responses;