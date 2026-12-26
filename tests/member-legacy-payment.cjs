// Source-level contract checks only; run real DB/API tests in isolated staging.
const fs = require("node:fs"), assert = require("node:assert/strict");
const read = p => fs.readFileSync(p, "utf8");
const routes=read("backend/routes/members.ts");
const action=routes.split('router.patch("/:id/recorded-payment"')[1].split('router.patch("/:id",')[0];
assert.match(action,/requireAdmin/); assert.match(action,/FOR UPDATE/); assert.match(action,/historical_payment_recorded/); assert.match(action,/PaymentSubmission/); assert.doesNotMatch(action,/financeTransaction|revenueRecord|sendEmail/);
const sql=read("backend/prisma/migrations/20261214013000_member_legacy_recorded/migration.sql");
assert.match(sql,/pg_current_xact_id/); assert.match(sql,/adm."role" = a."actorRole"/); assert.match(sql,/Final payment verification requires Finance approval/);
const ui=read("src/app/pages/AdminMemberCenterPage.tsx"); assert.match(ui,/recordHistoricalMembershipPayment\(selected.id/); assert.match(ui,/recordHistoricalMembershipPayment\(m.id/);
assert.match(sql,/\$\$ LANGUAGE plpgsql/);

const batch=routes.split('router.post("/historical-payment-register/record"')[1].split('router.patch("/:id/recorded-payment"')[0]; assert.match(batch,/requireSuperAdmin/); assert.match(batch,/FOR UPDATE OF m/); assert.match(batch,/m\."paymentStatus"='pending'/); assert.doesNotMatch(batch,/financeTransaction|revenueRecord|sendEmail/); assert.match(routes,/router.get\("\/historical-payment-register", requireSuperAdmin/);

const receipt=routes.split('router.post("/:id/historical-receipt"')[1].split('async function historicalAcknowledgement')[0]; assert.match(receipt,/requireSuperAdmin/); assert.match(receipt,/pg_advisory_xact_lock/); assert.match(receipt,/historical_receipt_reference_confirmed/); assert.doesNotMatch(receipt,/financeTransaction\.create|revenueRecord\.create/); assert.match(routes,/router.post\("\/:id\/historical-notice",requireSuperAdmin/);

console.log("Historical payment source contract passed; database test runs separately.");

assert.match(routes,/router.get\("\/:id\/historical-receipt-print",requireSuperAdmin/); const store=read("src/app/lib/memberStore.ts"); assert.match(store,/el.textContent=value/); assert.match(read("backend/routes/finance.ts"),/historicalReceiptReferences/); assert.match(read("backend/routes/finance.ts"),/historicalNoticesAccepted/);

const financeNotice=routes.split('router.post("/historical-payment-register/finance-notice"')[1].split("// Bulk confirmation")[0]; assert.match(financeNotice,/requireSuperAdmin/); assert.match(financeNotice,/verifiedAt/); assert.match(financeNotice,/historical_finance_notice_started/); assert.doesNotMatch(financeNotice,/financeTransaction|revenueRecord/);

assert.match(action,/await historicalGuardReady\(tx, submitted\)/); assert.match(batch,/await historicalGuardReady\(\)/); assert.match(routes,/HISTORICAL_SCHEMA_NOT_READY/); assert.match(routes,/pg_catalog\.pg_get_functiondef/);

// AEA-068-SUPERADMIN-SUBMITTED-01: candidate source-level regression only.
const next=read("backend/prisma/migrations/20261219174500_superadmin_submitted_legacy/migration.sql");
assert.match(next,/AEA-068-SUPERADMIN-SUBMITTED-01/);
assert.match(next,/old_status IN \('pending','submitted'\)/);
assert.match(next,/old_status = 'pending' OR a\."actorRole" = 'super_admin'/);
assert.match(next,/old_status = 'submitted' OR "status" IN \('pending','approved'\)/);
assert.match(action,/submitted && who.role !== "super_admin"/);
assert.match(action,/\$\{submitted\} OR "status" IN/);
assert.match(action,/memberWriteFailure\(res, err, "HISTORICAL_RECORD_FAILED"\)/);
assert.match(ui,/error=\{error\} onClose/);
assert.match(ui,/showAlert: false/);
assert.match(store,/options\.showAlert !== false/);
console.log("Super Admin individual historical correction source contract passed.");

const authPolicy=read("backend/middleware/auth.ts");
const adminIndex=read("backend/index.ts");
const adminPage=read("src/app/pages/AdminPage.tsx");
const permissionChart=read("src/app/components/admin/AdminAuthorityOverview.tsx");
assert.match(authPolicy,/requireFinanceAdmin = requireRoles\(ROLE_GATES.finance/);
assert.match(authPolicy,/requireSuperAdmin = requireRoles\(ROLE_GATES.superAdmin/);
assert.match(adminIndex,/app.get\("\/api\/auth\/admin\/authority-matrix", requireSuperAdmin/);
assert.match(adminPage,/role === "super_admin" \? <AdminsTab/);
// GOV-01: new accounts get chosen parts ("Matrimonial office"); an account that already has the manager role keeps it.
const officeAccounts=fs.readFileSync("src/app/components/admin/OfficeAccounts.tsx","utf8"),officeAreas=fs.readFileSync("backend/lib/officeAreas.ts","utf8");
assert.match(officeAccounts,/matrimonial_manager: "Matrimonial Manager/);assert.match(officeAreas,/name: "Matrimonial office", access: all\("matrimonial"\)/);
assert.match(permissionChart,/apiClient<AuthorityMatrix>\("\/auth\/admin\/authority-matrix"/);
assert.match(permissionChart,/not a blanket override or individual action editor/);
console.log("Current server role chart source contract passed.");


const recovery=routes.split('router.post("/:id/historical-reactivation",')[1].split('// DELETE is deliberately implemented')[0];
assert.match(recovery,/requireSuperAdmin/);
assert.match(recovery,/confirmedHistorical: z.literal\(true\)/);
assert.match(recovery,/confirmedStatusCorrection: z.literal\(true\)/);
assert.match(recovery,/FOR UPDATE/);
assert.match(recovery,/conflict\?\.duplicate/);
assert.match(recovery,/conflict\?\.payment/);
assert.match(recovery,/isolationLevel:"Serializable"/);
assert.match(recovery,/historical_membership_reactivated/);
assert.doesNotMatch(recovery,/revenueRecord|financeTransaction\.(create|update|delete)|sendEmail/);
assert.match(ui,/Historical Reactivation/);
assert.match(ui,/restored\.status!=="approved" \|\| restored\.paymentStatus!=="recorded"/);
assert.match(store,/historical-reactivation/);
const recoverySql=read("backend/prisma/migrations/20261220093000_historical_membership_recovery/migration.sql");
assert.match(recoverySql,/AEA-068-HISTORICAL-RECOVERY-02/);
assert.match(recoverySql,/event.xmin = pg_current_xact_id\(\)::xid/);
assert.match(recoverySql,/p\."financeTransactionId" IS NOT NULL/);
assert.match(recoverySql,/NEW\."approvedAt" = \(history\."beforeData"->>'approvedAt'\)::timestamp/);
console.log("Historical reactivation source contract passed; disposable database and API/UI QA required.");

const pendingRecoverySql=read("backend/prisma/migrations/20261220103000_pending_historical_reactivation/migration.sql");
assert.match(pendingRecoverySql,/OLD.status IN \('pending','rejected','deceased'\)/);
assert.match(recovery,/AEA-068-HISTORICAL-RECOVERY-04/);
assert.match(recovery,/\["pending","rejected","deceased"\]\.includes\(current.status\)/);
assert.match(ui,/\["pending","rejected","deceased"\]\.includes\(m.status\)/);
console.log("Pending reactivation source contract passed; earlier approved and recorded evidence still required.");


// Ordinary rejected application retry is a distinct, non-financial transition.
const retry=routes.split('router.post("/:id/resubmit",')[1].split('export default router;')[0];
assert.match(retry,/requireMember/);
assert.match(retry,/member.authUserId!==user.id/);
assert.match(retry,/member.id!==user.id/);
assert.match(retry,/historical\?\.exists \|\| member.paymentStatus==="recorded"/);
assert.match(retry,/payments.length!==1/);
assert.match(retry,/payment.financeTransactionId \|\| payment.cashBookNo/);
assert.match(retry,/FOR UPDATE/);
assert.match(retry,/isolationLevel:"Serializable"/);
assert.match(retry,/resubmitted_for_review/);
assert.match(retry,/UPDATE "PaymentSubmission" SET status='pending'/);
assert.match(retry,/status:"pending",paymentStatus:resultingPayment/);
assert.doesNotMatch(retry,/\.member\.create\(|\.financeTransaction\.create\(|INSERT INTO "PaymentSubmission"\s*\(/);
assert.match(retry,/This is not approval or a new payment/);
const portal=read("src/app/pages/MemberPortalPage.tsx");
assert.match(portal,/Resubmit for Review/);
assert.match(portal,/\/resubmit/);
assert.match(portal,/Your original member number/);
assert.match(ui,/Resubmit for Review/);
assert.match(routes,/MEMBER_PAYMENT_NOT_IN_QUEUE/);
console.log("Ordinary resubmission source contracts passed; API transaction acceptance still required.");

assert.match(retry,/payments.length===0 && member.paymentStatus==="pending" && !member.paymentProofUrl/);
assert.match(retry,/status:"pending",rejectionReason:null/);
assert.match(routes,/MEMBER_HISTORICAL_PROOF_LOCKED/);
console.log("Document-only resubmission and historical proof protection source contracts passed.");

// Explicitly verified incomplete former identity is limited to the same canonical member and category.
const incompleteIdentitySql=read("backend/prisma/migrations/20261220113000_legacy_incomplete_identity_recovery/migration.sql");
assert.match(incompleteIdentitySql,/AEA-068-HISTORICAL-RECOVERY-04/);
assert.match(incompleteIdentitySql,/confirmedLegacyIdentity/);
assert.match(incompleteIdentitySql,/identityReviewReference/);
assert.match(incompleteIdentitySql,/cnicFrontUrl/);
assert.match(incompleteIdentitySql,/cnicBackUrl/);
assert.match(incompleteIdentitySql,/<> 13/);
assert.match(incompleteIdentitySql,/FinanceTransaction/);
assert.match(recovery,/confirmedLegacyIdentity: z.literal\(true\).optional\(\)/);
assert.match(recovery,/identityReviewReference/);
assert.match(ui,/No changes saved. This member is not yet Approved/);
assert.match(store,/confirmedLegacyIdentity:true/);
console.log("Incomplete legacy identity recovery source contract passed; synthetic DB and independent review required.");
