-- AEA-068 / AEA-BK-02: keep the encrypted backup complete. Read-only access for the restricted
-- backup role to the new HistoricalMembership table, same pattern as every other public table.
-- Applied to production 21 Dec 2026 (Supabase migration "historical_membership_backup_read").
GRANT SELECT ON "HistoricalMembership" TO aea_backup;
DROP POLICY IF EXISTS aea_backup_read_only ON "HistoricalMembership";
CREATE POLICY aea_backup_read_only ON "HistoricalMembership" FOR SELECT TO aea_backup USING (true);
