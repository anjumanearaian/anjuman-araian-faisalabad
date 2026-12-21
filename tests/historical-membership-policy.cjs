// AEA-068 Historical Membership policy unit tests (no database). Run with Node 22.18+:
//   node --experimental-strip-types tests/historical-membership-policy.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
// backend/ is CommonJS: compile its TypeScript modules the same way as the other backend tests.
function loadBackend(rel, deps = {}) {
  const code = esbuild.transformSync(fs.readFileSync(path.join(__dirname, "..", rel), "utf8"), { loader: "ts", format: "cjs" }).code;
  const mod = { exports: {} };
  new Function("module", "exports", "require", code)(mod, mod.exports, (id) => deps[id] ?? require(id));
  return mod.exports;
}
const p = loadBackend("backend/lib/historicalMembershipPolicy.ts");
const { missingMembershipFields } = loadBackend("backend/lib/membershipCompleteness.ts", { "./historicalMembershipPolicy": p });
const { officeMemberView } = require("../src/app/lib/memberOfficeEdit.ts");
let n = 0; const t = (name, fn) => { fn(); n++; console.log("PASS " + name); };

t("pending, rejected and approved records may be reviewed", () => {
  for (const status of ["pending", "rejected", "approved"]) assert.equal(p.historicalApprovalAllowed({ status, isArchived: false }).ok, true);
});
t("suspended, expired, deceased, inactive are never restored (HM-05)", () => {
  for (const status of ["suspended", "expired", "deceased", "inactive"]) {
    const r = p.historicalApprovalAllowed({ status, isArchived: false });
    assert.equal(r.ok, false); assert.equal(r.code, "STATUS_NOT_ELIGIBLE");
  }
});
t("unknown status refused; archived refused; already historical is idempotent", () => {
  assert.equal(p.historicalApprovalAllowed({ status: "something", isArchived: false }).ok, false);
  assert.equal(p.historicalApprovalAllowed({ status: "approved", isArchived: true }).code, "ARCHIVED");
  assert.equal(p.historicalApprovalAllowed({ status: "approved", isArchived: false, membershipBasis: "historical" }).code, "ALREADY_HISTORICAL");
});
t("CNIC normalisation keeps only valid 13-digit identities", () => {
  assert.equal(p.normalizedCnic("33100-1234567-1"), "3310012345671");
  assert.equal(p.normalizedCnic("IMPORT-123-4"), "");
  assert.equal(p.formatCnic("3310012345671"), "33100-1234567-1");
});
t("original admission date: unknown allowed, partial dates allowed, invented formats refused", () => {
  for (const v of ["", undefined, "1998", "1998-04", "1998-04-12"]) assert.equal(p.validAdmissionDate(v), true, String(v));
  for (const v of ["12/1998", "1898", "1998-13", "1998-02-30", "3000"]) assert.equal(p.validAdmissionDate(v), false, String(v));
});
const complete = { fullName: "Muhammad Test", address: "House 1, Street 2, Faisalabad", phone: "03001234567", email: "member@example.test",
  cnic: "33100-1234567-1", dob: "1970-01-01", cnicFrontUrl: "/api/files/a", cnicBackUrl: "/api/files/b" };
t("card/QR: historical basis is verified membership with NO payment value (HM-02)", () => {
  assert.deepEqual(missingMembershipFields({ ...complete, paymentStatus: "pending", membershipBasis: "historical" }), []);
  assert.deepEqual(missingMembershipFields({ ...complete, paymentStatus: "rejected", membershipBasis: "historical" }), []);
});
t("card/QR: standard members still need Finance clearance (unchanged)", () => {
  assert.deepEqual(missingMembershipFields({ ...complete, paymentStatus: "pending", membershipBasis: "standard" }), ["Membership payment verification"]);
  assert.deepEqual(missingMembershipFields({ ...complete, paymentStatus: "pending" }), ["Membership payment verification"]);
  assert.deepEqual(missingMembershipFields({ ...complete, paymentStatus: "verified" }), []);
});
t("historical basis never bypasses identity/profile completeness", () => {
  assert.ok(missingMembershipFields({ ...complete, cnic: "IMPORT-1", cnicFrontUrl: "", membershipBasis: "historical" }).includes("CNIC number"));
  assert.ok(missingMembershipFields({ ...complete, cnic: "IMPORT-1", cnicFrontUrl: "", membershipBasis: "historical" }).includes("CNIC documents"));
});
t("Historical Members tab is Super Admin only", () => {
  assert.equal(officeMemberView("historical-members", true), "historical-members");
  assert.equal(officeMemberView("historical-members", false), "members");
});
console.log(`\n${n}/${n} passed`);
