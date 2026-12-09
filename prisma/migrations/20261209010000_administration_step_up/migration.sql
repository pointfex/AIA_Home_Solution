ALTER TABLE "User"
  ADD COLUMN "suspendedAt" TIMESTAMP(3),
  ADD CONSTRAINT "User_suspension_requires_disabled_account"
    CHECK ("suspendedAt" IS NULL OR "disabledAt" IS NOT NULL);

ALTER TABLE "TwoFactor" ADD COLUMN "lastAdministrationStep" BIGINT;

CREATE OR REPLACE FUNCTION aia_guard_protected_user() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD."isProtectedRoot" THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Protected Super Admin cannot be deleted';
    END IF;
    IF NOT NEW."isProtectedRoot"
       OR NEW."suspendedAt" IS DISTINCT FROM OLD."suspendedAt"
       OR (NEW."disabledAt" IS NOT NULL AND NEW."disabledAt" IS DISTINCT FROM OLD."disabledAt") THEN
      RAISE EXCEPTION 'Protected Super Admin cannot be suspended, deactivated or unprotected';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
