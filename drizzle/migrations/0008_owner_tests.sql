-- The owner's own test games, kept in the database so every device of hers (phone, computer) leaves them out of /admin.
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS owner_test boolean NOT NULL DEFAULT false;
