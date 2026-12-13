CREATE TABLE "MatrimonialCaseReview" (
  id bigserial PRIMARY KEY,
  "profileId" text NOT NULL REFERENCES "Matrimonial"(id) ON DELETE RESTRICT,
  "actorId" text NOT NULL,
  "nextDate" date,
  "nextStep" text NOT NULL,
  outcome text NOT NULL,
  evidence text NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "MatrimonialCaseReview_history" ON "MatrimonialCaseReview" ("profileId",id DESC);
ALTER TABLE "MatrimonialCaseReview" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "MatrimonialCaseReview" FROM PUBLIC;
