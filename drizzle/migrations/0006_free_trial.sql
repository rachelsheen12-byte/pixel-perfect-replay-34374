-- Free first stage (5 questions + summary), then a paid upgrade for both players.
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS trial_answers_a jsonb;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS trial_answers_b jsonb;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS trial_a_at timestamptz;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS trial_b_at timestamptz;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS checkout_at timestamptz;
CREATE INDEX IF NOT EXISTS games_checkout_email ON public.games (buyer_email, checkout_at DESC) WHERE paid = false;
