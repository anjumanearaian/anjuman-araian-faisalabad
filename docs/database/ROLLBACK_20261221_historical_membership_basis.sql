-- Targeted rollback for 20261221170000_historical_membership_basis.
-- Step 1 (preferred, preserves all accepted data): disable only the guards, then roll back the
-- application release. Historical decisions and audit history stay in place.
BEGIN;
DROP TRIGGER IF EXISTS "trg_member_historical_basis_guard" ON "Member";
DROP TRIGGER IF EXISTS "trg_member_historical_basis_insert_guard" ON "Member";
DROP FUNCTION IF EXISTS guard_historical_membership_basis();
DROP FUNCTION IF EXISTS guard_historical_membership_insert();
COMMIT;
-- Step 2 (only with separate owner approval and only if NO member has membershipBasis='historical'
-- and the HistoricalMembership table is empty; otherwise keep the data):
-- DROP TABLE "HistoricalMembership";
-- ALTER TABLE "Member" DROP CONSTRAINT IF EXISTS "Member_membershipBasis_check";
-- DROP INDEX IF EXISTS "Member_membershipBasis_idx";
-- ALTER TABLE "Member" DROP COLUMN IF EXISTS "membershipBasis";
