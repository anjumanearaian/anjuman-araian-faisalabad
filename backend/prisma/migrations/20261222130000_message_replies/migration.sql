-- GOV-03/09/14: conversation thread for contact messages. Additive only: a new table; no existing
-- table or row changes. Admin replies are emailed to the sender; the sender answers through a signed
-- link and the answer is stored in the same thread. A reply can also go by WhatsApp (opened on the admin's
-- device with the text ready); it is saved the same way, and a reply received on WhatsApp can be logged. Same protection pattern as other public tables.
CREATE TABLE IF NOT EXISTS "MessageReply" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "messageId" TEXT NOT NULL REFERENCES "Message"("id") ON DELETE CASCADE,
  "direction" TEXT NOT NULL CHECK ("direction" IN ('admin', 'sender')),
  "body" TEXT NOT NULL CHECK (char_length("body") BETWEEN 1 AND 5000),
  "authorAdminId" TEXT,
  "authorName" TEXT,
  "channel" TEXT NOT NULL DEFAULT 'email' CHECK ("channel" IN ('email', 'whatsapp', 'website')),
  "emailSent" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "MessageReply_messageId_createdAt_idx" ON "MessageReply" ("messageId", "createdAt");
ALTER TABLE "MessageReply" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "MessageReply" FROM anon, authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
    EXECUTE 'GRANT SELECT ON "MessageReply" TO aea_backup';
    EXECUTE 'DROP POLICY IF EXISTS aea_backup_read_only ON "MessageReply"';
    EXECUTE 'CREATE POLICY aea_backup_read_only ON "MessageReply" FOR SELECT TO aea_backup USING (true)';
  END IF;
END $$;
