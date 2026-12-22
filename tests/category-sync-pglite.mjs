// AEA-068 category sync: runs the real syncMembershipCategoryRecords() on disposable PostgreSQL 17 (PGlite)
// with live column types. Run: node tests/category-sync-pglite.mjs (needs @electric-sql/pglite and esbuild).
import { PGlite } from "@electric-sql/pglite";
import esbuild from "esbuild";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const load = (rel) => { const mod = { exports: {} }; new Function("module", "exports", "require", esbuild.buildSync({ entryPoints: [new URL("../" + rel, import.meta.url).pathname], bundle: true, write: false, format: "cjs", platform: "node", external: ["@prisma/client"] }).outputFiles[0].text)(mod, mod.exports, require); return mod.exports; };
const { syncMembershipCategoryRecords } = load("backend/lib/membershipReceiptReconciliation.ts");
const { planMembershipCategoryCorrection } = load("backend/lib/membershipCategoryPolicy.ts");
const pg = new PGlite();
// Prisma-like tagged-template adapter: $executeRaw`... ${v} ...` -> parameterised query, returns row count.
const db = { async $executeRaw(strings, ...vals) { let sql = strings[0]; vals.forEach((_, i) => { sql += "$" + (i + 1) + strings[i + 1]; }); return (await pg.query(sql, vals)).affectedRows ?? 0; } };
let n = 0, fail = 0; const ok = (name, c) => { n++; if (!c) fail++; console.log((c ? "PASS " : "FAIL ") + name); };
await pg.exec(`
CREATE TABLE "FinanceTransaction"(id text primary key, category text, amount double precision);
CREATE TABLE "PaymentSubmission"(id serial primary key, "sourceType" text, "sourceRecordId" text, status text, category text, amount double precision, currency text, "financeTransactionId" text);
CREATE TABLE "FormDraft"("authUserId" text, "formType" text, data jsonb, "updatedAt" timestamp);
CREATE TABLE "PSAudit"(n int);
INSERT INTO "FinanceTransaction" VALUES ('f62','Life Membership Fee',3000), ('fx','Annual Membership Fee',1000);
INSERT INTO "PaymentSubmission"("sourceType","sourceRecordId",status,category,amount,currency,"financeTransactionId") VALUES
 ('membership','m62','approved','Annual Membership Fee',1000,'PKR','f62'),
 ('membership','mp','pending','Annual Membership Fee',1000,'PKR',null),
 ('membership','mp','rejected','Annual Membership Fee',1000,'PKR',null),
 ('membership','other','approved','Annual Membership Fee',1000,'PKR','fx');
INSERT INTO "FormDraft" VALUES ('u62','membership','{"membershipType":"ordinary","fullName":"X"}',now()), ('u62','business','{"membershipType":"ordinary"}',now());
`);
const r1 = await syncMembershipCategoryRecords(db, "m62", "u62", "life");
const s62 = (await pg.query(`SELECT category, amount FROM "PaymentSubmission" WHERE "sourceRecordId"='m62'`)).rows[0];
ok("Approved submission now mirrors its ledger receipt (ARA-2026-00062 case)", s62.category === "Life Membership Fee" && s62.amount === 3000 && r1.ledger === 1);
const d = (await pg.query(`SELECT "formType", data FROM "FormDraft" ORDER BY "formType"`)).rows;
ok("Membership application draft shows the corrected category; other drafts untouched", d.find(x => x.formType === "membership").data.membershipType === "life" && d.find(x => x.formType === "membership").data.fullName === "X" && d.find(x => x.formType === "business").data.membershipType === "ordinary");
ok("Ledger table is never written", (await pg.query(`SELECT category, amount FROM "FinanceTransaction" WHERE id='f62'`)).rows[0].amount === 3000);
const r2 = await syncMembershipCategoryRecords(db, "mp", null, "patron");
const mp = (await pg.query(`SELECT status, category, amount FROM "PaymentSubmission" WHERE "sourceRecordId"='mp' ORDER BY status`)).rows;
ok("Pending submission takes the new expected fee", mp.find(x => x.status === "pending").category === "Patron Membership Fee" && mp.find(x => x.status === "pending").amount === 25000 && r2.pending === 1);
ok("Rejected submission history is preserved", mp.find(x => x.status === "rejected").category === "Annual Membership Fee");
ok("Other members untouched", (await pg.query(`SELECT category FROM "PaymentSubmission" WHERE "sourceRecordId"='other'`)).rows[0].category === "Annual Membership Fee");
const r3 = await syncMembershipCategoryRecords(db, "m62", "u62", "life");
ok("Running again changes nothing (idempotent)", r3.ledger + r3.pending + r3.draft === 0);
// Category policy for historical-basis members
const approved = { status: "approved", approvedAt: new Date("2020-01-01") };
ok("Historical member: no correction type chosen -> asked to choose (never silently returned to Pending)", planMembershipCategoryCorrection({ ...approved, paymentStatus: "pending", membershipBasis: "historical" }, { type: "life" }, false).ok === false);
const h = planMembershipCategoryCorrection({ ...approved, paymentStatus: "pending", membershipBasis: "historical" }, { type: "life", mode: "historical_correction", confirmedHistoricalCategory: true, historicalReference: "Register 1 p5" }, false);
ok("Historical member: historical correction changes only the category, keeps approval and publishing", h.ok && JSON.stringify(h.data) === JSON.stringify({ membershipType: "life" }));
ok("Standard member: Recorded historical correction still works as before", planMembershipCategoryCorrection({ ...approved, paymentStatus: "recorded" }, { type: "life", mode: "historical_correction", confirmedHistoricalCategory: true, historicalReference: "Register 1 p5" }, false).ok);
ok("Standard non-historical member: historical correction still refused", planMembershipCategoryCorrection({ ...approved, paymentStatus: "verified", membershipBasis: "standard" }, { type: "life", mode: "historical_correction", confirmedHistoricalCategory: true, historicalReference: "Register 1 p5" }, false).ok === false);
console.log(`\n${n - fail}/${n} passed`); process.exit(fail ? 1 : 0);
