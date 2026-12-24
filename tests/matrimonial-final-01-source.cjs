// GOV-03/07/09/11: source regression checks only, not runtime acceptance.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const page = fs.readFileSync("src/app/pages/MatrimonialPage.tsx","utf8");
const route = fs.readFileSync("backend/routes/matrimonial.ts","utf8");
assert.ok(!page.includes('encodeURIComponent(draftType)\u007d\u0060).catch(() => null)'));
assert.ok(page.includes("if (requestedId && !existing) throw"));
assert.ok(page.includes("loadedForm.current === form"));
assert.ok(page.includes("if (!hydrated.current || initializing || saving || !validate())"));
assert.ok(route.includes("if(body.profileId&&(!existing||existing.authUserId!==user.id))"));
assert.doesNotMatch(route,/createMatrimonialProfilePdf|approvalAttachments|submittedPdf/);
assert.ok(fs.readFileSync("src/app/pages/MatrimonialMemberOnlyPage.tsx","utf8").includes('title={t.matrimonial_title}')&&fs.readFileSync("backend/lib/siteContentDefaults.ts","utf8").includes('"value": "Matrimonial Help Desk"'));
console.log("Matrimonial FINAL-01 source contract passed (runtime tests still required)");

// Legal intake is a private request flag, not approval to share information.
assert.ok(route.includes("legalAssistanceRequested: z.boolean().optional()"));
assert.ok(route.includes("disclosureAuthorized:false"));
assert.ok(route.includes("- 'legalAssistanceRequested'"));
assert.ok(page.includes("legalAssistanceRequested: form.legalAssistanceRequested"));
assert.ok(fs.readFileSync("src/app/pages/AdminMatrimonialProfilePage.tsx","utf8").includes("legalAssistanceRequested:form.legalAssistanceRequested"));

const caseReport=fs.readFileSync("src/app/pages/CaseReport.tsx","utf8");
assert.ok(route.includes("legalAssistanceRequested:jsonValue(p.profileData).legalAssistanceRequested===true"));
assert.ok(caseReport.includes('filter==="legal_requested"?c.active&&c.legalAssistanceRequested===true'));
assert.ok(caseReport.includes('filter==="finance_review"?c.paid<c.fee'));
assert.ok(caseReport.includes("PKR {c.fee} · {c.payment}<br/>Paid {c.paid} · Due {c.fee-c.paid}"));
assert.ok(caseReport.includes("A legal request is not a referral or permission to share data."));

const draftRoute=fs.readFileSync("backend/routes/formDrafts.ts","utf8");
assert.ok(draftRoute.includes("draftRevisionMatches(expectedRevision,existing?.updatedAt??null)"));
assert.ok(draftRoute.includes("canAccessPrivateDraft(userId,formType)"));
assert.ok(page.includes("expectedRevision:draftRevision.current"));
assert.ok(page.includes("draftBusy.current||draftFailed.current||submitting.current"));

// MAT-APP-01 / UX-01A (GOV-02/03/09/11): source contract, not runtime acceptance.
const editor=fs.readFileSync("src/app/pages/AdminMatrimonialProfilePage.tsx","utf8");
const store=fs.readFileSync("src/app/lib/matrimonialStore.ts","utf8");
assert.ok(route.includes('router.get("/",requireMatrimonialAdmin'));
assert.ok(route.includes('const profile=await rawProfile(id);if(!profile)return void res.status(404)'));
assert.ok(store.includes('/matrimonial?id=${encodeURIComponent(id)}'));
assert.ok(store.includes('response.profiles?.find(p => p.id === id)'));
assert.ok(!editor.includes('fetchAllMatrimonials(1,100)'));
assert.ok(editor.includes('loadedProfile?.id !== id'));
assert.ok(editor.includes('confirmed=await fetchAdminMatrimonial(id)'));
assert.ok(editor.includes('confirmed.status!==payload.status'));
assert.ok(editor.includes('photoVisibility:v.photoVisibility||"admin_only"'));
assert.ok(editor.includes('broadLocation:v.broadLocation===true'));
assert.ok(editor.includes('form.status === "approved" && loadedProfile?.status!=="approved"'));
assert.ok(route.includes('Payment review belongs to Finance.'));
console.log("MAT-APP-01 source assertions passed; browser/API acceptance remains required.");

// GOV-03/09/11: registry access and review navigation, source assertions only.
const registry=fs.readFileSync("src/app/pages/AdminMatrimonialPage.tsx","utf8");
assert.ok(registry.includes("Promise.allSettled([fetchEveryMatrimonial"));
assert.ok(registry.includes('if(p.status==="fulfilled")setProfiles(p.value.data)'));
assert.ok(registry.includes("Open case · فائل کھولیں"));
assert.ok(!registry.includes('target="_blank"'));

// GOV-03/04/09/11: common server preflight and decision, scoped A4 rules.
assert.ok(route.includes("approvalBlockers:await currentApprovalBlockers(prisma,id,profile"));
assert.ok(route.includes("const blockers=await currentApprovalBlockers(tx,id,current"));
const officePrint=fs.readFileSync("src/app/pages/AdminMatrimonialPrintPage.tsx","utf8");
assert.ok(officePrint.includes("@page{size:A4;margin:12mm}"));
assert.ok(officePrint.includes(".mat-office-print .print-sheet{box-shadow:none!important;width:100%!important"));
assert.ok(fs.readFileSync(".github/workflows/stability-security-gate.yml","utf8").includes("node tests/matrimonial-admin-http.cjs"));

// GOV-03/04/09/11: single registry action and role-aware prospective fee review.
assert.ok(!registry.includes('>Edit</Link>'));
assert.ok(registry.includes("#matrimonial-intake"));
assert.ok(editor.includes('id="case-approval"'));
assert.ok(editor.includes('id="case-verification"'));
const rateUI=fs.readFileSync("src/app/components/admin/fees/shared.tsx","utf8");
assert.ok(rateUI.includes("{proposal.canApprove && <button"));
const cashUI=fs.readFileSync("src/app/components/admin/MatrimonialCashIntake.tsx","utf8");
assert.ok(cashUI.includes('id="matrimonial-intake"'));

// GOV-03/04/09/12: central navigation and aggregate-only monitoring source contract.
const centralAdmin=fs.readFileSync("src/app/components/admin/CentralAdminOverview.tsx","utf8");
const centralFinanceRoute=fs.readFileSync("backend/routes/finance.ts","utf8");
const centralPage=fs.readFileSync("src/app/pages/AdminPage.tsx","utf8");
assert.ok(centralFinanceRoute.includes('router.get("/central-overview", requireSuperAdmin'));
assert.ok(centralFinanceRoute.includes('singleSuperAdminMode:singleSuperAdminMode(),members,matrimonial,business,forms,payments,matMail,financeMail'));
assert.ok(centralPage.includes('role==="super_admin" && <CentralAdminOverview/>'));
assert.ok(centralAdmin.includes('id="central-notifications"'));
assert.ok(centralAdmin.includes('SMTP acceptance does not confirm inbox delivery'));
assert.ok(centralAdmin.includes('rows==null?null:'));

// GOV-02/04/09/12: canonical rate placement and one receipt mode per entry.
const financePage=fs.readFileSync("src/app/pages/AdminFinancePage.tsx","utf8");
assert.ok(!financePage.includes("<MatrimonialFeePolicy"));
const feesPanel=fs.readFileSync("src/app/components/admin/fees/FeesPanel.tsx","utf8");
assert.ok(feesPanel.includes('id="matrimonial-rate-list"')&&feesPanel.includes("<MatrimonialFeePolicy "),"old links to the matrimonial fee still work");
assert.ok(centralPage.includes('<FeesPanel place="settings"')&&financePage.includes('<FeesPanel place="finance" canEdit={["admin","super_admin"].includes(role||"")}/>'),"one fee record: the Admin proposes in Settings or Finance, a different officer approves");
assert.ok(financePage.includes('hidden={workspace!=="finance-queue"}'));
assert.ok(financePage.includes('entryMode==="matrimonial"&&!editingId?<MatrimonialCashIntake'));
assert.ok(centralFinanceRoute.includes('if(slip.created)await notifyFinanceReview(slip.row.id)'));

assert.ok(centralFinanceRoute.includes("Use the existing case-linked matrimonial payment workflow, not general revenue."));
assert.ok(cashUI.includes("No payment means no slip."));

// GOV-03/04/09/11: ERP-style workspaces on the actual pages.
assert.ok(financePage.includes('title="Pending verification"'));
assert.ok(financePage.includes('onOpen={()=>drillLedger("credit")}'));
assert.ok(financePage.includes('selectedPaymentId'));
assert.ok(financePage.includes('Back to queue'));
assert.ok(financePage.indexOf('{error&&')<financePage.indexOf('id="finance-overview"'));
assert.ok(registry.includes('useState<"overview"|"profiles"|"requests"|"reports"|"share"|"concerns">("overview")'));
assert.ok(registry.includes('onOpen={()=>openRegistry("pending")}'));
assert.ok(registry.includes('tab==="reports"&&<CaseReport/>'));

// GOV-03/04/09/11: keep list, entry and history separate; no new deletion path.
assert.ok(financePage.includes('accountAction==="create"&&'));
assert.ok(financePage.includes('accountAction==="transfer"&&'));
assert.ok(financePage.includes('accountAction==="history"&&'));
assert.ok(financePage.includes('View account'));
assert.ok(!registry.includes('setViewing(p)'));
assert.ok(editor.includes('aria-label="Case sections"'));
assert.ok(editor.includes("Approval blocked: complete the listed checks."));

// GOV-03/04/05/09/11: consolidated account controls and truthful registration status.
assert.ok(centralFinanceRoute.includes('router.patch("/custodians/:id",requireSuperAdmin'));
assert.ok(centralFinanceRoute.includes("Account has linked transactions or transfers."));
assert.ok(!centralFinanceRoute.includes("financeCustodian.upsert("));
assert.ok(financePage.includes('accountAction==="archive"&&'));
assert.ok(financePage.includes('Save account details'));
assert.ok(editor.includes("Legacy office/family case: consent reconciliation required"));
assert.ok(fs.readFileSync("src/app/pages/MatrimonialMemberOnlyPage.tsx","utf8").includes("Do not create a duplicate application."));
assert.ok(fs.readFileSync("src/app/pages/MatrimonialPage.tsx","utf8").includes('aria-label="Registration progress"'));

// GOV-03/04/09/11: evidence-only legacy consent and immutable origin on office edits.
assert.ok(route.includes('router.post("/legacy-consent/acknowledge",requireMember,candidateAccount'));
assert.ok(route.includes('ownershipGranted:false,approvalGranted:false'));
assert.ok(route.includes('latest?.id!==offer.id'));
assert.ok(route.includes('sameCandidateRevision(offer.details.revision,p.updatedAt)'));
assert.ok(route.includes('candidate_consent_renewal_required'));
assert.ok(route.includes('CASE WHEN ${existingOfficeEdit} THEN "applicationSource"'));
assert.ok(route.includes('Legacy case ownership must be reconciled separately'));
assert.ok(editor.includes('<LegacyConsentOffice'));

// GOV-03/09/11: internal office decision remains independent of final approval.
assert.ok(route.includes('router.post("/:id/office-processing",requireMatrimonialAdmin'));
assert.ok(route.includes('approvalGranted:false,matchingGranted:false,financeCleared:false'));
assert.ok(route.includes('if(state.accepted)return state'));
assert.ok(editor.includes('Accept for office processing'));

// GOV-03/09/11: custom values, one height control, private summary document.
assert.ok(page.includes("<OtherChoice"));
assert.ok(editor.includes("<OtherChoice"));
assert.ok(page.includes("<HeightFeetInches"));
assert.ok(route.includes("function unspecifiedOther"));
assert.ok(route.includes('router.get("/mine/:id/submission-summary",requireMember,candidateAccount'));
assert.ok(route.includes('router.get("/:id/submission-summary",requireMatrimonialAdmin'));
assert.ok(route.includes("p.authUserId!==actor.id"));
assert.ok(route.includes("Historical signed declaration recorded"));

// GOV-03/09/11: shared custom choices in all three active business form routes.
for(const name of ["BusinessSubmitVerifiedPage","AdminBusinessCreatePage","AdminBusinessCenterPage"]){const src=fs.readFileSync("src/app/pages/"+name+".tsx","utf8");assert.ok(src.includes('<OtherChoice label="Business category"'));assert.ok(src.includes("unresolvedOther"));}
const businessChoiceRoute=fs.readFileSync("backend/routes/businesses.ts","utf8");assert.ok(businessChoiceRoute.includes("function businessOtherMissing"));assert.ok(businessChoiceRoute.includes("businessOtherMissing(req.body,previous)"));

// GOV-03/09/11: focused admin workspaces and visible document actions.
assert.ok(editor.includes('hidden={editing&&(caseTab==="review"||caseTab==="documents")}'));
assert.ok(editor.includes('id="case-documents"'));
assert.ok(page.includes('<ProtectedSummaryActions autoPrepare'));
const documentActions=fs.readFileSync("src/app/components/admin/ProtectedSummaryActions.tsx","utf8");
assert.ok(documentActions.includes('disabled={!file||busy}'));
assert.ok(documentActions.includes('if(!file||!allowShare)return'));

// GOV-03/09/11: default declaration-only A4 view and separate consent-controlled sharing.
assert.ok(officePrint.includes('useState<"declaration"|"full">("declaration")'));
assert.ok(officePrint.includes('Print declaration / Save PDF'));
assert.ok(officePrint.includes('className={"mat-office-print "+(printMode==="declaration"'));
assert.ok(officePrint.includes('declaration-only .annexure{page-break-before:auto'));
assert.ok(officePrint.includes('initialChannel="group"'));
assert.ok(officePrint.includes('allowShare={false}'));
assert.ok(officePrint.includes('Unsigned draft AEA-MAT-V5.1-DRAFT-01'));
