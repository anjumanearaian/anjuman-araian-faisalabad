ALTER TABLE "MatrimonialMatchRequest" ADD COLUMN "privateIntro" boolean NOT NULL DEFAULT false;
CREATE TABLE "FamilyIntroEvent" (
  id bigserial PRIMARY KEY,
  "requestId" text NOT NULL REFERENCES "MatrimonialMatchRequest"(id) ON DELETE RESTRICT,
  "actorId" text NOT NULL,
  action text NOT NULL,
  payload text NOT NULL DEFAULT '',
  stamp timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "FamilyIntroEvent_request" ON "FamilyIntroEvent" ("requestId",id);
ALTER TABLE "FamilyIntroEvent" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "FamilyIntroEvent" FROM PUBLIC;
