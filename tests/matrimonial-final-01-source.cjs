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
assert.ok(fs.readFileSync("src/app/pages/MatrimonialMemberOnlyPage.tsx","utf8").includes('title="Matrimonial Help Desk"'));
console.log("Matrimonial FINAL-01 source contract passed (runtime tests still required)");

// Legal intake is a private request flag, not approval to share information.
assert.ok(route.includes("legalAssistanceRequested: z.boolean().optional()"));
assert.ok(route.includes("disclosureAuthorized:false"));
assert.ok(route.includes("- 'legalAssistanceRequested'"));
assert.ok(page.includes("legalAssistanceRequested: form.legalAssistanceRequested"));
assert.ok(fs.readFileSync("src/app/pages/AdminMatrimonialProfilePage.tsx","utf8").includes("legalAssistanceRequested:form.legalAssistanceRequested"));
