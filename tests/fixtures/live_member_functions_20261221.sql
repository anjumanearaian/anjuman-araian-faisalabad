CREATE OR REPLACE FUNCTION public.assign_member_form_no()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW."formNo" IS NULL OR btrim(NEW."formNo") = '' THEN
    NEW."formNo" := 'AAF-F-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('public.member_form_no_seq')::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.audit_member_insert_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  INSERT INTO "MemberAuditLog"("memberId", "action", "beforeData", "afterData")
  VALUES (
    NEW."id",
    CASE WHEN TG_OP = 'INSERT' THEN 'created' ELSE 'updated' END,
    CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END,
    to_jsonb(NEW)
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.require_approved_payment_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

  -- Business Directory uses "received" as an admin/accounts visual check only.
  -- Final finance clearance is "verified" (or "recorded"). Membership and
  -- matrimonial keep the stricter historical rule where "received" is cleared.
  IF TG_TABLE_NAME = 'Business' THEN
    guarded_new := new_status IN ('verified','recorded');
    guarded_old := old_status IN ('verified','recorded');
  ELSE
    guarded_new := new_status IN ('received','verified','recorded');
    guarded_old := old_status IN ('received','verified','recorded');
  END IF;

  IF guarded_new AND NOT guarded_old THEN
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
$function$;

CREATE OR REPLACE FUNCTION public.sync_member_payment_status_to_membership_draft()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new."authUserId" is not null and new."paymentStatus" is distinct from old."paymentStatus" then
    update "FormDraft"
      set "paymentStatus" = new."paymentStatus",
          "updatedAt" = current_timestamp
    where "authUserId" = new."authUserId"
      and "formType" = 'membership';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_protected_record_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION 'Protected record cannot be physically deleted. Archive/void it instead.';
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_membership_payment_resubmission()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  existing_row RECORD;
  fee_amount double precision;
  fee_currency text;
  fee_category text;
  source_key text;
BEGIN
  IF NEW."paymentProofUrl" IS NOT DISTINCT FROM OLD."paymentProofUrl" THEN
    RETURN NEW;
  END IF;

  IF NEW."paymentProofUrl" IS NULL OR length(trim(NEW."paymentProofUrl")) = 0 THEN
    RETURN NEW;
  END IF;

  SELECT *
  INTO existing_row
  FROM "PaymentSubmission"
  WHERE "sourceType" = 'membership'
    AND "sourceRecordId" = NEW."id"
  ORDER BY "createdAt" DESC
  LIMIT 1;

  IF FOUND AND lower(coalesce(existing_row."status", '')) = 'approved' THEN
    RAISE EXCEPTION 'This membership payment is already Finance Verified and locked.';
  END IF;

  IF lower(coalesce(NEW."membershipType", 'ordinary')) IN ('life','lifetime') THEN
    fee_amount := 3000; fee_currency := 'PKR'; fee_category := 'Life Membership Fee';
  ELSIF lower(coalesce(NEW."membershipType", 'ordinary')) = 'patron' THEN
    fee_amount := 25000; fee_currency := 'PKR'; fee_category := 'Patron Membership Fee';
  ELSIF lower(coalesce(NEW."membershipType", 'ordinary')) = 'overseas' THEN
    fee_amount := 100; fee_currency := 'USD'; fee_category := 'Overseas Membership Fee';
  ELSE
    fee_amount := 1000; fee_currency := 'PKR'; fee_category := 'Annual Membership Fee';
  END IF;

  source_key := 'membership-registration:' || NEW."id";

  IF FOUND THEN
    UPDATE "PaymentSubmission"
    SET "sourceKey" = source_key,
        "memberId" = NEW."id",
        "payerName" = NEW."fullName",
        "category" = fee_category,
        "amount" = fee_amount,
        "currency" = fee_currency,
        "proofUrl" = NEW."paymentProofUrl",
        "supportingDocuments" = COALESCE(NEW."additionalPhotos", '[]'),
        "status" = 'pending',
        "reviewedByAdminId" = NULL,
        "reviewedByName" = NULL,
        "reviewedByRole" = NULL,
        "reviewedAt" = NULL,
        "reviewNote" = NULL,
        "cashBookNo" = NULL,
        "financeTransactionId" = NULL,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "id" = existing_row."id";

    INSERT INTO "PaymentSubmissionAuditLog"
      ("submissionId","action","actorName","actorRole","beforeData","afterData")
    VALUES
      (
        existing_row."id",
        'resubmitted_after_rejection',
        NEW."fullName",
        'applicant',
        to_jsonb(existing_row),
        jsonb_build_object('proofUrl', NEW."paymentProofUrl", 'status', 'pending', 'source', 'membership')
      );
  ELSE
    INSERT INTO "PaymentSubmission" (
      "sourceType","sourceRecordId","sourceKey","memberId","payerName","senderName",
      "category","amount","currency","proofUrl","supportingDocuments","description","status"
    ) VALUES (
      'membership', NEW."id", source_key, NEW."id", NEW."fullName", NEW."fullName",
      fee_category, fee_amount, fee_currency, NEW."paymentProofUrl",
      COALESCE(NEW."additionalPhotos", '[]'),
      'Membership payment proof submitted; finance verification required before ledger posting.',
      'pending'
    );
  END IF;

  UPDATE "Member"
  SET "paymentStatus" = 'pending'
  WHERE "id" = NEW."id" AND "paymentStatus" IS DISTINCT FROM 'pending';

  IF NEW."authUserId" IS NOT NULL THEN
    UPDATE "FormDraft"
    SET "paymentStatus" = 'pending', "updatedAt" = CURRENT_TIMESTAMP
    WHERE "authUserId" = NEW."authUserId" AND "formType" = 'membership';
  END IF;

  RETURN NEW;
END;
$function$;
