// GOV-03/04/05/09/11. Use a fresh local fixture cluster only, after backend compilation.
const assert = require("node:assert/strict");
process.env.VERCEL = "1";
delete process.env.ADMIN_PASSWORD;
delete process.env.BLOB_READ_WRITE_TOKEN;
const jwt = require("jsonwebtoken");
const { PrismaClient } = require("@prisma/client");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const url = process.env.ISSUE68_FIXTURE_URL;
assert.match(url || "", /^postgresql:\/\/fixture@localhost:\d+\/postgres[0-9]*\?host=\/tmp\/pg68[\w-]*$/);
delete process.env.POSTGRES_URL;
delete process.env.POSTGRES_PRISMA_URL;
process.env.DATABASE_URL = url;
process.env.JWT_SECRET = randomUUID();
const db = new PrismaClient();
const email = require("../backend/dist/lib/email");
email.sendEmail = async () => ({ sent: true });
const app = require("../backend/dist/index").default;
const server = app.listen(0, "127.0.0.1");
const applicant = { id: "fixture-owner", role: "applicant", email: "fixture@example.invalid" };
async function request(path, user, status, body, method = "PUT") {
  const res = await fetch("http://127.0.0.1:" + server.address().port + "/api" + path, {
    method: body ? method : "GET",
    headers: { "Content-Type": "application/json", ...(user ? {
      Authorization: "Bearer " + jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "5m" }),
    } : {}) },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, status, path + " returned " + res.status);
  if (path.startsWith("/forms/")) assert.match(res.headers.get("cache-control"), /no-store/);
  return res.json();
}
async function run() {
  await once(server, "listening");
  assert.equal(await db.authUser.count(), 0, "Use an empty synthetic database");
  const roles = {};
  for (const role of ["super_admin", "admin", "welfare_manager", "matrimonial_manager", "content_manager", "finance_secretary", "assistant_finance_secretary"]) {
    const { id } = await db.admin.create({ data: { username: role, role, password: "disabled" } });
    roles[role] = { id, role };
  }
  const list = "/forms/admin/all?page=1";
  await request(list, null, 401);
  for (const user of [applicant, roles.content_manager, roles.matrimonial_manager, roles.finance_secretary,
    roles.assistant_finance_secretary, { ...roles.content_manager, role: "super_admin" }]) await request(list, user, 403);
  await db.authUser.create({ data: { id: applicant.id, email: applicant.email } });
  const base = "http://127.0.0.1:" + server.address().port;
  const auth = user => ({ Authorization: "Bearer " + jwt.sign(user, process.env.JWT_SECRET) });
  const upload = new FormData();
  upload.set("file", new Blob(["%PDF-fixture"], { type: "application/pdf" }), "fixture.pdf");
  upload.set("category", "member-cnicFrontUrl");
  const uploaded = await fetch(base + "/api/upload", { method: "POST", headers: auth(applicant), body: upload });
  assert.equal(uploaded.status, 200);
  const documentUrl = (await uploaded.json()).url;
  assert.match(documentUrl, /^\/api\/files\//);
  for (const [user, status] of [[null, 401], [applicant, 200], [{ ...applicant, id: "other" }, 403],
    [roles.content_manager, 403], [roles.finance_secretary, 403], [roles.welfare_manager, 200]]) {
    const response = await fetch(base + documentUrl, { headers: user ? auth(user) : {} });
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  const confidential = await db.storedFile.create({ data: { category: "matrimonial-photo", originalName: "test",
    mimeType: "image/png", data: Buffer.from("fixture"), size: 7 } });
  assert.equal((await fetch(base + "/api/files/" + confidential.id)).status, 404);
  const draft = { data: { form: { fullName: "Fixture Person", cnic: "private" } }, completion: 27 };
  const path = "/forms/membership";
  await request(path, roles.admin, 403);
  await request(path, applicant, 400, { ...draft, paymentStatus: "verified" });
  await request(path, applicant, 400, { ...draft, status: "submitted" });
  await request(path, applicant, 200, draft);
  assert.equal(await request(path, { ...applicant, id: "other" }, 200), null);
  const saved = (await request(list, roles.welfare_manager, 200)).items[0];
  assert.deepEqual(saved.data, { fullName: "Fixture Person" });
  assert.equal(saved.submittedAt, null);
  const file = "/api/files/synthetic";
  const registration = { email: applicant.email, fullName: "Fixture Person", fatherName: "Fixture Parent",
    cnic: "00000-0000000-0", dob: "1990-01-01", gender: "other", phone: "00000000000",
    address: "Fixture Street", city: "Lahore", district: "Lahore", province: "Punjab",
    occupation: "Testing", education: "Testing", membershipType: "annual",
    photoUrl: file, cnicFrontUrl: file, cnicBackUrl: file, paymentProofUrl: file };
  const member = await request("/members/register", applicant, 201, registration, "POST");
  await request(path, applicant, 409, draft);
  const submitted = await request(path, { id: member.id, role: "member" }, 200);
  assert.equal(submitted.id, saved.id);
  assert.equal(submitted.status, "submitted");
  assert.ok(submitted.submittedAt);
  const selection = { ids: [member.id] };
  await request("/members/export", roles.welfare_manager, 403, selection, "POST");
  const [exported] = await request("/members/export", roles.admin, 200, selection, "POST");
  assert.equal(exported.id, member.id);
  for (const key of ["password", "authUserId", "cnicFrontUrl", "paymentProofUrl"]) assert.ok(!(key in exported));
  await db.admin.update({ where: { id: roles.admin.id }, data: { role: "content_manager" } });
  await request("/members/export", roles.admin, 403, selection, "POST");
  await db.admin.update({ where: { id: roles.admin.id }, data: { role: "admin" } });
  const memberPath = "/members/" + member.id;
  await request(memberPath, roles.content_manager, 403, { city: "Test" }, "PATCH");
  await request(memberPath, roles.welfare_manager, 403, { paymentStatus: "verified" }, "PATCH");
  await request(memberPath + "/status", roles.welfare_manager, 400, { status: "approved" }, "PATCH");
  await request(memberPath, roles.welfare_manager, 200, { city: "Karachi" }, "PATCH");
  await request(memberPath, roles.welfare_manager, 200, { children: [{ fullName: "Synthetic Child" }] }, "PATCH");
  await request(memberPath, roles.welfare_manager, 409, { city: "Rollback", children: [] }, "PATCH");
  assert.equal((await db.member.findUnique({ where: { id: member.id } })).city, "Karachi");
  assert.equal(await db.memberChild.count(), 1);
  await request(memberPath + "/audit", roles.welfare_manager, 403);
  const audit = await request(memberPath + "/audit", roles.super_admin, 200);
  assert.ok(audit.some(r => r.action === "admin_correction" && r.actorAdminId === roles.welfare_manager.id));
  assert.ok(audit.every(r => !Object.hasOwn(r.afterData || {}, "password")));
  const payments = await db.$queryRaw`SELECT status, "submittedAt", "memberId" FROM "PaymentSubmission"
    WHERE "sourceRecordId" = ${member.id} AND "sourceType" = 'membership'`;
  assert.equal(payments.length, 1);
  assert.equal(payments[0].status, "pending");
  assert.equal(payments[0].memberId, member.id);
  assert.equal(await db.financeTransaction.count(), 0);
  const row = (await request("/forms/admin/all", roles.admin, 200))[0];
  assert.equal(row.finalRecord.memberNo, member.memberNo);
  assert.equal(row.paymentSubmittedAt, payments[0].submittedAt.toISOString());
  assert.equal(row.paymentApprovedAt, null);
  // Simulate an already-cleared fixture without calling an external provider.
  await db.member.update({ where: { id: member.id }, data: { paymentStatus: "verified" } });
  const approved = await request(memberPath + "/status", roles.welfare_manager, 200, { status: "approved" }, "PATCH");
  assert.equal(approved.status, "approved");
  assert.ok(approved.receipt.receiptNo);
  const history = await request(memberPath + "/audit", roles.super_admin, 200);
  assert.ok(history.some(r => r.action === "status_approved" && r.actorAdminId === roles.welfare_manager.id));
  // GOV-03/06: member and applicant sessions resolve to the same candidate account.
  const portal = { role: "member", id: member.id };
  const directory = "/matrimonial/published";
  await request(directory, null, 401);
  await request(directory, roles.content_manager, 403);
  const candidate = { name: "Private", age: "30", gender: "female", city: "Private City",
    profession: "Teaching", education: "University", familyBackground: "Private", requirements: "",
    contact: "Private", photoUrl: "/private", status: "approved", paymentStatus: "verified", showOnPortal: true };
  const own = await db.matrimonial.create({ data: { ...candidate, gender: "male", authUserId: applicant.id } });
  const target = await db.matrimonial.create({ data: candidate });
  const hidden = await db.matrimonial.create({ data: candidate });
  await db.$executeRaw`UPDATE "Matrimonial" SET "candidateConsent"=true,
    "privacyData"='{"broadLocation":false}'::jsonb WHERE id IN (${own.id}, ${target.id})`;
  for (const user of [applicant, portal]) {
    const listing = await request(directory, user, 200);
    assert.equal(listing.viewer.requesterProfileId, own.id);
    assert.deepEqual(listing.profiles.map(p => p.id), [target.id]);
    assert.equal(listing.profiles[0].city, "");
    for (const key of ["name", "contact", "photoUrl", "requirements", "authUserId"]) assert.ok(!(key in listing.profiles[0]));
  }
  const unpaid = await db.matrimonial.create({ data: { ...candidate, status: "pending", paymentStatus: "submitted" } });
  await request("/matrimonial/" + unpaid.id + "/status", roles.matrimonial_manager, 409,
    { status: "approved", paymentStatus: "verified" }, "PATCH");
  assert.equal((await db.matrimonial.findUnique({ where: { id: unpaid.id } })).paymentStatus, "submitted");
  const matches = "/matrimonial/matches?profileId=" + encodeURIComponent(own.id);
  for (const [consent, payment] of [[false, "verified"], [true, "submitted"]]) {
    await db.$executeRaw`UPDATE "Matrimonial" SET "candidateConsent"=${consent},
      "paymentStatus"=${payment}, "lastMatchedAt"=NULL WHERE id=${own.id}`;
    for (const user of [applicant, portal]) await request(matches, user, 409);
    const [row] = await db.$queryRaw`SELECT "lastMatchedAt" FROM "Matrimonial" WHERE id=${own.id}`;
    assert.equal(row.lastMatchedAt, null);
  }
  for (const payment of ["received", "verified"]) {
    await db.$executeRaw`UPDATE "Matrimonial" SET "candidateConsent"=true,
      "paymentStatus"=${payment} WHERE id=${own.id}`;
    assert.ok((await request(matches, applicant, 200)).matches.some(p => p.id === target.id));
  }
  const match = "/matrimonial/match-requests";
  const payload = { requesterProfileId: own.id, targetProfileId: target.id };
  await request(match, portal, 403, { ...payload, targetProfileId: hidden.id }, "POST");
  await request(match, { ...applicant, id: "other" }, 403, payload, "POST");
  assert.equal((await request(match, portal, 201, payload, "POST")).status, "pending_admin");
  await request(match, applicant, 409, payload, "POST");
  assert.equal((await request(match + "/mine", portal, 200)).requests.length, 1);
  await db.formDraft.createMany({ data: Array.from({ length: 501 }, (_, i) => ({
    authUserId: applicant.id, formType: "matrimonial:" + i, data: {},
  })) });
  const ids = new Set();
  let cursor = "";
  do {
    const page = await request(list + "&cursor=" + cursor, roles.super_admin, 200);
    for (const item of page.items) { assert.ok(!ids.has(item.id)); ids.add(item.id); }
    cursor = page.nextCursor;
  } while (cursor);
  assert.equal(ids.size, 502);
  const summary = "/finance/summary?from=2026-01-02&to=2026-01-02";
  await request(summary, roles.welfare_manager, 403);
  await request("/finance/summary?to=2026-02-30", roles.finance_secretary, 400);
  assert.equal((await request(summary, roles.finance_secretary, 200)).count, 0);
  for (const [amount, direction, date, status] of [
    [0.1, "credit", 1], [0.2, "credit", 1], [0.1, "debit", 1], [4, "credit", 2], [6, "credit", 1, "void"]]) {
    await db.financeTransaction.create({ data: { transactionNo: randomUUID(), type: "test", amount,
      direction, status, partyName: "Fixture", category: "Test", transactionDate: new Date(Date.UTC(2026, 0, date, 19)) } });
  }
  assert.deepEqual(await request(summary, roles.assistant_finance_secretary, 200),
    { credits: 0.3, debits: 0.1, balance: 0.2, count: 3 });
  console.log("PASS #68 synthetic HTTP + PostgreSQL integration");
}
run().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => {
  server.close();
  await db.$disconnect();
  await require("../backend/dist/lib/prisma").default.$disconnect();
});
