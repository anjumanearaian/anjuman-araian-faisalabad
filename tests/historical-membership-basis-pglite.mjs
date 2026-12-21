// AEA-068 Historical Membership Basis — database guard test on disposable PostgreSQL 17 (PGlite).
// Loads the EXACT live production Member/finance trigger functions (fixture captured read-only
// 21 Dec 2026), applies the migration, and checks allowed and denied transitions.
// Run: npx -y -p @electric-sql/pglite@0.2 node tests/historical-membership-basis-pglite.mjs
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const here = new URL(".", import.meta.url);
const migration = fs.readFileSync(new URL("../backend/prisma/migrations/20261221170000_historical_membership_basis/migration.sql", here), "utf8");
const rollback = fs.readFileSync(new URL("../docs/database/ROLLBACK_20261221_historical_membership_basis.sql", here), "utf8");
const db = new PGlite();
const results = [];
const ok = (name, pass) => { results.push(pass); console.log((pass ? "PASS " : "FAIL ") + name); };
const run = (sql, params) => (params ? db.query(sql, params) : db.exec(sql)).then(() => "ok", e => e.message);

await db.exec(`
CREATE TABLE "Admin"(id text primary key, role text not null);
CREATE TABLE "Member"(id text primary key, "formNo" text, "memberNo" text not null, "fullName" text not null default 'X', cnic text not null, phone text not null default '',
  "membershipType" text not null default 'ordinary', "paymentStatus" text not null default 'pending', status text not null default 'pending',
  "isArchived" boolean not null default false, "paymentProofUrl" text, "additionalPhotos" text, "authUserId" text, "approvedAt" timestamp, "rejectionReason" text,
  "cnicFrontUrl" text, "cnicBackUrl" text, "updatedAt" timestamp default now());
CREATE TABLE "MemberAuditLog"(id text primary key default gen_random_uuid()::text, "memberId" text REFERENCES "Member"(id) ON DELETE SET NULL, action text not null, "actorAdminId" text, "actorName" text, "actorRole" text, reason text,
  "beforeData" jsonb, "afterData" jsonb, "createdAt" timestamp default now());
CREATE TABLE "PaymentSubmission"(id serial primary key, "sourceType" text, "sourceRecordId" text, "sourceKey" text, "memberId" text, "payerName" text, "senderName" text,
  category text, amount double precision, currency text, "proofUrl" text, "supportingDocuments" text, description text, status text,
  "reviewedByAdminId" text, "reviewedByName" text, "reviewedByRole" text, "reviewedAt" timestamp, "reviewNote" text, "cashBookNo" text,
  "financeTransactionId" text, "createdAt" timestamp default now(), "updatedAt" timestamp default now());
CREATE TABLE "PaymentSubmissionAuditLog"(id serial primary key, "submissionId" int, action text, "actorName" text, "actorRole" text, "beforeData" jsonb, "afterData" jsonb);
CREATE TABLE "FinanceTransaction"(id text primary key, "memberId" text, category text);
CREATE TABLE "FormDraft"("authUserId" text, "formType" text, "paymentStatus" text, "updatedAt" timestamp);
CREATE SEQUENCE member_form_no_seq;
`);
await db.exec(fs.readFileSync(new URL("./fixtures/live_member_functions_20261221.sql", here), "utf8"));
await db.exec(`
CREATE TRIGGER trg_assign_member_form_no BEFORE INSERT ON "Member" FOR EACH ROW EXECUTE FUNCTION assign_member_form_no();
CREATE TRIGGER trg_member_audit_insert_update AFTER INSERT OR UPDATE ON "Member" FOR EACH ROW EXECUTE FUNCTION audit_member_insert_update();
CREATE TRIGGER trg_member_payment_requires_finance BEFORE UPDATE OF "paymentStatus" ON "Member" FOR EACH ROW EXECUTE FUNCTION require_approved_payment_submission();
CREATE TRIGGER trg_member_payment_status_to_membership_draft AFTER UPDATE OF "paymentStatus" ON "Member" FOR EACH ROW EXECUTE FUNCTION sync_member_payment_status_to_membership_draft();
CREATE TRIGGER trg_member_prevent_delete BEFORE DELETE ON "Member" FOR EACH ROW EXECUTE FUNCTION prevent_protected_record_delete();
CREATE TRIGGER trg_membership_payment_resubmission AFTER UPDATE OF "paymentProofUrl" ON "Member" FOR EACH ROW WHEN (old."paymentProofUrl" IS DISTINCT FROM new."paymentProofUrl") EXECUTE FUNCTION sync_membership_payment_resubmission();
INSERT INTO "Admin" VALUES ('sa','super_admin'),('ad','admin'),('fin','finance_admin');
`);
const fp = async name => (await db.query(`SELECT md5(pg_get_functiondef('${name}'::regproc)) f`)).rows[0].f;
const financeBefore = [await fp("require_approved_payment_submission"), await fp("sync_membership_payment_resubmission")];

await db.exec(migration);
ok("Migration is idempotent (second apply succeeds)", (await run(migration)) === "ok");
ok("Finance guard functions are byte-for-byte unchanged",
  JSON.stringify(financeBefore) === JSON.stringify([await fp("require_approved_payment_submission"), await fp("sync_membership_payment_resubmission")]));
ok("Existing members default to 'standard' basis", (await run(`INSERT INTO "Member"(id,"memberNo",cnic) VALUES ('x0','X0','1')`)) === "ok"
  && (await db.query(`SELECT "membershipBasis" b FROM "Member" WHERE id='x0'`)).rows[0].b === "standard");
ok("RLS enabled on HistoricalMembership", (await db.query(`SELECT relrowsecurity r FROM pg_class WHERE relname='HistoricalMembership'`)).rows[0].r === true);

const add = (id, status, pay = "pending", extra = {}) => db.query(
  `INSERT INTO "Member"(id,"memberNo",cnic,status,"paymentStatus","paymentProofUrl","isArchived") VALUES ($1,$2,$3,$4,$5,$6,$7)`,
  [id, "NO-" + id, "33100" + String(id.length).padStart(8, "0"), status, pay, extra.proof ?? null, extra.archived ?? false]);
const counts = async () => JSON.stringify((await db.query(`SELECT (SELECT count(*) FROM "PaymentSubmission") s,(SELECT count(*) FROM "FinanceTransaction") f,(SELECT count(*) FROM "PaymentSubmissionAuditLog") a`)).rows[0]);

// Same sequence as approveHistoricalInTx() in backend/routes/members.ts
async function approve(id, { actor = "sa", role = "super_admin", reason = "Original register book 2, page 14", record = true, audit = true, extraSet = "" } = {}) {
  try {
    await db.transaction(async tx => {
      if (record) await tx.query(`INSERT INTO "HistoricalMembership"("memberId","sourceType","sourceReference","reviewState","decisionReason","reviewedByAdminId") VALUES ($1,'original_register','Reg 2 p14','approved',$2,$3)
        ON CONFLICT ("memberId") DO UPDATE SET "reviewState"='approved'`, [id, reason, actor]);
      if (audit) await tx.query(`INSERT INTO "MemberAuditLog"("memberId",action,"actorAdminId","actorRole",reason) VALUES ($1,'historical_membership_approved',$2,$3,$4)`, [id, actor, role, reason]);
      await tx.query(`UPDATE "Member" SET "membershipBasis"='historical', status='approved', "approvedAt"=coalesce("approvedAt",now())${extraSet} WHERE id=$1`, [id]);
    });
    return "ok";
  } catch (e) { return e.message; }
}
const row = async id => (await db.query(`SELECT status,"paymentStatus","paymentProofUrl","membershipBasis" FROM "Member" WHERE id=$1`, [id])).rows[0];

// Allowed — and finance state stays exactly as it was
const c0 = await counts();
await add("a1", "approved", "pending");
ok("Approved/Pending imported member -> historical basis", (await approve("a1")) === "ok" && (await row("a1")).membershipBasis === "historical");
ok("…paymentStatus untouched (still 'pending'); finance guard never invoked", (await row("a1")).paymentStatus === "pending");
await add("a2", "pending", "pending", { proof: "old-slip.jpg" });
await db.query(`INSERT INTO "PaymentSubmission"("sourceType","sourceRecordId",status) VALUES ('membership','a2','rejected')`);
const c1 = await counts();
ok("Pending + old proof + rejected submission (Qadri/Sabri pattern) -> Approved historical", (await approve("a2")) === "ok" && (await row("a2")).status === "approved");
ok("…proof, payment status and submission rows unchanged", (await row("a2")).paymentProofUrl === "old-slip.jpg" && (await row("a2")).paymentStatus === "pending" && c1 === await counts());
await add("a3", "rejected", "rejected");
ok("Rejected member -> historical (explicit review)", (await approve("a3")) === "ok");
ok("No finance row created by any historical approval", c0 !== null && (await counts()) === JSON.stringify({ s: 1, f: 0, a: 0 }));

// Denied
for (const st of ["suspended", "expired", "deceased", "inactive"]) { await add("b-" + st, st); ok(`DENY: ${st} member is not restored`, (await approve("b-" + st)) !== "ok"); }
await add("d1", "pending", "pending", { archived: true }); ok("DENY: archived record", (await approve("d1")) !== "ok");
await add("d2", "pending"); ok("DENY: no audit event", (await approve("d2", { audit: false })) !== "ok");
ok("DENY: no approved HistoricalMembership record", (await approve("d2", { record: false })) !== "ok");
ok("DENY: ordinary admin", (await approve("d2", { actor: "ad", role: "admin" })) !== "ok");
ok("DENY: forged role (audit says super_admin, Admin row is admin)", (await approve("d2", { actor: "ad", role: "super_admin" })) !== "ok");
ok("DENY: finance role", (await approve("d2", { actor: "fin", role: "finance_admin" })) !== "ok");
ok("DENY: decision note under 10 characters", (await approve("d2", { reason: "short" })) !== "ok");
ok("DENY: Member No changed in same update", (await approve("d2", { extraSet: `, "memberNo"='CHANGED'` })) !== "ok");
ok("DENY: CNIC changed in same update", (await approve("d2", { extraSet: `, cnic='99999'` })) !== "ok");
ok("DENY: category changed in same update", (await approve("d2", { extraSet: `, "membershipType"='patron'` })) !== "ok");
ok("DENY: payment status smuggled into historical approval", (await approve("d2", { extraSet: `, "paymentStatus"='recorded'` })) !== "ok");
const staleAudit = await db.transaction(async tx => {
  await tx.query(`INSERT INTO "HistoricalMembership"("memberId","sourceType","sourceReference","reviewState") VALUES ('d2','original_register','Reg 2','approved') ON CONFLICT DO NOTHING`);
  await tx.query(`INSERT INTO "MemberAuditLog"("memberId",action,"actorAdminId","actorRole",reason) VALUES ('d2','historical_membership_approved','sa','super_admin','Original register book 2')`);
}).then(() => run(`UPDATE "Member" SET "membershipBasis"='historical',status='approved' WHERE id='d2'`));
ok("DENY: audit event from an earlier transaction cannot be reused", staleAudit !== "ok");
ok("DENY: direct INSERT as historical", (await run(`INSERT INTO "Member"(id,"memberNo",cnic,"membershipBasis",status) VALUES ('d3','D3','1','historical','approved')`)) !== "ok");
ok("DENY: invalid basis value", (await run(`UPDATE "Member" SET "membershipBasis"='vip' WHERE id='x0'`)) !== "ok");
ok("DENY: withdraw historical basis without Super Admin audit", (await run(`UPDATE "Member" SET "membershipBasis"='standard' WHERE id='a1'`)) !== "ok");
ok("DENY: invalid evidence source type", (await run(`INSERT INTO "HistoricalMembership"("memberId","sourceType","sourceReference") VALUES ('x0','guess','Reg 1')`)) !== "ok");
ok("DENY: malformed original date", (await run(`INSERT INTO "HistoricalMembership"("memberId","sourceType","sourceReference","originalAdmissionDate") VALUES ('x0','original_register','Reg 1','12/1998')`)) !== "ok");
ok("DENY: physical delete of member with historical record", (await run(`DELETE FROM "Member" WHERE id='a1'`)) !== "ok");

// New member path (create standard, then approve in same transaction)
const created = await db.transaction(async tx => {
  await tx.query(`INSERT INTO "Member"(id,"memberNo",cnic,status) VALUES ('n1','ARA-2026-09001','33100-1111111-1','pending')`);
  await tx.query(`INSERT INTO "MemberAuditLog"("memberId",action,"actorAdminId","actorRole",reason) VALUES ('n1','historical_member_added','sa','super_admin','Absent from CSV, register 3')`);
  await tx.query(`INSERT INTO "HistoricalMembership"("memberId","sourceType","sourceReference","reviewState") VALUES ('n1','original_register','Reg 3 p2','approved')`);
  await tx.query(`INSERT INTO "MemberAuditLog"("memberId",action,"actorAdminId","actorRole",reason) VALUES ('n1','historical_membership_approved','sa','super_admin','Absent from CSV, register 3')`);
  await tx.query(`UPDATE "Member" SET "membershipBasis"='historical',status='approved',"approvedAt"=now() WHERE id='n1'`);
}).then(() => "ok", e => e.message);
ok("Add Historical Member: create + approve atomically", created === "ok" && (await row("n1")).membershipBasis === "historical");

// After recognition: ordinary profile work and other workflows
ok("Profile edit on historical member saves", (await run(`UPDATE "Member" SET phone='03001234567',"fullName"='Corrected' WHERE id='a2'`)) === "ok");
ok("Withdraw with Super Admin audit is possible (reviewed action)", (await db.transaction(async tx => {
  await tx.query(`INSERT INTO "MemberAuditLog"("memberId",action,"actorAdminId","actorRole",reason) VALUES ('a3','historical_membership_withdrawn','sa','super_admin','Evidence found to be wrong')`);
  await tx.query(`UPDATE "Member" SET "membershipBasis"='standard' WHERE id='a3'`);
}).then(() => "ok", e => e.message)) === "ok");
await add("f1", "pending");
ok("Standard Finance rule intact: 'verified' without Finance approval rejected", (await run(`UPDATE "Member" SET "paymentStatus"='verified' WHERE id='f1'`)).includes("Finance approval"));
await add("f2", "pending");
await run(`UPDATE "Member" SET "paymentProofUrl"='new-online.jpg' WHERE id='f2'`);
ok("New online applicant proof still enters Finance queue", (await db.query(`SELECT count(*)::int c FROM "PaymentSubmission" WHERE "sourceRecordId"='f2' AND status='pending'`)).rows[0].c === 1);

// Rollback step 1 removes only the guards; data stays
ok("Rollback (guards only) runs and keeps historical data", (await run(rollback)) === "ok" && (await row("a1")).membershipBasis === "historical"
  && (await db.query(`SELECT count(*)::int c FROM "HistoricalMembership"`)).rows[0].c >= 3);

const failed = results.filter(p => !p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
