-- AEA-068 Historical Membership Basis | Issue #68 | Master Policy PR #117 (HM-01..HM-07)
-- GOV-01/02/03/05/09/11/12/14/15/16 (proposed). Additive and idempotent.
-- * No row updates. No change to any finance function, trigger, payment field or ledger.
-- * Historical recognition uses its own field ("membershipBasis") and evidence table,
--   never "paymentStatus" (policy section 4, HM-02).
-- Rollback: see docs/database/ROLLBACK_20261221_historical_membership_basis.sql

ALTER TABLE "Member" ADD COLUMN IF NOT EXISTS "membershipBasis" TEXT NOT NULL DEFAULT 'standard';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Member_membershipBasis_check') THEN
    ALTER TABLE "Member" ADD CONSTRAINT "Member_membershipBasis_check" CHECK ("membershipBasis" IN ('standard','historical'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "Member_membershipBasis_idx" ON "Member"("membershipBasis");

-- Protected provenance and review record; one per canonical member (no Member data duplicated).
CREATE TABLE IF NOT EXISTS "HistoricalMembership" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "memberId" TEXT NOT NULL UNIQUE REFERENCES "Member"("id") ON DELETE RESTRICT,
  "sourceType" TEXT NOT NULL CHECK ("sourceType" IN ('original_register','csv_import','membership_card','minutes_decision','office_attestation')),
  "sourceReference" TEXT NOT NULL CHECK (length(btrim("sourceReference")) >= 3),
  "originalAdmissionDate" TEXT CHECK ("originalAdmissionDate" IS NULL OR "originalAdmissionDate" ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'),
  "reviewState" TEXT NOT NULL DEFAULT 'pending_review' CHECK ("reviewState" IN ('pending_review','approved','returned')),
  "decisionReason" TEXT,
  "reviewedByAdminId" TEXT,
  "reviewedByName" TEXT,
  "reviewedAt" TIMESTAMP,
  "createdByAdminId" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "HistoricalMembership_reviewState_idx" ON "HistoricalMembership"("reviewState");

-- Server-only table: no Supabase Data API access (same rule as 20260927_supabase_data_api_server_only).
ALTER TABLE "HistoricalMembership" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON "HistoricalMembership" FROM anon'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON "HistoricalMembership" FROM authenticated'; END IF;
END $$;

-- Database anti-bypass guard: a member may become 'historical' only through an approved
-- review by a CURRENT Super Admin, audited in the same transaction. Suspended, expired,
-- deceased, inactive and archived members are never restored by this path (HM-05).
-- Removing the historical basis also needs a same-transaction Super Admin audit event.
CREATE OR REPLACE FUNCTION guard_historical_membership_basis() RETURNS trigger AS $$
BEGIN
  IF NEW."membershipBasis" IS NOT DISTINCT FROM OLD."membershipBasis" THEN
    RETURN NEW;
  END IF;
  IF NEW."membershipBasis" = 'historical' THEN
    IF OLD."isArchived" OR NEW."isArchived" OR OLD.status NOT IN ('pending','rejected','approved') OR NEW.status <> 'approved'
       OR NEW."memberNo" IS DISTINCT FROM OLD."memberNo" OR NEW.cnic IS DISTINCT FROM OLD.cnic
       OR NEW."membershipType" IS DISTINCT FROM OLD."membershipType"
       OR NEW."paymentStatus" IS DISTINCT FROM OLD."paymentStatus"
       OR NEW."paymentProofUrl" IS DISTINCT FROM OLD."paymentProofUrl" THEN
      RAISE EXCEPTION 'AEA-068-HISTORICAL-BASIS: transition not permitted for this membership state.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM "HistoricalMembership" h WHERE h."memberId" = NEW.id AND h."reviewState" = 'approved'
    ) OR NOT EXISTS (
      SELECT 1 FROM "MemberAuditLog" e JOIN "Admin" adm ON adm.id = e."actorAdminId" AND adm.role = 'super_admin'
      WHERE e."memberId" = NEW.id AND e.action = 'historical_membership_approved' AND e."actorRole" = 'super_admin'
        AND e.xmin = pg_current_xact_id()::xid AND length(btrim(coalesce(e.reason,''))) >= 10
    ) THEN
      RAISE EXCEPTION 'AEA-068-HISTORICAL-BASIS: Super Admin historical review required.';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "MemberAuditLog" e JOIN "Admin" adm ON adm.id = e."actorAdminId" AND adm.role = 'super_admin'
    WHERE e."memberId" = NEW.id AND e.action = 'historical_membership_withdrawn'
      AND e.xmin = pg_current_xact_id()::xid AND length(btrim(coalesce(e.reason,''))) >= 10
  ) THEN
    RAISE EXCEPTION 'AEA-068-HISTORICAL-BASIS: Super Admin review required to withdraw historical basis.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path TO public, pg_temp;

DROP TRIGGER IF EXISTS "trg_member_historical_basis_guard" ON "Member";
CREATE TRIGGER "trg_member_historical_basis_guard"
BEFORE UPDATE OF "membershipBasis" ON "Member"
FOR EACH ROW EXECUTE FUNCTION guard_historical_membership_basis();

-- New records cannot be inserted directly as historical; they are created as standard and
-- recognized through the same audited review inside the creating transaction.
CREATE OR REPLACE FUNCTION guard_historical_membership_insert() RETURNS trigger AS $$
BEGIN
  IF NEW."membershipBasis" = 'historical' THEN
    RAISE EXCEPTION 'AEA-068-HISTORICAL-BASIS: create as standard, then approve the historical review.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path TO public, pg_temp;

DROP TRIGGER IF EXISTS "trg_member_historical_basis_insert_guard" ON "Member";
CREATE TRIGGER "trg_member_historical_basis_insert_guard"
BEFORE INSERT ON "Member"
FOR EACH ROW EXECUTE FUNCTION guard_historical_membership_insert();
