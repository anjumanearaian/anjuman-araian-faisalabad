// AEA-MAT-02 / GOV-04/05: real fee-policy service on disposable PostgreSQL 17 (PGlite), synthetic data only.
// Run: node tests/matrimonial-fee-free-period-pglite.mjs (needs @electric-sql/pglite and esbuild).
import { PGlite } from "@electric-sql/pglite";
import esbuild from "esbuild";
import fs from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const cache = {};
const load = (rel) => {
  if (cache[rel]) return cache[rel];
  const mod = { exports: {} }; cache[rel] = mod.exports;
  const code = esbuild.transformSync(fs.readFileSync(new URL("../" + rel, import.meta.url), "utf8"), { loader: "ts", format: "cjs" }).code;
  new Function("module", "exports", "require", code)(mod, mod.exports, (id) => id.startsWith("./") ? load("backend/lib/" + id.slice(2) + ".ts") : id === "@prisma/client" ? { Prisma: {} } : require(id));
  return (cache[rel] = mod.exports);
};
const policy = load("backend/lib/matrimonialFeePolicy.ts");
const { matrimonialQuote } = load("backend/lib/matrimonialBaselinePolicy.ts");
const pg = new PGlite();
const sql = (strings, vals) => { let q = strings[0]; vals.forEach((_, i) => { q += "$" + (i + 1) + strings[i + 1]; }); return q; };
const tx = {
  async $queryRaw(strings, ...vals) { return (await pg.query(sql(strings, vals), vals)).rows; },
  async $executeRaw(strings, ...vals) { return (await pg.query(sql(strings, vals), vals)).affectedRows ?? 0; },
};
await pg.exec(`CREATE TABLE "MatrimonialAuditLog"(id text PRIMARY KEY DEFAULT gen_random_uuid()::text, action text, "actorId" text, "actorName" text, "actorRole" text, "profileId" text, details jsonb, "createdAt" timestamp DEFAULT now());`);
const maker = { id: "maker", name: "Synthetic Super Admin", role: "super_admin" };
const checker = { id: "checker", name: "Synthetic Finance Secretary", role: "finance_secretary" };
const today = new Date(Date.now() + 18000000).toISOString().slice(0, 10);
const plus = (d) => new Date(Date.parse(today + "T00:00:00Z") + d * 86400000).toISOString().slice(0, 10);

let state = await policy.feePolicyState(tx, maker);
assert.equal(state.active.version, "baseline-v1");
assert.equal(state.active.freeUntil, null);
// 1. Free period proposed with normal rates for afterwards; a second officer approves.
state = await policy.writeFeePolicy(tx, maker, { action: "matrimonial_fee_propose", member: 5000, nonMember: 15000, freeUntil: plus(90), reason: "Launch free period", baseVersion: "baseline-v1" });
assert.equal(state.pending.freeUntil, plus(90));
await assert.rejects(policy.writeFeePolicy(tx, maker, { action: "matrimonial_fee_approve", proposalId: state.pending.id, baseVersion: "baseline-v1" }), "proposer cannot self-approve");
state = await policy.writeFeePolicy(tx, checker, { action: "matrimonial_fee_approve", proposalId: state.pending.id, baseVersion: "baseline-v1" });
let rates = await policy.readMatrimonialRates(tx);
assert.equal(rates.freeUntil, plus(90));
assert.equal(rates.freeNow, true);
assert.equal(matrimonialQuote(rates, true).fee, 0);
assert.equal(matrimonialQuote(rates, false).fee, 0);
assert.equal(matrimonialQuote(rates, true, plus(91)).fee, 5000, "member rate resumes after the free period");
assert.equal(matrimonialQuote(rates, false, plus(91)).fee, 15000, "non-member rate resumes after the free period");
// 2. Rates set to 0 outright (free with no end date), then raised gradually.
state = await policy.writeFeePolicy(tx, maker, { action: "matrimonial_fee_propose", member: 0, nonMember: 0, freeUntil: null, reason: "Free service", baseVersion: rates.version });
state = await policy.writeFeePolicy(tx, checker, { action: "matrimonial_fee_approve", proposalId: state.pending.id, baseVersion: rates.version });
rates = await policy.readMatrimonialRates(tx);
assert.deepEqual([rates.member, rates.nonMember, rates.freeUntil, matrimonialQuote(rates, false).basis], [0, 0, null, "free_rate"]);
state = await policy.writeFeePolicy(tx, maker, { action: "matrimonial_fee_propose", member: 2000, nonMember: 6000, reason: "Gradual increase", baseVersion: rates.version });
state = await policy.writeFeePolicy(tx, checker, { action: "matrimonial_fee_approve", proposalId: state.pending.id, baseVersion: rates.version });
rates = await policy.readMatrimonialRates(tx);
assert.deepEqual([rates.member, rates.nonMember, rates.freeNow], [2000, 6000, false]);
// 3. Invalid inputs are refused; an expired free date in a stored approval is tolerated (period simply over).
await assert.rejects(policy.writeFeePolicy(tx, maker, { action: "matrimonial_fee_propose", member: -1, nonMember: 0, reason: "Bad rate", baseVersion: rates.version }));
await assert.rejects(policy.writeFeePolicy(tx, maker, { action: "matrimonial_fee_propose", member: 0, nonMember: 0, freeUntil: plus(-1), reason: "Past date", baseVersion: rates.version }));
await assert.rejects(policy.writeFeePolicy(tx, maker, { action: "matrimonial_fee_propose", member: 0, nonMember: 0, freeUntil: "2027-02-30", reason: "Bad date", baseVersion: rates.version }));
await pg.query(`INSERT INTO "MatrimonialAuditLog"(action,"actorId",details,"createdAt") VALUES ('fee_policy_approved_v1','checker',$1,now()+interval '1 second')`, [JSON.stringify({ member: 3000, nonMember: 9000, freeUntil: "2020-01-01", mandatoryAdvance: false, advanceStage: "office_processing" })]);
rates = await policy.readMatrimonialRates(tx);
assert.deepEqual([rates.freeNow, matrimonialQuote(rates, true).fee], [false, 3000]);
// 4. Every change stays in the append-only audit history.
const n = (await pg.query(`SELECT count(*)::int c FROM "MatrimonialAuditLog" WHERE action LIKE 'fee_policy_%'`)).rows[0].c;
assert.equal(n, 7);
console.log("PASS real fee-policy service: free period, zero rate, gradual increase, two-officer approval and audit trail");
