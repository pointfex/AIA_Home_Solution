-- A deleted sales memo or invoice retains its audit trail while its order leaves active totals.
-- Only a dependency-free committed sale may transition to VOIDED; sale snapshots remain immutable.
CREATE OR REPLACE FUNCTION aia1_sale_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE locked boolean; aggregate_id text;
BEGIN
  IF TG_TABLE_NAME = 'Sale' THEN
    IF TG_OP = 'UPDATE' THEN
      IF OLD."state" = 'COMMITTED' AND NEW."state" = 'VOIDED'
         AND (to_jsonb(NEW) - 'state') = (to_jsonb(OLD) - 'state')
         AND EXISTS (SELECT 1 FROM "CommercialDocument" WHERE "saleId" = OLD."id")
         AND NOT EXISTS (
           SELECT 1 FROM "CommercialDocument" c
           JOIN "DocumentVersion" v ON v."id" = c."documentVersionId"
           JOIN "BusinessDocument" d ON d."id" = v."documentId"
           WHERE c."saleId" = OLD."id" AND d."archivedAt" IS NULL
         ) THEN
        RETURN NEW;
      END IF;
    END IF;
    locked := OLD."state" <> 'DRAFT';
  ELSE
    IF TG_OP = 'INSERT' THEN aggregate_id := NEW."saleId";
    ELSE aggregate_id := OLD."saleId"; END IF;
    SELECT "state" <> 'DRAFT' INTO locked FROM "Sale" WHERE "id" = aggregate_id;
    IF TG_OP = 'UPDATE' THEN
      IF NEW."saleId" IS DISTINCT FROM OLD."saleId" THEN
        RAISE EXCEPTION 'Sale items cannot move between aggregates';
      END IF;
    END IF;
  END IF;
  IF locked THEN RAISE EXCEPTION 'Committed sale snapshots are immutable'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;

-- Historical payments and deliveries remain attached to the voided sale for audit.
-- Active reports include only COMMITTED sales; new events still require COMMITTED.
CREATE OR REPLACE FUNCTION aia1_financial_consistency() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF EXISTS(SELECT 1 FROM "Sale" s WHERE s."state"='COMMITTED' AND
    (NOT EXISTS(SELECT 1 FROM "SaleItem" i WHERE i."saleId"=s."id") OR
     s."subtotal"<>(SELECT coalesce(sum(i."lineTotal"),0) FROM "SaleItem" i WHERE i."saleId"=s."id")))
  THEN RAISE EXCEPTION 'Committed sale requires exact item snapshots'; END IF;
  IF EXISTS(SELECT 1 FROM "PaymentRecord" p WHERE
     (SELECT coalesce(sum(a."amount"),0) FROM "PaymentAllocation" a WHERE a."paymentId"=p."id")>p."amount" OR
     (SELECT coalesce(sum(r."amount"),0) FROM "RefundRecord" r WHERE r."paymentId"=p."id")>p."amount")
  THEN RAISE EXCEPTION 'Payment allocation or refund exceeds recorded amount'; END IF;
  IF EXISTS(SELECT 1 FROM "PaymentAllocation" a JOIN "Sale" s ON s."id"=a."saleId" JOIN "PaymentRecord" p ON p."id"=a."paymentId"
     WHERE s."state" NOT IN ('COMMITTED','VOIDED') OR p."state"<>'POSTED' OR p."currency"<>s."currency" OR p."demoScope" IS DISTINCT FROM s."demoScope")
  THEN RAISE EXCEPTION 'Allocation requires matching recorded sale and posted payment scope'; END IF;
  IF EXISTS(SELECT 1 FROM "Sale" s WHERE (SELECT coalesce(sum(a."amount"),0) FROM "PaymentAllocation" a WHERE a."saleId"=s."id")>s."total")
  THEN RAISE EXCEPTION 'Sale is overallocated'; END IF;
  IF EXISTS(SELECT 1 FROM "DeliveryItem" d JOIN "DeliveryRecord" r ON r."id"=d."deliveryId" JOIN "SaleItem" i ON i."id"=d."saleItemId"
     JOIN "Sale" s ON s."id"=i."saleId" WHERE i."saleId"<>r."saleId" OR s."state" NOT IN ('COMMITTED','VOIDED'))
  THEN RAISE EXCEPTION 'Delivery item must belong to its recorded sale'; END IF;
  IF EXISTS(SELECT 1 FROM "SaleItem" i WHERE (SELECT coalesce(sum(d."quantity"),0) FROM "DeliveryItem" d WHERE d."saleItemId"=i."id")>i."quantity")
  THEN RAISE EXCEPTION 'Delivery exceeds sale quantity'; END IF;
  IF EXISTS(SELECT 1 FROM "StockMovement" m JOIN "DeliveryItem" d ON d."id"=m."deliveryItemId" JOIN "SaleItem" i ON i."id"=d."saleItemId"
    JOIN "Sale" s ON s."id"=i."saleId" WHERE m."productId" IS DISTINCT FROM i."productId" OR m."quantityDelta"<>-d."quantity" OR m."demoScope" IS DISTINCT FROM s."demoScope")
  THEN RAISE EXCEPTION 'Stock delivery event must match product, scope and exact quantity'; END IF;
  IF EXISTS(SELECT 1 FROM "CommercialDocument" c WHERE
     (c."kind"='RECEIPT' AND NOT EXISTS(SELECT 1 FROM "PaymentAllocation" a JOIN "PaymentRecord" p ON p."id"=a."paymentId" WHERE a."paymentId"=c."paymentId" AND a."saleId"=c."saleId" AND p."state"='POSTED')) OR
     (c."kind"='CHALLAN' AND NOT EXISTS(SELECT 1 FROM "DeliveryRecord" d WHERE d."id"=c."deliveryId" AND d."saleId"=c."saleId")))
  THEN RAISE EXCEPTION 'Receipt/challan requires its actual allocated payment/delivery'; END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION aia1_require_active_sale_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE sale_state "SaleState";
BEGIN
  IF TG_TABLE_NAME = 'PaymentAllocation' THEN
    SELECT "state" INTO sale_state FROM "Sale" WHERE "id" = NEW."saleId" FOR SHARE;
  ELSIF TG_TABLE_NAME = 'DeliveryRecord' THEN
    SELECT "state" INTO sale_state FROM "Sale" WHERE "id" = NEW."saleId" FOR SHARE;
  ELSE
    SELECT "state" INTO sale_state FROM "Sale" WHERE "id" = (SELECT "saleId" FROM "SaleItem" WHERE "id" = NEW."saleItemId") FOR SHARE;
  END IF;
  IF sale_state IS DISTINCT FROM 'COMMITTED' THEN
    RAISE EXCEPTION 'New payment and delivery events require an active sale';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER active_payment_allocation BEFORE INSERT ON "PaymentAllocation" FOR EACH ROW EXECUTE FUNCTION aia1_require_active_sale_event();
CREATE TRIGGER active_delivery_record BEFORE INSERT ON "DeliveryRecord" FOR EACH ROW EXECUTE FUNCTION aia1_require_active_sale_event();
CREATE TRIGGER active_delivery_item BEFORE INSERT ON "DeliveryItem" FOR EACH ROW EXECUTE FUNCTION aia1_require_active_sale_event();
