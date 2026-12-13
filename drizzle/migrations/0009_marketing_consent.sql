-- Emails of payers who ticked "send me news and offers" (unticked by default). Kept apart from the games.
CREATE TABLE IF NOT EXISTS public.marketing_consents (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  game_id text,
  unsubscribed_at timestamptz
);
GRANT ALL ON public.marketing_consents TO service_role;
ALTER TABLE public.marketing_consents ENABLE ROW LEVEL SECURITY;
