BEGIN;

ALTER TABLE public.load_revision_details
  ADD COLUMN IF NOT EXISTS revision_type varchar(20);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'load_revision_details_revision_type_check'
      AND conrelid = 'public.load_revision_details'::regclass
  ) THEN
    ALTER TABLE public.load_revision_details
      ADD CONSTRAINT load_revision_details_revision_type_check
      CHECK (
        revision_type IS NULL
        OR revision_type IN ('adding', 'withdrawal', 'withdraw_all')
      );
  END IF;
END $$;

COMMIT;
