CREATE TABLE "HomepageSegment" (
  "id" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "draft" JSONB NOT NULL,
  "published" JSONB,
  CONSTRAINT "HomepageSegment_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "HomepageSegment" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "HomepageSegment" FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE "HomepageSegment" FROM %I', role_name);
    END IF;
  END LOOP;
END $$;
