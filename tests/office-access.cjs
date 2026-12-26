// GOV-01/09: every office address belongs to a part, and a limited account is refused everywhere else.
const assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), esbuild = require("esbuild"), root = path.join(__dirname, "..");
const code = esbuild.buildSync({ entryPoints: [path.join(root, "backend/lib/officeAreas.ts")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text, m = { exports: {} };
new Function("module", "exports", "require", code)(m, m.exports, require);
const { OFFICE_AREAS, powersOf, powerFor, decides, editedRecord, cleanAccess, can, officeDecision: d, mayOpenDocument } = m.exports;
// Closed for every limited account on purpose: backups, accounts of the office, the authority list and the timed job.
const CLOSED = /^(online-backup|direct-backup|office-accounts(?!\/me)|auth\/admin\/authority-matrix|automation)(\/|$)/;
// Addresses of a signed-in member about the own shop. An office account is never such a member, so it is refused there.
const MEMBER = /^(shop\/(seller|mine)|coupons\/(mine|number\/x1\/use))(\/|$)/;
const index = fs.readFileSync(path.join(root, "backend/index.ts"), "utf8"), files = Object.fromEntries([...index.matchAll(/import (\w+) from "\.\/routes\/(\w+)"/g)].map((x) => [x[1], x[2]]));
const routes = [...index.matchAll(/app\.(get|post|put|patch|delete)\("\/api\/([^"]+)"/g)].map((x) => [x[1], x[2]]);
for (const [, base, name] of index.matchAll(/app\.use\("\/api\/([\w-]+)", (\w+)\)/g)) { if (!files[name]) continue;
  for (const x of fs.readFileSync(path.join(root, "backend/routes", files[name] + ".ts"), "utf8").matchAll(/router\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]+)["'`]/g)) routes.push([x[1], (base + x[2]).replace(/\/$/, "")]); }
assert.ok(routes.length > 150, "the address list was read: " + routes.length);
const all = Object.fromEntries(OFFICE_AREAS.map((a) => [a.key, ["see", "edit", "approve", "remove"]])), unknown = [];
for (const [method, p] of routes) { const url = p.replace(/:\w+/g, "x1"), full = d(all, method, url); if (CLOSED.test(url)) assert.notEqual(full, "yes", url); else if (full === "no" && !MEMBER.test(url)) unknown.push(method + " " + p); }
assert.deepEqual(unknown, [], "each address needs a part in officeAreas.ts");
// One part never opens another part's private address.
const one = (key, ...powers) => ({ [key]: powers.length ? powers : powersOf(key) });
for (const [key, method, p] of [["matrimonial", "GET", "matrimonial/x1"], ["matrimonial", "POST", "matrimonial-lifecycle"], ["members", "GET", "members/admin/all"], ["members", "GET", "forms/admin/all"], ["finance", "GET", "finance/ledger"], ["finance", "POST", "fees"], ["business", "PUT", "businesses/x1"], ["bazaar", "PUT", "shop/admin/items/x1"], ["content", "POST", "content"], ["website", "PUT", "settings"], ["website", "PUT", "site-parts"], ["governance", "GET", "governance/meetings"], ["messages", "GET", "messages/x1"]]) {
  for (const a of OFFICE_AREAS) assert.equal(d(one(a.key), method, p) === "yes", a.key === key, `${a.key} at ${method} ${p}`);
  if (method !== "GET") assert.equal(d(one(key, "see"), method, p), "see_only", p); }
assert.equal(d(one("matrimonial"), "GET", "settings"), "visitor"); assert.equal(d(one("content"), "GET", "something-new"), "no"); assert.equal(d({}, "GET", "members/x1"), "no");
assert.deepEqual(cleanAccess({ governance: ["edit", "nonsense"], backup: ["see"], finance: "work", members: [] }), { governance: ["see", "edit"], members: ["see"] }); assert.deepEqual(cleanAccess("x"), {});
assert.deepEqual(cleanAccess({ finance: ["remove"], matrimonial: ["remove"] }), { matrimonial: ["see", "remove"] }, "a power that a part does not have is not kept");
assert.ok(can(null, "finance", "approve") && !can({}, "finance") && can({ finance: ["see"] }, "finance") && !can({ finance: ["see"] }, "finance", "work") && can({ finance: ["see", "edit"] }, "finance", "work"));
// Each switch alone: seeing, correcting, approving and removing.
for (const [power, method, p] of [["edit", "PUT", "matrimonial/x1"], ["approve", "PATCH", "matrimonial/x1/status"], ["approve", "PATCH", "matrimonial/match-requests/x1/admin"], ["remove", "DELETE", "matrimonial/x1"], ["approve", "PATCH", "members/x1/status"], ["approve", "PATCH", "member-changes/x1/review"], ["edit", "PATCH", "members/x1"], ["remove", "PATCH", "businesses/x1/archive"], ["approve", "PATCH", "businesses/x1/status"], ["remove", "DELETE", "shop/admin/items/x1"], ["approve", "PATCH", "shop/admin/sellers/x1"], ["approve", "PUT", "site-parts"], ["edit", "PUT", "settings"], ["approve", "PATCH", "finance/payment-submissions/x1/review"], ["edit", "POST", "finance/transactions"], ["see", "POST", "finance/report"], ["edit", "PATCH", "messages/x1/status"], ["approve", "PUT", "governance/meetings/x1/finalize-minutes"], ["remove", "POST", "governance/units/x1/restore"]]) {
  assert.equal(powerFor(method, p), power, method + " " + p); const area = OFFICE_AREAS.find((a) => d(one(a.key), method, p) === "yes").key;
  for (const q of powersOf(area)) assert.equal(d(one(area, ...new Set(["see", q])), method, p) === "yes", q === power || power === "see", `${area} ${q} at ${method} ${p}`); }
assert.equal(powerFor("POST", "matrimonial-lifecycle", { action: "complete_connection" }), "approve");
// A decision hidden inside an ordinary form.
assert.deepEqual(editedRecord("PUT", "businesses/x1"), { table: "Business", id: "x1" }); assert.equal(editedRecord("GET", "members/x1"), null);
assert.ok(decides({ status: "approved" }, { status: "pending" }) && decides({ status: "approved" }, null) && decides({ showOnPortal: true }, { showOnPortal: false }));
assert.ok(!decides({ status: "approved", city: "Lahore" }, { status: "approved" }) && !decides({ status: "pending" }, { status: "approved" }) && !decides({ city: "Lahore" }, null) && !decides({ status: "pending", isFeatured: false }, null));
assert.ok(mayOpenDocument(null, "finance-x") && !mayOpenDocument(one("members"), "finance-x") && !mayOpenDocument(one("matrimonial"), "member-cnic"));
console.log(`PASS: office access, ${routes.length} addresses`);
