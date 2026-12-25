-- GOV-03/05/09: "How did you hear about us" totals, and boy or girl for each child of a member.
-- Additive only: one more allowed kind in the anonymous daily totals and one empty column. No existing row is changed.
-- Rollback: leave both in place; the older website ignores them.
ALTER TABLE "SiteVisitDaily" DROP CONSTRAINT IF EXISTS "SiteVisitDaily_kind_check",
  ADD CONSTRAINT "SiteVisitDaily_kind_check" CHECK ("kind" IN ('total', 'page', 'source', 'country', 'device', 'heard'));
ALTER TABLE "MemberChild" ADD COLUMN IF NOT EXISTS "gender" TEXT;
-- Already there on the live database; this only helps a new or a test database.
ALTER TABLE "Member" ADD COLUMN IF NOT EXISTS "customFields" JSONB NOT NULL DEFAULT '{}'::jsonb;
