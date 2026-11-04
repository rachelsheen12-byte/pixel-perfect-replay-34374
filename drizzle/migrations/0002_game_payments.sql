ALTER TABLE public.games ADD COLUMN IF NOT EXISTS paid boolean NOT NULL DEFAULT true;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS buyer_phone text;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS buyer_name text;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS paid_at timestamptz;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS grow_transaction_id text UNIQUE;
ALTER TABLE public.games ALTER COLUMN paid SET DEFAULT false;