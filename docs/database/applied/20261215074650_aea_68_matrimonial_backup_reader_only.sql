-- #68 GOV-01/05/09. Restricted backup reader on three named tables only.
SET LOCAL lock_timeout='3s';
GRANT SELECT ON TABLE public."FamilyIntroEvent" TO aea_backup;
CREATE POLICY aea_backup_read_only ON public."FamilyIntroEvent" FOR SELECT TO aea_backup USING (true);
GRANT SELECT ON TABLE public."MatrimonialOfficeEvidence" TO aea_backup;
CREATE POLICY aea_backup_read_only ON public."MatrimonialOfficeEvidence" FOR SELECT TO aea_backup USING (true);
GRANT SELECT ON TABLE public."MatrimonialCaseReview" TO aea_backup;
CREATE POLICY aea_backup_read_only ON public."MatrimonialCaseReview" FOR SELECT TO aea_backup USING (true);
