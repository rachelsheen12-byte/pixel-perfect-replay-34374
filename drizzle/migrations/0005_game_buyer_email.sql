ALTER TABLE public.games ADD COLUMN IF NOT EXISTS buyer_email text;
CREATE INDEX IF NOT EXISTS games_unpaid_email ON public.games (buyer_email, created_at DESC) WHERE paid = false;
