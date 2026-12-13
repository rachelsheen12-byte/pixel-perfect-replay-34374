-- Run once in a new Supabase project: Dashboard → SQL Editor → New query → paste → Run.
-- Creates every table the app needs (same as drizzle/migrations, in order).

-- 0000_migration.sql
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

-- 0001_add_game_summaries.sql
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS summary_a jsonb, ADD COLUMN IF NOT EXISTS summary_b jsonb;

-- 0002_game_payments.sql
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS paid boolean NOT NULL DEFAULT true;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS buyer_phone text;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS buyer_name text;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS paid_at timestamptz;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS grow_transaction_id text UNIQUE;
ALTER TABLE public.games ALTER COLUMN paid SET DEFAULT false;

-- 0003_add_game_feedback.sql
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS feedback_a jsonb, ADD COLUMN IF NOT EXISTS feedback_b jsonb;

-- 0004_personal_quizzes.sql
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

-- 0005_game_buyer_email.sql
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS buyer_email text;
CREATE INDEX IF NOT EXISTS games_unpaid_email ON public.games (buyer_email, created_at DESC) WHERE paid = false;

-- 0006_free_trial.sql
-- Free first stage (5 questions + summary), then a paid upgrade for both players.
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS trial_answers_a jsonb;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS trial_answers_b jsonb;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS trial_a_at timestamptz;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS trial_b_at timestamptz;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS checkout_at timestamptz;
CREATE INDEX IF NOT EXISTS games_checkout_email ON public.games (buyer_email, checkout_at DESC) WHERE paid = false;

-- 0007_support_tickets.sql
-- Support bot: requests the bot passes on to the owner (payment problems, bugs, refunds).
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL,
  contact text NOT NULL,
  game_id text,
  messages jsonb NOT NULL,
  status text NOT NULL DEFAULT 'open'
);
GRANT ALL ON public.support_tickets TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- 0008_owner_tests.sql
-- The owner's own test games, kept in the database so every device of hers (phone, computer) leaves them out of /admin.
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS owner_test boolean NOT NULL DEFAULT false;

-- 0009_marketing_consent.sql
-- Emails of payers who ticked "send me news and offers" (unticked by default). Kept apart from the games.
CREATE TABLE IF NOT EXISTS public.marketing_consents (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  game_id text,
  unsubscribed_at timestamptz
);
GRANT ALL ON public.marketing_consents TO service_role;
ALTER TABLE public.marketing_consents ENABLE ROW LEVEL SECURITY;
