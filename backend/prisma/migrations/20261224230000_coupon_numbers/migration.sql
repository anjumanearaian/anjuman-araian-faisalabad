-- GOV-03/05/09: one numbered coupon for one customer, used once. Additive only: one new table and its guard; no existing table or row changes.
-- Rollback: DROP TABLE "CouponTicket"; DROP FUNCTION coupon_ticket_guard(); the coupons of the directory work without them.
CREATE TABLE IF NOT EXISTS "CouponTicket" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "couponId" TEXT NOT NULL REFERENCES "BusinessCoupon"("id") ON DELETE CASCADE,
  "number" INTEGER NOT NULL CHECK ("number" > 0),
  "serial" TEXT NOT NULL UNIQUE CHECK ("serial" ~ '^AEA-[A-Z0-9]{6}-[0-9]{4,6}-[A-Z0-9]{4}$'),
  -- m: a member, a: a signed-in account, p: a mobile number that the shop or the office wrote.
  "holderKey" TEXT NOT NULL CHECK ("holderKey" ~ '^[map]:.{4,64}$'),
  "holderName" TEXT NOT NULL CHECK (char_length("holderName") BETWEEN 1 AND 120),
  "givenBy" TEXT NOT NULL CHECK ("givenBy" IN ('self', 'shop', 'office')),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "usedAt" TIMESTAMP(3),
  "usedBy" TEXT,
  "usedAtDesk" TEXT CHECK ("usedAtDesk" IN ('shop', 'office')),
  UNIQUE ("couponId", "number"),
  UNIQUE ("couponId", "holderKey"),
  CHECK (("usedAt" IS NULL) = ("usedAtDesk" IS NULL))
);
-- A used number is closed for ever: the database itself refuses to open, change or delete it.
CREATE OR REPLACE FUNCTION coupon_ticket_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD."usedAt" IS NOT NULL THEN RAISE EXCEPTION 'A used coupon number cannot be changed or deleted'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS coupon_ticket_guard ON "CouponTicket";
CREATE TRIGGER coupon_ticket_guard BEFORE UPDATE OR DELETE ON "CouponTicket" FOR EACH ROW EXECUTE FUNCTION coupon_ticket_guard();
ALTER TABLE "CouponTicket" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON "CouponTicket" FROM anon, authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
    GRANT SELECT ON "CouponTicket" TO aea_backup;
    DROP POLICY IF EXISTS aea_backup_read_only ON "CouponTicket";
    CREATE POLICY aea_backup_read_only ON "CouponTicket" FOR SELECT TO aea_backup USING (true);
  END IF;
END $$;
