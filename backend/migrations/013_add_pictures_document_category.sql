DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'documents_category_check'
      AND conrelid = 'documents'::regclass
  ) THEN
    ALTER TABLE documents
      ADD CONSTRAINT documents_category_check
      CHECK (category IN ('Contract', 'Blueprint', 'Permit', 'Pictures', 'Report', 'Other'));
  END IF;
END $$;
