// GOV-02/03/04/09/11: candidate form rules that can be checked without a browser.
const fs = require("fs"), path = require("path"), assert = require("node:assert/strict"), esbuild = require("esbuild");
const root = path.join(__dirname, "..");
const load = (file) => { const code = esbuild.buildSync({ entryPoints: [path.join(root, file)], bundle: true, write: false, format: "cjs", platform: "node", jsx: "automatic", external: ["react", "react/jsx-runtime", "zod", "lucide-react", "react-router"] }).outputFiles[0].text; const m = { exports: {} }; new Function("module", "exports", "require", code)(m, m.exports, require); return m.exports; };

// Cities: A to Z, and one to five letters find the city that starts with them first.
const { citiesForProvince, pakistanCitiesByProvince } = load("src/app/lib/pakistanLocations.ts");
for (const p of Object.keys(pakistanCitiesByProvince)) { const c = citiesForProvince(p); assert.deepEqual(c, [...c].sort((a, b) => a.localeCompare(b)), p); assert.equal(c.length, pakistanCitiesByProvince[p].length); }
const { rankOptions } = load("src/app/components/ui/SearchPicker.tsx");
const punjab = citiesForProvince("Punjab");
assert.equal(rankOptions(punjab, "f")[0], "Faisalabad");
assert.equal(rankOptions(punjab, "FAISA")[0], "Faisalabad");
assert.equal(rankOptions(punjab, "khan")[0], "Khanewal");
assert.ok(rankOptions(punjab, "khan").includes("Rahim Yar Khan"));
assert.deepEqual(rankOptions(punjab, "zzz"), []);

// References: plain reason for what is missing; the same phone twice is refused as on the server.
const { referenceProblem } = load("src/app/components/matrimonial/MatrimonialSelfReferences.tsx");
const ref = (phone) => ({ name: "A", profession: "Teacher", phone, city: "Lahore", address: "" });
assert.equal(referenceProblem([ref("03001112221"), ref("03001112222")]), "");
assert.match(referenceProblem([ref("03001112221"), ref("+923001112221")]), /different mobile number/);
assert.match(referenceProblem([ref("03001112221"), { ...ref("0300"), city: "" }]), /Reference 2: please add mobile number\./);
assert.equal(referenceProblem([ref("03001112221"), { ...ref("03001112222"), profession: "", city: "" }]), "");

// Lawyer request: browser and server lists agree; no agreement means no request.
const ui = load("src/app/lib/matrimonialLegalRequest.ts"), server = load("backend/lib/matrimonialLegalRequest.ts");
assert.deepEqual(ui.LEGAL_TOPICS.map(t => t.value), Object.keys(server.LEGAL_TOPIC_LABELS));
const good = { topic: "advice", callTime: "any", note: "", agreed: true, noticeVersion: ui.LEGAL_NOTICE_VERSION };
assert.ok(server.LegalRequestSchema.safeParse(good).success);
for (const bad of [{ ...good, agreed: false }, { ...good, topic: "x" }, { ...good, note: "a".repeat(501) }, { ...good, extra: 1 }]) assert.equal(server.LegalRequestSchema.safeParse(bad).success, false);

// A relative needs a phone number for the candidate, never an email; the browser cannot write office facts.
const G = load("backend/lib/matrimonialGuardian.ts");
assert.ok(G.GuardianSchema.safeParse({ candidatePhone: "03001234567", candidateInformed: true, noticeVersion: "v" }).success);
for (const bad of [{ candidatePhone: "0300", candidateInformed: true, noticeVersion: "v" }, { candidatePhone: "03001234567", candidateInformed: false, noticeVersion: "v" }]) assert.equal(G.GuardianSchema.safeParse(bad).success, false);
assert.deepEqual([...G.SERVER_OWNED_PROFILE_KEYS], ["familyConsent", "officeConsent", "outcomeReport", "closure", "gallery", "noApproval"]);
assert.equal(G.OutcomeReportSchema.safeParse({ accepted: true, result: "married_anjuman" }).success, false, "marriage through the Anjuman needs a rating");
assert.ok(G.OutcomeReportSchema.safeParse({ accepted: true, result: "married_other" }).success);
assert.equal(G.OutcomeReportSchema.safeParse({ result: "married_other" }).success, false, "the closing note must be accepted");
assert.equal(G.OutcomeReportSchema.safeParse({ accepted: true, result: "married_other", rating: 6 }).success, false);
// The website list needs the answer to the question that names the website.
const { publicListAllowed, LISTING_NOTICE_VERSIONS } = load("backend/lib/matrimonialCard.ts");
const listed = { id: "x", authUserId: "u", relationToCandidate: "Self", applicationSource: "self_service", age: "25", candidateConsent: true, candidateConsentAt: "2026-12-01T00:00:00Z", isActive: true, status: "approved", showOnPortal: true, verificationStatus: "identity_checked", privacyData: { shareGroup: true, sharingAnswer: { answer: "yes", noticeVersion: LISTING_NOTICE_VERSIONS[0] } } };
assert.equal(publicListAllowed(listed), true);
for (const privacyData of [{ shareGroup: true }, { ...listed.privacyData, shareGroup: false }, { shareGroup: true, sharingAnswer: { answer: "yes", noticeVersion: "2026-12-23-v1" } }]) assert.equal(publicListAllowed({ ...listed, privacyData }), false);
assert.ok(fs.readFileSync(path.join(root, "src/app/components/matrimonial/MatrimonialFormDialogs.tsx"), "utf8").includes(`SHARING_NOTICE_VERSION = "${LISTING_NOTICE_VERSIONS[0]}"`));

// Shared points on a match: equal values only, the city only with permission, never sect or income.
const { whatIsCommon } = load("backend/lib/matrimonialCommon.ts");
const m1 = { city: "Lahore", education: "MBA", profession: "Teacher", maritalStatus: "Never Married", profileData: { sect: "Sunni", incomeBand: "x", languages: ["Urdu", "Punjabi"], hobbies: "Reading, Travel", familySetup: "Joint Family" } };
const m2 = { ...m1, education: "BBA", profileData: { ...m1.profileData, languages: ["Punjabi"], hobbies: "travel, Cricket", familySetup: "Flexible / No Preference" } };
assert.deepEqual(whatIsCommon(m1, m2), [{ label: "City", value: "Lahore" }, { label: "Profession", value: "Teacher" }, { label: "Marital status", value: "Never Married" }, { label: "Languages", value: "Punjabi" }, { label: "Interests", value: "travel" }]);
assert.ok(!whatIsCommon(m1, { ...m2, privacyData: { broadLocation: false } }).some(x => x.label === "City"));
assert.deepEqual(whatIsCommon({}, {}), []);
assert.deepEqual(rankOptions(["PhD", "BBA", "MBA"], "", true), ["PhD", "BBA", "MBA"], "education keeps its natural order");

const { requirementsMet } = load("backend/lib/matrimonialCommon.ts");
assert.deepEqual(requirementsMet([{ criterion: "City", category: "corePreferences", known: true, score: 100 }, { criterion: "Age", category: "corePreferences", known: true, score: 0 }, { criterion: "Sect", category: "corePreferences", known: false, score: 0 }, { criterion: "Marriage timeline", category: "marriageTiming", known: true, score: 100 }]), { met: 1, total: 2, matched: ["City"], missed: ["Age"] });
const Gal = load("backend/lib/matrimonialGallery.ts"), fileUrl = n => "/api/matrimonial/private-file/00000000-0000-4000-8000-00000000000" + n;
assert.ok(!Gal.GallerySchema.safeParse([{ url: fileUrl(1), show: "both", checked: true }]).success, "a browser cannot mark its own photo as checked");
assert.ok(!Gal.GallerySchema.safeParse([{ url: "https://example.invalid/a.png", show: "both" }]).success);
assert.ok(!Gal.GallerySchema.safeParse([1, 2, 3, 4, 5].map(n => ({ url: fileUrl(n), show: "both" }))).success);
assert.deepEqual(Gal.mergeGallery([{ url: fileUrl(1), show: "hold" }, { url: fileUrl(2), show: "both" }], [{ url: fileUrl(1), show: "both", checked: true }]).map(x => x.checked), [true, false]);
assert.deepEqual(Gal.releasablePhotos({ photoUrl: fileUrl(9), profileData: { gallery: [{ url: fileUrl(1), show: "both", checked: true }, { url: fileUrl(2), show: "hold", checked: true }, { url: fileUrl(3), show: "both" }] } }), [fileUrl(9), fileUrl(1)]);
assert.deepEqual(Gal.releasablePhotos({ profileData: { noApproval: { kind: "member" }, gallery: [{ url: fileUrl(1), show: "both" }, { url: fileUrl(2), show: "hold" }] } }), [fileUrl(1)], "a member's file needs no office look at each photo");

// One marriage counts once, also when both families had a file.
const { countMarriages } = load("backend/lib/matrimonialMarriages.ts");
assert.equal(countMarriages(["a", "b"], [{ a: "a", b: "b" }]), 1);
assert.equal(countMarriages(["a", "b"], []), 2);
assert.equal(countMarriages(["a", "b", "c"], [{ a: "a", b: "b" }, { a: "b", b: "c" }]), 2);
assert.equal(countMarriages(["a"], [{ a: "a", b: "z" }]), 1);
assert.equal(countMarriages([], [{ a: "a", b: "b" }]), 0);

// Few emails: one per family in 24 hours, with a count, and a ceiling for one run.
const { planMatchMail } = load("backend/lib/matrimonialMatchPlan.ts");
const person = (id, last) => ({ id, profileCode: id, accountEmail: id + "@example.invalid", lastMatchNotificationAt: last });
const now = Date.parse("2026-12-23T12:00:00Z"), hoursAgo = h => new Date(now - h * 3600000);
const plan = planMatchMail(person("me"), [{ target: person("a"), score: 60 }, { target: person("b", hoursAgo(3)), score: 90 }, { target: person("c", hoursAgo(30)), score: 70 }], now);
assert.deepEqual(plan.map(x => [x.person.id, x.count, x.best]), [["me", 3, 90], ["c", 1, 70], ["a", 1, 60]]);
assert.equal(planMatchMail(person("me", hoursAgo(1)), Array.from({ length: 200 }, (_, i) => ({ target: person("t" + i), score: 60 })), now).length, 20);
assert.deepEqual(planMatchMail(person("me"), [], now), []);

// Sharing is told, not asked: the signed declaration authorises the Anjuman (owner decision, 25 Dec 2026).
const page = fs.readFileSync(path.join(root, "src/app/pages/MatrimonialPage.tsx"), "utf8");
assert.ok(page.includes("<SharingNotice/>") && !page.includes("SharingDialog"));
assert.ok(fs.readFileSync(path.join(root, "backend/routes/matrimonial.ts"), "utf8").includes('basis:"declaration",noticeVersion:LISTING_NOTICE_VERSIONS[0]'), "the server records the authorisation from the signed declaration");
// The photo keeps the face near the middle and never leaves an empty edge.
const { placePhoto } = load("src/app/components/matrimonial/PhotoFrame.tsx");
for (const ratio of [0.5, 0.8, 1, 1.8]) for (const f of [undefined, { x: 0, y: 0, z: 1 }, { x: 100, y: 100, z: 3 }, { x: 40, y: 20, z: 2 }]) { const p = placePhoto(ratio, f); assert.ok(p.width >= 100 && p.height >= 100 && p.left <= 0 && p.top <= 0 && p.left + p.width >= 99.99 && p.top + p.height >= 99.99); }
{ const p = placePhoto(1, { x: 40, y: 50, z: 2.5 }); assert.ok(Math.abs(p.left + .4 * p.width - 50) < .01 && Math.abs(p.top + .5 * p.height - 43) < .01, "the marked face is in the middle"); }
// What another family gets after both said yes is a fixed list.
const { biodataDetails } = load("backend/lib/matrimonialBiodata.ts");
const shownDetails = JSON.stringify(biodataDetails({ contact: "SECRET", email: "SECRET", adminNote: "SECRET", incomeBand: "SECRET", profileData: { cnicFrontUrl: "SECRET", cvUrl: "SECRET", incomeBand: "SECRET", guardian: { candidatePhone: "SECRET" }, references: [{ name: "SECRET" }], declaration: "SECRET", family: { fatherName: "Father", address: "SECRET" } } }));
assert.ok(shownDetails.includes("Father") && !shownDetails.includes("SECRET"));
assert.ok(!page.includes("sign(false);acceptFee(false)},[form,quote]"), "changing page must not remove a signature");
console.log("PASS: candidate form rules (cities, references, lawyer request, sharing answer)");

require("./matrimonial-open-at-once.cjs");
require("./business-categories.cjs");
