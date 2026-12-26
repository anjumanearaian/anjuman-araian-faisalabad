// AEA-68 / GOV-02/03/04/11: fee rules without a database. The approval flow itself runs in tests/independent-e2e.
const assert = require("node:assert/strict"), fs = require("node:fs"), esbuild = require("esbuild");
const load = (f) => { const m = { exports: {} }; new Function("module", "exports", "require", esbuild.buildSync({ entryPoints: [f], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text)(m, m.exports, require); return m.exports; };
const F = load("backend/lib/membershipFees.ts"), M = load("backend/lib/matrimonialBaselinePolicy.ts"), C = load("backend/lib/membershipCategory.ts");
const by = (list, type) => list.find((t) => t.type === type);
// The list saved on the live site today keeps exactly the fees people pay today.
const live = F.readMembershipFees([
  { id: "t1", type: "ordinary", name: "Annual Member", fee: "Rs. 9,999 / year" }, { id: "t2", type: "life", name: "Life Member", fee: "Rs. 3,000 once" },
  { id: "t3", type: "patron", name: "Patron", fee: "Rs. 25,000 once" }, { id: "t4", type: "overseas", name: "Overseas Member", fee: "$100 / year" }, { id: "t5", type: "overseas_life", name: "Overseas Lifetime Member", fee: "USD — set price" }]);
assert.deepEqual(live.map((t) => [t.type, t.amount, t.currency, t.fee]), [["ordinary", 1000, "PKR", "Rs. 1,000 / year"], ["life", 3000, "PKR", "Rs. 3,000 once"], ["overseas", 100, "USD", "$100 / year"], ["overseas_life", null, "USD", "To be set"]]);
assert.deepEqual(F.applicantFees(live).map((t) => t.type), ["ordinary", "life", "overseas"], "a category without a fee is not offered");
assert.deepEqual(F.readMembershipFees(live), live, "reading a saved list again changes nothing");
const input = (list) => list.map(({ id, fee, incomeHead, ...t }) => t);
const plan = (change) => F.planMembershipFees(live, change(input(live)));
const extra = { type: "", name: "Patron-in-Chief", description: "", eligibility: "", amount: 100000, currency: "PKR", frequency: "once", months: null, onForm: false, active: true };
const added = plan((l) => [...l, extra]); assert.ok(added.ok);
const patron = by(added.tiers, "c_patron_in_chief");
assert.deepEqual([patron.incomeHead, patron.fee, F.termMonths(patron)], ["Patron-in-Chief Membership Fee", "Rs. 100,000 once", null]);
assert.equal(by(plan((l) => [...l, { ...extra, name: "Student Member", frequency: "months", months: 6 }]).tiers, "c_student").fee, "Rs. 100,000 / 6 months");
assert.equal(plan((l) => [...l, { ...extra, name: "Gulf Member", currency: "USD", amount: 50 }]).tiers.at(-1).type, "overseas_c_gulf");
assert.ok(C.isOverseasCategory("overseas_c_gulf") && !C.isOverseasCategory("c_student"));
for (const [bad, why] of [[(l) => l.slice(1), "delete"], [(l) => [...l, { ...extra, name: "annual member" }], "same name"], [(l) => [...l, { ...extra, amount: 0 }], "zero"], [(l) => [...l, { ...extra, amount: 10.5 }], "part rupee"], [(l) => [...l, { ...extra, amount: null }], "no fee"], [(l) => [...l, { ...extra, frequency: "months", months: null }], "no months"],
  [(l) => l.map((t) => ({ ...t, currency: "USD" })), "currency"], [(l) => l.map((t) => ({ ...t, active: false })), "all closed"], [(l) => [...l, { ...extra, type: "c_unknown" }], "unknown"]]) assert.equal(plan(bad).ok, false, why);
assert.equal(F.planMembershipFees(added.tiers, input(added.tiers).map((t) => (t.type === "c_patron_in_chief" ? { ...t, name: "Chief" } : t))).ok, false, "a printed receipt name stays");
assert.equal(C.canonicalMembershipType("c_patron_in_chief"), "c_patron_in_chief"); assert.equal(C.canonicalMembershipType("corporate"), null);
assert.equal(C.membershipLabel("c_patron_in_chief"), "Patron In Chief Member");
// Business packages: today's fees until an approved head says otherwise.
assert.deepEqual(F.readBusinessFees().map((b) => b.price), ["Rs. 1,000 / year", "Rs. 5,000 / year", "Rs. 15,000 / year"]);
assert.equal(F.readBusinessFees([{ name: "Business Directory vip Listing", defaultAmount: 20000, notes: null }])[2].amount, 20000);
const shops = F.readBusinessFees(), shopPlan = (change) => F.planBusinessFees(shops, change(shops.map((b) => ({ ...b }))));
assert.ok(shops.every((b) => b.memberAmount === b.amount && b.active), "an old record keeps its one price for everyone");
const gold = { key: "", name: "Gold Partner", amount: 30000, memberAmount: 10000, benefits: "Interview\n\n Banner ", featured: true, homepage: true, active: true };
const more = shopPlan((l) => [...l, gold]); assert.ok(more.ok, more.error);
assert.deepEqual([more.packages[3].key, more.packages[3].incomeHead, more.packages[3].benefits], ["p_gold_partner", "Business Directory Gold Partner Listing", "Interview\nBanner"]);
assert.deepEqual(F.readBusinessFees(null, more.packages), more.packages, "the saved record reads back the same");
const gift = shopPlan((x) => x.map((b) => (b.key === "basic" ? { ...b, memberAmount: 0 } : b))); assert.ok(gift.ok, "0 is a price: the package is free");
const kept = F.readBusinessFees(null, JSON.parse(JSON.stringify(gift.packages))).find((b) => b.key === "basic"); assert.deepEqual([kept.memberAmount, kept.memberPrice, kept.amount > 0], [0, "Free", true], "free stays free after it is saved");
assert.equal(F.readBusinessFees(null, [{ key: "basic", amount: 900 }]).find((b) => b.key === "basic").memberAmount, 900, "an old record without a member price has one price for both");
assert.equal(shopPlan((x) => x.map((b) => (b.key === "basic" ? { ...b, memberAmount: -1 } : b))).ok, false);
const best = F.planBusinessFees(shops, F.SUGGESTED_PACKAGES); assert.ok(best.ok);
assert.deepEqual(best.packages.map((p) => F.packageFeatures(p).map((x) => Number(x.on)).join("")), ["11000000", "11111011", "11111111"], "Basic is a page and a simple card only");
assert.deepEqual([...best.packages].sort((a, b) => F.packageOrder(b) - F.packageOrder(a)).map((p) => p.key), ["vip", "premium", "basic"]);
assert.deepEqual(best.packages.map(F.cardStyle), ["basic", "premium", "vip"], "three card designs");
assert.deepEqual(best.packages.map(F.isTopPackage), [false, false, true]);
assert.deepEqual(F.readBusinessFees(null, best.packages), best.packages, "an empty benefits box stays empty");
for (const [bad, why] of [[(l) => l.slice(1), "deleted"], [(l) => [...l, { ...gold, memberAmount: 40000 }], "member pays more"], [(l) => [...l, { ...gold, amount: 0 }], "zero"], [(l) => [...l, { ...gold, name: "vip sponsor" }], "same name"], [(l) => l.map((b) => ({ ...b, active: false })), "all closed"], [(l) => [...l, { ...gold, key: "p_unknown" }], "unknown"]]) assert.equal(shopPlan(bad).ok, false, why);
assert.equal(F.planBusinessFees(more.packages, more.packages.map((b) => ({ ...b, name: b.key === "p_gold_partner" ? "Silver" : b.name }))).ok, false, "a receipt name stays");
for (const f of ["backend/routes/businesses.ts", "backend/routes/revenue.ts", "src/app/lib/businessStore.ts"]) assert.ok(!/15,?000/.test(fs.readFileSync(f, "utf8")), f + " must not hold a fee");
// Matrimonial free service, Pakistan dates.
const r = { member: 5000, nonMember: 15000 }, fee = (x, member, day) => M.matrimonialQuote({ ...r, ...x }, member, day).fee;
const dated = { freeFrom: "2027-01-01", freeUntil: "2027-01-31", freeScope: "all" };
assert.deepEqual(["2026-12-31", "2027-01-01", "2027-01-31", "2027-02-01"].map((d) => fee(dated, false, d)), [15000, 0, 0, 15000], "starts and ends by itself");
assert.ok(M.freeScheduled(dated, "2026-12-31") && !M.freeScheduled(dated, "2027-01-01"));
assert.deepEqual([fee({ freeOpen: true, freeScope: "members" }, true, "2035-01-01"), fee({ freeOpen: true, freeScope: "members" }, false, "2035-01-01")], [0, 15000]);
assert.deepEqual([fee({ freeOpen: true, freeScope: "non_members" }, true, "2027-01-01"), fee({ freeOpen: true, freeScope: "non_members" }, false, "2027-01-01")], [5000, 0]);
// One writer only.
const read = (f) => fs.readFileSync(f, "utf8"), put = read("backend/index.ts").split('app.put("/api/settings"')[1].split("const createData")[0];
assert.ok(!/membershipTiers:|matrimonialPackages:/.test(put), "a general settings save cannot change fees");
assert.ok(!/siteSettings\.(update|upsert)/.test(read("backend/routes/fees.ts") + read("backend/routes/finance.ts")));
assert.equal((read("backend/routes/fees.ts").match(/router\.(get|post)\("\/", requireFinanceAdmin/g) || []).length, 2);
console.log("PASS: fee categories, fee history rules, free periods and single-writer checks.");
