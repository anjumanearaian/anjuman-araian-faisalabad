-- GOV-03/12: indexes. The first line records a column that already exists in production. They keep photo permission checks, profile-code (QR) lookups and match alerts quick
-- as the number of files grows. No data is changed and the script is safe to repeat.
ALTER TABLE "Matrimonial" ADD COLUMN IF NOT EXISTS "lastMatchNotificationAt" TIMESTAMP;
CREATE INDEX IF NOT EXISTS "Matrimonial_profile_code_idx" ON "Matrimonial" (upper(substring(replace("id",'-','') from 1 for 8)));
CREATE INDEX IF NOT EXISTS "Matrimonial_photoUrl_idx" ON "Matrimonial" ("photoUrl");
CREATE INDEX IF NOT EXISTS "Matrimonial_gallery_idx" ON "Matrimonial" USING gin (("profileData"->'gallery') jsonb_path_ops);
CREATE INDEX IF NOT EXISTS "MatrimonialAuditLog_uploaded_file_idx" ON "MatrimonialAuditLog" ((details->>'fileId')) WHERE action='private_file_uploaded';
