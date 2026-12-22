// GOV-03/14: one category source. Legacy spellings normalise; "Ordinary" is never shown;
// CSV import never silently defaults a row to Annual; correction screens accept legacy rows.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { canonicalMembershipType, membershipLabel, MEMBERSHIP_CODES } = require("../backend/dist/lib/membershipCategory.js");

const cases = {
  "life": "life", "Life": "life", "Lifetime Member": "life", "lifetime membership": "life",
  "ordinary": "ordinary", "Ordinary Member": "ordinary", "Annual Member": "ordinary", "annual": "ordinary",
  "Patron": "patron", "patron": "patron", "Overseas": "overseas", "overseas_life": "overseas_life",
};
for (const [input, code] of Object.entries(cases)) assert.equal(canonicalMembershipType(input), code, input);
for (const bad of ["", "executive", "corporate", "xyz", null, undefined]) assert.equal(canonicalMembershipType(bad), null, String(bad));
assert.deepEqual([...MEMBERSHIP_CODES].sort(), ["life", "ordinary", "overseas", "overseas_life", "patron"]);
const { SELECTABLE_MEMBERSHIP_CODES, isOverseasCategory } = require("../backend/dist/lib/membershipCategory.js");
assert.deepEqual([...SELECTABLE_MEMBERSHIP_CODES].sort(), ["life", "ordinary", "overseas", "overseas_life"], "Patron is no longer offered");
assert.equal(canonicalMembershipType("Overseas Lifetime Member"), "overseas_life"); assert.equal(canonicalMembershipType("Overseas Annual"), "overseas");
assert.ok(isOverseasCategory("overseas_life") && isOverseasCategory("overseas") && !isOverseasCategory("life"));
assert.equal(membershipLabel("overseas_life"), "Overseas Lifetime Member"); assert.equal(membershipLabel("overseas"), "Overseas Annual Member");

for (const v of ["ordinary", "Ordinary Member", "Annual Member"]) assert.equal(membershipLabel(v), "Annual Member");
assert.equal(membershipLabel("life"), "Lifetime Member");
assert.equal(membershipLabel("Patron"), "Patron Member");
for (const code of MEMBERSHIP_CODES) assert.ok(!/ordinary/i.test(membershipLabel(code)), "no label says Ordinary");

// Frontend copy must stay identical in behaviour to the backend source.
const back = fs.readFileSync("backend/lib/membershipCategory.ts", "utf8").split("\n").slice(1).join("\n");
const front = fs.readFileSync("src/app/lib/membershipCategory.ts", "utf8").split("\n").slice(1).join("\n");
assert.equal(front, back, "frontend and backend category maps are identical");

const routes = fs.readFileSync("backend/routes/members.ts", "utf8");
assert.ok(!routes.includes('z.enum(["ordinary","life","patron","overseas"])'), "no raw case-sensitive category enum remains");
assert.ok(!routes.includes('membershipRaw.includes("overseas") ? "overseas" : "ordinary"'), "importer no longer defaults to ordinary");
assert.ok(routes.includes("badCategories.length) return void res.status(400)"), "unknown import category stops the import");

for (const f of ["src/app/components/Membership.tsx", "src/app/lib/settingsStore.ts", "src/app/pages/MemberRegisterPage.tsx", "backend/routes/revenue.ts", "backend/lib/membershipReceiptReconciliation.ts"])
  assert.ok(!/Ordinary Member|Regular \/ Annual/.test(fs.readFileSync(f, "utf8")), f + " shows no 'Ordinary' wording");

console.log("PASS: membership category normalisation, labels, importer guard and frontend/backend parity.");
