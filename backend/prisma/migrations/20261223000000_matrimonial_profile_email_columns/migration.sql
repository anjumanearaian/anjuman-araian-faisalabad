-- GOV-03/11: these two columns exist in production but were never recorded in a migration,
-- so a database built from this repository could not save candidate references.
-- Additive and safe to repeat; no effect where the columns already exist.
ALTER TABLE "Matrimonial" ADD COLUMN IF NOT EXISTS "email" TEXT;
ALTER TABLE "Matrimonial" ADD COLUMN IF NOT EXISTS "lastProfileEmailAt" TIMESTAMP;
