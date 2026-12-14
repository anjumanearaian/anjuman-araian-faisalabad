-- GOV-05/09/11. Additive privilege hardening for existing office migration objects.
-- Apply only in the same reviewed transaction/release as the three prerequisites.
-- No production data modifications. Do not modify global/default ACLs.
DO $$
DECLARE
  tbl text;
  role_name text;
  seq_name text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['FamilyIntroEvent','MatrimonialOfficeEvidence','MatrimonialCaseReview'] LOOP
    IF to_regclass(format('public.%I',tbl)) IS NULL THEN
      RAISE EXCEPTION 'Required office table missing: %',tbl;
    END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tbl);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC',tbl);
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
        EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM %I',tbl,role_name);
      END IF;
    END LOOP;
    IF tbl IN ('FamilyIntroEvent','MatrimonialCaseReview') THEN
      seq_name:=pg_get_serial_sequence(format('public.%I',tbl),'id');
      IF seq_name IS NULL THEN RAISE EXCEPTION 'Required office sequence missing: %',tbl; END IF;
      EXECUTE format('REVOKE ALL PRIVILEGES ON SEQUENCE %s FROM PUBLIC',seq_name);
      FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
          EXECUTE format('REVOKE ALL PRIVILEGES ON SEQUENCE %s FROM %I',seq_name,role_name);
        END IF;
      END LOOP;
    END IF;
  END LOOP;
END $$;
