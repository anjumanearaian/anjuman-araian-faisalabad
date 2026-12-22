// GOV-01/03/09: approved members cannot replace documents or identity details without office approval.
const assert = require("node:assert/strict"), fs = require("node:fs");
const r = (p) => fs.readFileSync(p, "utf8");
const mig = r("backend/prisma/migrations/20261222180000_member_change_requests/migration.sql");
assert.ok(!/DROP (TABLE|COLUMN)|TRUNCATE|DELETE FROM|ALTER TABLE "(?!MemberChangeRequest)/i.test(mig), "migration is additive");
assert.match(mig, /ENABLE ROW LEVEL SECURITY/); assert.match(mig, /UNIQUE INDEX[^;]+WHERE "status" = 'pending'/);
const members = r("backend/routes/members.ts");
assert.match(members, /!adminLike && !recordIsOpen\(current\.status\)/, "decided records are locked in the member save");
assert.match(members, /keepsExistingDocuments\(parsePhotos\(current\.additionalPhotos\)/, "supporting documents are add-only");
const policy = r("backend/lib/memberChangePolicy.ts");
assert.match(policy, /\["pending", "rejected"\]\.includes\(status\)/, "only open applications are directly editable");
const api = r("backend/routes/memberChanges.ts");
const review = api.slice(api.indexOf('router.patch("/:id/review"'));
assert.match(api, /router\.patch\("\/:id\/review", requireWelfareAdmin/); assert.match(api, /router\.get\("\/admin", requireWelfareAdmin/);
assert.match(review, /status = 'pending' FOR UPDATE/); assert.match(review, /!== request\.oldValue/, "a stale request is not applied");
assert.match(review, /INSERT INTO "MemberAuditLog"/, "every decision is audited");
assert.equal((api.match(/tx\.member\.update/g) || []).length, 1); assert.ok(api.indexOf("tx.member.update") > api.indexOf('decision === "approved"'), "the record changes only on approval");
console.log("member-change-requests: ok");
