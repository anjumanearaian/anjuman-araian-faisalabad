-- GOV-01/03/04/05/09/11 | AEA-068-SUPERADMIN-SUBMITTED-01
-- Reviewed additive replacement of the previous trigger function; no data updates.
-- Keep the Pending historical path; only Super Admin may individually classify an
-- orphan Submitted record with genuine old-payment evidence and no linked online payment.

CREATE OR REPLACE FUNCTION require_approved_payment_submission() RETURNS trigger AS $$
DECLARE
  expected_source_type TEXT;
  source_id TEXT;
  has_approved BOOLEAN;
  new_status TEXT;
  old_status TEXT;
  guarded_new BOOLEAN;
  guarded_old BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'Member' THEN
    expected_source_type := 'membership';
  ELSIF TG_TABLE_NAME = 'Business' THEN
    expected_source_type := 'business';
  ELSIF TG_TABLE_NAME = 'Matrimonial' THEN
    expected_source_type := 'matrimonial';
  ELSE
    RETURN NEW;
  END IF;

  source_id := NEW."id";
  new_status := lower(coalesce(NEW."paymentStatus", 'pending'));
  old_status := lower(coalesce(OLD."paymentStatus", 'pending'));

  IF TG_TABLE_NAME = 'Business' THEN
    guarded_new := new_status IN ('verified','recorded');
    guarded_old := old_status IN ('verified','recorded');
  ELSE
    guarded_new := new_status IN ('received','verified','recorded');
    guarded_old := old_status IN ('received','verified','recorded');
  END IF;

  -- A fresh audit event and a still-authorized admin are required. No public
  -- or ordinary member role can create this audit event through the API.
  IF TG_TABLE_NAME = 'Member' AND new_status = 'recorded' AND old_status <> 'recorded' THEN
    -- AEA-068-SUPERADMIN-SUBMITTED-01
    IF old_status IN ('pending','submitted') AND OLD.status = 'approved' AND NOT OLD."isArchived" AND length(trim(coalesce(OLD."paymentProofUrl",'')))=0 AND EXISTS (
      SELECT 1 FROM "MemberAuditLog" a JOIN "Admin" adm ON adm."id" = a."actorAdminId"
      WHERE a."memberId" = source_id AND a."action" = 'historical_payment_recorded'
        AND a."actorRole" IN ('admin','super_admin') AND adm."role" = a."actorRole"
        AND (old_status = 'pending' OR a."actorRole" = 'super_admin')
        AND length(trim(coalesce(a."reason",''))) >= 5
        AND a.xmin = pg_current_xact_id()::xid
    ) AND NOT EXISTS (
      SELECT 1 FROM "PaymentSubmission" WHERE "sourceType"='membership'
        AND "sourceRecordId"=source_id AND (old_status = 'submitted' OR "status" IN ('pending','approved'))
    ) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Use the authorized historical membership payment action.';
  END IF;
  IF guarded_new AND (NOT guarded_old OR (TG_TABLE_NAME = 'Member' AND old_status = 'recorded' AND new_status <> 'recorded')) THEN
    SELECT EXISTS (
      SELECT 1 FROM "PaymentSubmission"
      WHERE "sourceType" = expected_source_type
        AND "sourceRecordId" = source_id
        AND "status" = 'approved'
    ) INTO has_approved;

    IF NOT has_approved THEN
      RAISE EXCEPTION 'Final payment verification requires Finance approval of the payment proof.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path TO public, pg_temp;
