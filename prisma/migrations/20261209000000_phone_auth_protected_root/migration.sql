ALTER TABLE "User"
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "isProtectedRoot" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD CONSTRAINT "User_phone_normalized" CHECK ("phone" ~ '^\+[1-9][0-9]{7,14}$');
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
ALTER TABLE "StaffInvitation" ADD COLUMN "phone" TEXT;

WITH exempt_users AS (
  SELECT u.id FROM "User" u
  WHERE NOT EXISTS (
    SELECT 1 FROM "RoleAssignment" a JOIN "Role" r ON r.id = a."roleId"
    WHERE a."userId" = u.id AND r.kind IN ('SUPER_ADMIN', 'ADMIN')
  )
), unverify_factors AS (
  UPDATE "TwoFactor" SET verified = FALSE
  WHERE verified AND "userId" IN (SELECT id FROM exempt_users)
)
UPDATE "User" SET "twoFactorEnabled" = FALSE
WHERE "twoFactorEnabled" AND id IN (SELECT id FROM exempt_users);

UPDATE "User" u SET "isProtectedRoot" = TRUE
WHERE EXISTS (
  SELECT 1 FROM "RoleAssignment" a JOIN "Role" r ON r.id = a."roleId"
  WHERE a."userId" = u.id AND r.kind = 'SUPER_ADMIN'
);

CREATE FUNCTION aia_guard_protected_user() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD."isProtectedRoot" THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Protected Super Admin cannot be deleted';
    END IF;
    IF NOT NEW."isProtectedRoot" OR
       (NEW."disabledAt" IS NOT NULL AND NEW."disabledAt" IS DISTINCT FROM OLD."disabledAt") THEN
      RAISE EXCEPTION 'Protected Super Admin cannot be deactivated or unprotected';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER aia_protected_user BEFORE UPDATE OR DELETE ON "User"
FOR EACH ROW EXECUTE FUNCTION aia_guard_protected_user();

-- User roles live in RoleAssignment, so protect both the assignment and its kind.
CREATE FUNCTION aia_guard_root_assignment() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND EXISTS (
    SELECT 1 FROM public."User" WHERE id = OLD."userId" AND "isProtectedRoot"
  ) THEN
    RAISE EXCEPTION 'Protected Super Admin role cannot be changed';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF EXISTS (SELECT 1 FROM public."User" WHERE id = NEW."userId" AND "isProtectedRoot") THEN
    RAISE EXCEPTION 'Protected Super Admin role cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER aia_protected_assignment BEFORE INSERT OR UPDATE OR DELETE ON "RoleAssignment"
FOR EACH ROW EXECUTE FUNCTION aia_guard_root_assignment();

CREATE FUNCTION aia_guard_root_role() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD.kind = 'SUPER_ADMIN' AND NEW.kind <> OLD.kind AND EXISTS (
    SELECT 1 FROM public."RoleAssignment" a JOIN public."User" u ON u.id = a."userId"
    WHERE a."roleId" = OLD.id AND u."isProtectedRoot"
  ) THEN
    RAISE EXCEPTION 'Protected Super Admin role cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER aia_protected_role BEFORE UPDATE OF kind ON "Role"
FOR EACH ROW EXECUTE FUNCTION aia_guard_root_role();
