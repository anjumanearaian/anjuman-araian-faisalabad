// GOV-02/03/04/09/11: candidate form rules that can be checked without a browser.
const fs = require("fs"), path = require("path"), assert = require("node:assert/strict"), esbuild = require("esbuild");
const root = path.join(__dirname, "..");
const load = (file) => { const code = esbuild.buildSync({ entryPoints: [path.join(root, file)], bundle: true, write: false, format: "cjs", platform: "node", jsx: "automatic", external: ["react", "react/jsx-runtime", "zod"] }).outputFiles[0].text; const m = { exports: {} }; new Function("module", "exports", "require", code)(m, m.exports, require); return m.exports; };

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
assert.match(referenceProblem([ref("03001112221"), { ...ref("0300"), city: "" }]), /Reference 2: please add mobile number, city/);

// Lawyer request: browser and server lists agree; no agreement means no request.
const ui = load("src/app/lib/matrimonialLegalRequest.ts"), server = load("backend/lib/matrimonialLegalRequest.ts");
assert.deepEqual(ui.LEGAL_TOPICS.map(t => t.value), Object.keys(server.LEGAL_TOPIC_LABELS));
const good = { topic: "advice", callTime: "any", note: "", agreed: true, noticeVersion: ui.LEGAL_NOTICE_VERSION };
assert.ok(server.LegalRequestSchema.safeParse(good).success);
for (const bad of [{ ...good, agreed: false }, { ...good, topic: "x" }, { ...good, note: "a".repeat(501) }, { ...good, extra: 1 }]) assert.equal(server.LegalRequestSchema.safeParse(bad).success, false);

// Sharing is a question the candidate answers: nothing is on before the answer.
const page = fs.readFileSync(path.join(root, "src/app/pages/MatrimonialPage.tsx"), "utf8");
assert.ok(!/shareGroup:\s*true/.test(page) && !/shareChoice:\s*"yes"\s*,\s*references/.test(page));
assert.ok(page.includes("if(!next.shareChoice){setShareOpen(true);return}"));
assert.ok(!page.includes("sign(false);acceptFee(false)},[form,quote]"), "changing page must not remove a signature");
console.log("PASS: candidate form rules (cities, references, lawyer request, sharing answer)");
