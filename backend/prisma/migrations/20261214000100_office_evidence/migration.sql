CREATE TABLE "MatrimonialOfficeEvidence" (
  id text PRIMARY KEY,
  "profileId" text NOT NULL REFERENCES "Matrimonial"(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK(kind IN ('cnic-front','cnic-back','supporting')),
  mime text NOT NULL,
  content bytea NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "OfficeEvidence_profile" ON "MatrimonialOfficeEvidence" ("profileId");
ALTER TABLE "MatrimonialOfficeEvidence" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "MatrimonialOfficeEvidence" FROM PUBLIC;
