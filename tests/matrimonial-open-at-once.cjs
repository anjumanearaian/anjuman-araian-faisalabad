// GOV-02/03/09: a new file opens as a small profile at once; private details still need the office check on both sides.
const assert = require("node:assert/strict"), path = require("path"), esbuild = require("esbuild");
const load = file => { const code = esbuild.buildSync({ entryPoints: [path.join(__dirname, "..", file)], bundle: true, write: false, format: "cjs", platform: "node", jsx: "automatic", external: ["react", "react/jsx-runtime", "zod"] }).outputFiles[0].text; const m = { exports: {} }; new Function("module", "exports", "require", code)(m, m.exports, require); return m.exports; };
const gate = load("backend/lib/matrimonialConsentGate.ts"), card = load("backend/lib/matrimonialCard.ts"), work = load("src/app/lib/matrimonialWork.ts"), compat = load("backend/lib/matrimonialCompatibility.ts"), guardian = load("backend/lib/matrimonialGuardian.ts");
const at = "2026-12-24T10:00:00Z", yes = v => ({ shareGroup: true, sharePreferences: true, sharingAnswer: { answer: "yes", noticeVersion: v } });
const own = { id: "a", authUserId: "u1", relationToCandidate: "Self", applicationSource: "self_service", age: "25", candidateConsent: true, candidateConsentAt: at, isActive: true, status: "pending", showOnPortal: true, verificationStatus: "unverified", privacyData: yes(card.LISTING_NOTICE_VERSIONS[0]) };
assert.equal(gate.openForMatching(own), true); assert.equal(gate.adultMatchReviewAllowed(own), false, "open is not the same as verified");
assert.equal(card.publicListAllowed(own), true); assert.equal(card.basicCard(own).verified, false); assert.equal(card.basicCard({ ...own, verificationStatus: "identity_checked" }).verified, false, "verified only after approval");
assert.equal(card.publicListAllowed({ ...own, privacyData: yes("2026-12-23-v3") }), false, "an older answer agreed to sharing after approval only");
for (const bad of [{ age: "17" }, { candidateConsent: false }, { status: "rejected" }, { showOnPortal: false }, { isActive: false }, { verificationStatus: "rejected" }]) assert.equal(gate.openForMatching({ ...own, ...bad }), false, JSON.stringify(bad));
// An office file opens only with the server's record of who told the office.
const office = { ...own, id: "b", authUserId: null, applicationSource: "admin_manual", relationToCandidate: "Son" };
assert.equal(gate.openForMatching(office), false); assert.equal(gate.openForMatching({ ...office, profileData: { officeConsent: { agreed: true, by: "o", at } } }), true);
const o1 = { ...office, id: "c", status: "approved", verificationStatus: "identity_checked", profileData: { officeConsent: { agreed: true, by: "o", at } } }, o2 = { ...o1, id: "d" };
assert.equal(gate.adultPairReviewAllowed(o1, o2), true, "two office files without an account are two people"); assert.equal(gate.openPair(own, { ...own, id: "z" }), false, "same account");
assert.equal(guardian.relationName("other FAMILY member"), "Other family member");
// Preferences: one list, and the card shows as many as fit.
assert.equal(card.basicCard({ ...own, preferenceData: { education: { primary: ["MBA", "BBA"], secondary: ["PhD"] } } }).preferredEducation, "MBA, BBA, PhD");
assert.equal(work.mergedChoices({ primary: "MBA, BBA", secondary: "MBA", acceptable: "PhD", importance: "" }), "MBA, BBA, PhD");
// Work questions follow the type of work; an answer that is no longer on the screen is not saved.
const f = { ...work.blankExtra(), designation: "Owner", businessName: "Shop", businessNature: "Cloth", children: "2", maritalStatus: "Never Married" };
assert.deepEqual(work.extraProfileData({ ...f, employmentType: "Business / Self-employed" }).work, { designation: "Owner", businessName: "Shop", businessNature: "Cloth" });
assert.deepEqual(work.extraProfileData({ ...f, employmentType: "Government" }).work, { designation: "Owner", businessName: "Shop" });
assert.deepEqual(work.extraProfileData({ ...f, employmentType: "Not currently employed" }).work, {}); assert.equal(work.extraProfileData({ ...f, employmentType: "" }).children, "");
assert.deepEqual(["Pakistan", "Qatar", "Japan"].map(work.currencyFor), ["PKR", "QAR", "USD"]);
assert.deepEqual(work.faisalabadFirst(["Attock", "Faisalabad", "Lahore"]), ["Faisalabad", "Attock", "Lahore"]);
const he = { ...own, preferenceData: { partnerWork: "home" } }, score = t => compat.matrimonialCompatibility(he, { ...own, id: "x", employmentType: t, profession: "Teacher" });
assert.ok(JSON.stringify(score("Government")).includes("Working") && JSON.stringify(score("Not currently employed")).includes("At home"));
console.log("PASS: small profile opens at once, private details stay behind the office check");
