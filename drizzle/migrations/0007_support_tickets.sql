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
