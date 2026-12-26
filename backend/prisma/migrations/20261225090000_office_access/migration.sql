-- GOV-01/05/09: what each office account may open, whether it is switched on, and when it was signed out everywhere.
-- Additive: one new table, plus the row protection and fixed search path that the security check asked for. No existing row changes.
-- An account without a row keeps exactly the rights of its role. Rollback: DROP TABLE "OfficeAccess" together with the release before this one.
CREATE TABLE IF NOT EXISTS "OfficeAccess" (
  "adminId" TEXT PRIMARY KEY REFERENCES "Admin"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL DEFAULT '' CHECK (char_length("name") <= 100),
  -- NULL: everything the role allows. An object: only the named parts, each "see" or "work".
  "access" JSONB CHECK ("access" IS NULL OR jsonb_typeof("access") = 'object'),
  "active" BOOLEAN NOT NULL DEFAULT true,
  -- Sign-ins made before this time no longer count.
  "signedOutAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "OfficeAccess" ENABLE ROW LEVEL SECURITY;
DO $$ DECLARE t TEXT; f RECORD; BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON "OfficeAccess" FROM anon, authenticated; END IF;
  FOREACH t IN ARRAY ARRAY['OfficeAccess', 'FinanceCustodian', 'FinanceInternalTransfer'] LOOP
    CONTINUE WHEN to_regclass(format('public.%I', t)) IS NULL;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
      EXECUTE format('GRANT SELECT ON public.%I TO aea_backup', t);
      IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'aea_backup_read_only') THEN
        EXECUTE format('CREATE POLICY aea_backup_read_only ON public.%I FOR SELECT TO aea_backup USING (true)', t);
      END IF;
    END IF;
  END LOOP;
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('sync_membership_payment_resubmission', 'guard_finance_internal_transfer_confirmation') LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', f.sig);
  END LOOP;
END $$;
