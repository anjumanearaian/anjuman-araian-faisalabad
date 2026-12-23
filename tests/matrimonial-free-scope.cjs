// GOV-04/05: the matrimonial free period can cover Anjuman members only; non-members keep their rate.
// Also: the recommended "contact_closure" stage is accepted by the server; fee-head edits are audited.
const fs = require("fs"), path = require("path"), assert = require("assert"), esbuild = require("esbuild");
const code = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../backend/lib/matrimonialBaselinePolicy.ts")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text;
const m = { exports: {} }; new Function("module", "exports", "require", code)(m, m.exports, require); const P = m.exports;
const today = "2026-12-22", rates = { member: 5000, nonMember: 15000, freeUntil: "2026-12-31" };
assert.deepStrictEqual(P.matrimonialQuote({ ...rates, freeScope: "members" }, true, today).fee, 0, "member free");
assert.deepStrictEqual(P.matrimonialQuote({ ...rates, freeScope: "members" }, false, today).fee, 15000, "non-member pays");
assert.deepStrictEqual(P.matrimonialQuote({ ...rates, freeScope: "all" }, false, today).fee, 0, "everyone free");
assert.deepStrictEqual(P.matrimonialQuote(rates, false, today).fee, 0, "old records (no scope) keep meaning 'everyone'");
assert.deepStrictEqual(P.matrimonialQuote({ ...rates, freeScope: "members" }, true, "2027-01-01").fee, 5000, "after the date the member rate applies");
const fin = fs.readFileSync(path.join(__dirname, "../backend/routes/finance.ts"), "utf8");
assert.match(fin, /advanceStage:z\.enum\(\["document_review","office_processing","contact_closure"\]\)/, "contact_closure accepted");
assert.match(fin, /freeScope:z\.enum\(\["members","non_members","all"\]\)\.optional\(\)/);
assert.match(fin, /action: "fee_head_updated"/, "fee head changes audited");
const pol = fs.readFileSync(path.join(__dirname, "../backend/lib/matrimonialFeePolicy.ts"), "utf8");
assert.ok((pol.match(/freeScope/g) || []).length >= 5, "scope flows propose → approve → active");
const ui = fs.readFileSync(path.join(__dirname, "../src/app/components/admin/MatrimonialFeePolicy.tsx"), "utf8");
assert.match(ui, /Members only \(recommended\)/); assert.match(ui, /non_members/);
assert.match(fs.readFileSync(path.join(__dirname, "../src/app/components/admin/fees/MembershipFees.tsx"), "utf8"), /Executive Member contribution/);
console.log("matrimonial-free-scope: ok");
