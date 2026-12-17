-- Issuing a saved quotation is an authorized operator action, without a separate
-- approval stage. Keep the stored-line financial checks and all freeze/pointer
-- triggers; historical approval and audit records remain untouched.
CREATE OR REPLACE FUNCTION aia_check_quote_issue() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line_subtotal numeric; line_count integer;
BEGIN
  IF NEW."issuedAt" IS NOT NULL AND (TG_OP = 'INSERT' OR OLD."issuedAt" IS NULL) THEN
    SELECT coalesce(sum("lineTotal"), 0), count(*) INTO line_subtotal, line_count FROM "QuotationItem" WHERE "versionId" = NEW."id";
    IF line_count = 0 OR line_subtotal <> NEW."subtotal" OR NEW."tax" <> round((NEW."subtotal" - NEW."discount") * NEW."taxPercent" / 100, 2) THEN
      RAISE EXCEPTION 'Issued totals must match stored line items and the financial policy';
    END IF;
  END IF;
  RETURN NEW;
END $$;
