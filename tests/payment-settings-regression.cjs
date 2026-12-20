// Isolated payment destination tests. No production requests or payments.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const bundle = path.join(__dirname, `payment-test-${process.pid}.cjs`);
const originalFetch = global.fetch;
const originalStorage = global.sessionStorage;
let handler;
const requests = [];
global.sessionStorage = { getItem: () => null };
global.fetch = async (url, options) => {
  requests.push({ url, options });
  return handler(url, options);
};
const response = (value) => new Response(JSON.stringify(value), { status: 200 });
const account = (id, bankName, accountNo) => ({ id, bankName, accountNo, accountTitle: 'Payment test account' });
const first = account('one', 'Test Bank One', 'TEST11112222');
const second = account('two', 'Test Wallet Two', 'TEST33334444');

(async () => {
  try {
    await esbuild.build({
      stdin: { contents: 'export * from "./src/app/lib/settingsStore"; export * from "./src/app/components/PaymentInstructions";', resolveDir: process.cwd(), loader: 'tsx' },
      outfile: bundle, bundle: true, platform: 'node', format: 'cjs', packages: 'external', jsx: 'automatic',
    });
    const store = require(bundle);
    const render = (status = 'ready') => renderToStaticMarkup(React.createElement(store.PaymentInstructions, {
      settings: store.getSiteSettings(), status, onRetry: () => {}, onSelectMethod: () => {},
    }));

    assert.deepEqual(store.getSiteSettings().paymentMethods, [], 'never show default/demo accounts');
    handler = () => response({ paymentMethods: [first, second] });
    await Promise.all([store.fetchSiteSettings(), store.fetchSiteSettings({ throwOnError: true })]);
    assert.equal(requests.length, 1, 'deduplicate concurrent settings reads');
    assert.equal(requests[0].options.cache, 'no-store', 'request current admin settings');
    assert.match(render(), /TEST11112222/);
    assert.match(render(), /TEST33334444/);
    assert.match(render(), /Account title/);
    assert.match(render(), /Copy number \/ IBAN/);

    let updates = 0;
    const unsubscribe = store.subscribeSiteSettings(() => { updates++; });
    const edited = { ...second, accountNo: 'TEST55556666' };
    handler = (_, options) => response(JSON.parse(options.body));
    await store.updateSiteSettings({ paymentMethods: [edited] });
    assert.equal(updates, 1, 'admin save notifies mounted forms');
    assert.match(render(), /TEST55556666/);
    assert.doesNotMatch(render(), /TEST11112222|TEST33334444/, 'edited and removed accounts disappear');

    // A GET that began before a completed admin save cannot restore old details.
    let releaseRead;
    handler = (_, options) => options.method === 'PUT'
      ? response(JSON.parse(options.body))
      : new Promise((resolve) => { releaseRead = resolve; });
    const staleRead = store.fetchSiteSettings({ throwOnError: true });
    await store.updateSiteSettings({ paymentMethods: [first] });
    releaseRead(response({ paymentMethods: [second] }));
    await staleRead;
    assert.equal(store.getSiteSettings().paymentMethods[0].id, 'one');

    handler = () => response({ paymentMethods: [second] });
    await store.fetchSiteSettings({ throwOnError: true });
    assert.match(render(), /TEST33334444/, 'refresh receives changes made in another session');
    assert.doesNotMatch(render(), /TEST11112222/);

    handler = () => { throw new Error('offline'); };
    await assert.rejects(store.fetchSiteSettings({ throwOnError: true }));
    assert.match(render('error'), /Retry payment details/);
    assert.doesNotMatch(render('error'), /TEST33334444/, 'failed refresh does not display cached payment accounts');
    assert.match(render('loading'), /Loading official payment details/);
    assert.doesNotMatch(render('loading'), /TEST33334444/);

    handler = () => response({ paymentMethods: [] });
    await store.fetchSiteSettings({ throwOnError: true });
    assert.match(render(), /contact the office for deposit instructions/);
    assert.doesNotMatch(render(), /TEST33334444/);

    handler = () => response({ paymentMethods: [
      first, { ...second, accountTitle: '' }, account('demo', 'Demo Bank', '0123456789'),
    ] });
    await store.fetchSiteSettings({ throwOnError: true });
    assert.deepEqual(store.getSiteSettings().paymentMethods, [first], 'incomplete/demo accounts stay hidden');
    unsubscribe();
    console.log('PASS: payment account rendering, admin updates, deletions, concurrent requests, stale-read protection and unavailable-details states.');
  } finally {
    global.fetch = originalFetch;
    global.sessionStorage = originalStorage;
    fs.rmSync(bundle, { force: true });
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });

// Finance member picker regression: independent source wiring and explicit failure/retry state.
// Browser acceptance remains required; these source assertions do not simulate the live session.
const financePageSource=fs.readFileSync("src/app/pages/AdminFinancePage.tsx","utf8");
const financeStoreSource=fs.readFileSync("src/app/lib/financeStore.ts","utf8");
assert.ok(financePageSource.includes("const directory = loadMembers();"));
assert.ok(!financePageSource.includes("fetchFinanceMembers(), fetchFinanceHeads()"));
assert.ok(financePageSource.includes("request === memberRequest.current"));
assert.ok(financePageSource.includes("Member directory unavailable. Retry search without clearing this form."));
assert.ok(financePageSource.includes("!memberLoading&&!memberError"));
assert.ok(financePageSource.includes('setForm(old=>({...old,memberId:""}))'));
assert.ok(financeStoreSource.includes('"/finance/members", { cache: "no-store" }'));
console.log("PASS: finance member search source contracts (browser acceptance pending)");


// Issue #68: generic editing must never downgrade an existing historical
// classification. Source contract only; real API/DB concurrency QA is required.
const memberRouteSource=fs.readFileSync("backend/routes/members.ts","utf8");
const genericMemberPatch=memberRouteSource.split('router.patch("/:id", requireMember,')[1].split('router.post("/:id/change-password"')[0];
assert.ok(genericMemberPatch.includes('else if (current.paymentStatus === "recorded") return void res.status(409)'));
assert.ok(genericMemberPatch.includes('if (updates.paymentStatus === current.paymentStatus) delete updates.paymentStatus'));
assert.ok(genericMemberPatch.includes('WHERE "id"=${id} FOR UPDATE'));
assert.ok(genericMemberPatch.includes('locked.paymentStatus !== current.paymentStatus || locked.paymentStatus === "recorded"'));
assert.ok(genericMemberPatch.indexOf('FOR UPDATE') < genericMemberPatch.indexOf('tx.member.update('));
assert.ok(genericMemberPatch.includes('if (err.message === "MEMBER_PAYMENT_STATE_CHANGED") return void res.status(409)'));
console.log("PASS: historical payment generic-edit source guards (integration acceptance pending)");


// AEA-068 category correction transition policy (synthetic, no DB writes).
// Compile the same pure policy the API calls, then test the transition data.
const categoryPolicySource=fs.readFileSync("backend/lib/membershipCategoryPolicy.ts","utf8");
const categoryModule={exports:{}};
new Function("module","exports",esbuild.transformSync(categoryPolicySource,{loader:"ts",format:"cjs"}).code)(categoryModule,categoryModule.exports);
const {planMembershipCategoryCorrection:planCategory}=categoryModule.exports;
const recordedMember={status:"approved",paymentStatus:"recorded",approvedAt:new Date("2020-01-01T00:00:00Z")};
const historicalCorrection={type:"life",mode:"historical_correction",confirmedHistoricalCategory:true,historicalReference:"Original register page 20"};
assert.equal(planCategory(recordedMember,{type:"life"},false).ok,false,"legacy client cannot silently reset Recorded");
assert.deepEqual(planCategory(recordedMember,historicalCorrection,false),{ok:true,preservedHistorical:true,data:{membershipType:"life"}},"only category changes; approval, Recorded, visibility and consent untouched");
assert.equal(planCategory(recordedMember,{...historicalCorrection,confirmedHistoricalCategory:false},false).ok,false);
assert.equal(planCategory(recordedMember,{...historicalCorrection,historicalReference:" "},false).ok,false);
assert.equal(planCategory(recordedMember,historicalCorrection,true).ok,false,"linked financial evidence must be reconciled");
assert.equal(planCategory({...recordedMember,approvedAt:null},historicalCorrection,false).ok,false);
assert.equal(planCategory({...recordedMember,status:"pending"},historicalCorrection,false).ok,false);
assert.equal(planCategory({...recordedMember,paymentStatus:"submitted"},historicalCorrection,false).ok,false);
assert.equal(planCategory({...recordedMember,paymentStatus:"verified"},historicalCorrection,false).ok,false);
assert.deepEqual(planCategory(recordedMember,{type:"patron",mode:"new_review"},false),{ok:true,preservedHistorical:false,data:{membershipType:"patron",status:"pending",paymentStatus:"pending",showOnWeb:false,showOnPortal:false}},"explicit new fee review remains Pending");
assert.equal(planCategory({...recordedMember,status:"suspended"},historicalCorrection,false).ok,false);
const categoryRoute=memberRouteSource.split('router.patch("/:id/membership-category",requireSuperAdmin,')[1].split('// A single read-only snapshot')[0];
assert.match(categoryRoute,/FOR UPDATE/);
assert.match(categoryRoute,/actor\?\.role!=="super_admin"/);
assert.match(categoryRoute,/locked\.isArchived/);
assert.match(categoryRoute,/planMembershipCategoryCorrection\(current,input,conflict\)/);
assert.match(categoryRoute,/isolationLevel:"Serializable"/);
assert.match(categoryRoute,/historical_membership_category_corrected/);
assert.match(categoryRoute,/financeTransactionId/);
assert.doesNotMatch(categoryRoute,/financeTransaction\.(create|update|delete)|revenueRecord\./);
const categoryUI=fs.readFileSync("src/app/components/admin/ProtectedSummaryActions.tsx","utf8");
assert.match(categoryUI,/Correct previously paid historical category/);
assert.match(categoryUI,/confirmedHistoricalCategory:true/);
assert.match(categoryUI,/reviewType===type/);
console.log("PASS: category correction transition policy and source guards; independent DB/API/UI integration QA still required.");
