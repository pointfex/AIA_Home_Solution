-- Defense-in-depth RLS and privilege revocation for internal, health, MFA, and workflow tables.
ALTER TABLE "DatabaseHealthCheck" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t text;
  r text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'DatabaseHealthCheck',
    'TwoFactor',
    'InternalTask',
    'CareerApplication',
    'SaleReturn',
    'SaleReturnItem',
    'CreditNote'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC', t);
      FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
          EXECUTE format('REVOKE ALL ON TABLE %I FROM %I', t, r);
        END IF;
      END LOOP;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'aia_next_number'
  ) THEN
    REVOKE ALL ON FUNCTION aia_next_number(text, text) FROM PUBLIC;
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON FUNCTION aia_next_number(text, text) FROM %I', r);
      END IF;
    END LOOP;
  END IF;
END $$;
