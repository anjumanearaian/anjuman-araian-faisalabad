// GOV-01/09: every office address belongs to a part, and a limited account is refused everywhere else.
const assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), esbuild = require("esbuild"), root = path.join(__dirname, "..");
const code = esbuild.buildSync({ entryPoints: [path.join(root, "backend/lib/officeAreas.ts")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text, m = { exports: {} };
new Function("module", "exports", "require", code)(m, m.exports, require);
const { OFFICE_AREAS, cleanAccess, can, officeDecision: d, mayOpenDocument } = m.exports;
// Closed for every limited account on purpose: backups, accounts of the office, the authority list and the timed job.
const CLOSED = /^(online-backup|direct-backup|office-accounts(?!\/me)|auth\/admin\/authority-matrix|automation)(\/|$)/;
// Addresses of a signed-in member about the own shop. An office account is never such a member, so it is refused there.
const MEMBER = /^(shop\/(seller|mine)|coupons\/(mine|number\/x1\/use))(\/|$)/;
const index = fs.readFileSync(path.join(root, "backend/index.ts"), "utf8"), files = Object.fromEntries([...index.matchAll(/import (\w+) from "\.\/routes\/(\w+)"/g)].map((x) => [x[1], x[2]]));
const routes = [...index.matchAll(/app\.(get|post|put|patch|delete)\("\/api\/([^"]+)"/g)].map((x) => [x[1], x[2]]);
for (const [, base, name] of index.matchAll(/app\.use\("\/api\/([\w-]+)", (\w+)\)/g)) { if (!files[name]) continue;
  for (const x of fs.readFileSync(path.join(root, "backend/routes", files[name] + ".ts"), "utf8").matchAll(/router\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]+)["'`]/g)) routes.push([x[1], (base + x[2]).replace(/\/$/, "")]); }
assert.ok(routes.length > 150, "the address list was read: " + routes.length);
const all = Object.fromEntries(OFFICE_AREAS.map((a) => [a.key, "work"])), unknown = [];
for (const [method, p] of routes) { const url = p.replace(/:\w+/g, "x1"), full = d(all, method, url); if (CLOSED.test(url)) assert.notEqual(full, "yes", url); else if (full === "no" && !MEMBER.test(url)) unknown.push(method + " " + p); }
assert.deepEqual(unknown, [], "each address needs a part in officeAreas.ts");
// One part never opens another part's private address.
const one = (key, level = "work") => ({ [key]: level });
for (const [key, method, p] of [["matrimonial", "GET", "matrimonial/x1"], ["matrimonial", "POST", "matrimonial-lifecycle"], ["members", "GET", "members/admin/all"], ["members", "GET", "forms/admin/all"], ["finance", "GET", "finance/ledger"], ["finance", "POST", "fees"], ["business", "PUT", "businesses/x1"], ["bazaar", "PUT", "shop/admin/items/x1"], ["content", "POST", "content"], ["website", "PUT", "settings"], ["website", "PUT", "site-parts"], ["governance", "GET", "governance/meetings"], ["messages", "GET", "messages/x1"]]) {
  for (const a of OFFICE_AREAS) assert.equal(d(one(a.key), method, p) === "yes", a.key === key, `${a.key} at ${method} ${p}`);
  if (method !== "GET") assert.equal(d(one(key, "see"), method, p), "see_only", p); }
assert.equal(d(one("matrimonial"), "GET", "settings"), "visitor"); assert.equal(d(one("content"), "GET", "something-new"), "no"); assert.equal(d({}, "GET", "members/x1"), "no");
assert.deepEqual(cleanAccess({ governance: "work", backup: "work", finance: "all" }), { governance: "work", members: "see" }); assert.deepEqual(cleanAccess("x"), {});
assert.ok(can(null, "finance", "work") && !can({}, "finance") && can({ finance: "see" }, "finance") && !can({ finance: "see" }, "finance", "work"));
assert.ok(mayOpenDocument(null, "finance-x") && !mayOpenDocument(one("members"), "finance-x") && !mayOpenDocument(one("matrimonial"), "member-cnic"));
console.log(`PASS: office access, ${routes.length} addresses`);
