// GOV-02/05/09: one list of business categories; a rename moves its businesses, the same name joins two.
const assert = require("node:assert/strict"), path = require("path"), esbuild = require("esbuild");
const code = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../backend/lib/businessCategories.ts")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text, m = { exports: {} };
new Function("module", "exports", "require", code)(m, m.exports, require);
const { planCategories: plan, DEFAULT_CATEGORIES } = m.exports, now = ["A one", "B two", "Other"];
assert.equal(new Set(DEFAULT_CATEGORIES.map((c) => c.toLowerCase())).size, DEFAULT_CATEGORIES.length);
for (const live of ["Retail and Wholesale", "Textiles and Clothing", "Industrial Manufacturing & Chemicals", "Healthcare and Medical"]) assert.ok(DEFAULT_CATEGORIES.includes(live), live);
assert.deepEqual(plan([{ was: "A one", name: " A  new " }, { was: "B two", name: "B two" }, { was: null, name: "Solar" }], now), { list: ["A new", "B two", "Solar"], moves: [["A one", "A new"]] });
assert.deepEqual(plan([{ was: "A one", name: "A one" }, { was: "B two", name: "a ONE" }], now), { list: ["A one"], moves: [["B two", "A one"]] });
assert.deepEqual(plan([{ was: "A one", name: "B two" }, { was: "B two", name: "A one" }], now).moves, [["A one", "B two"], ["B two", "A one"]]);
assert.deepEqual(plan([{ was: "A one", name: "A one" }, { was: "Other", name: "Other" }], now), { list: ["A one"], moves: [] });
for (const bad of [[], [{ was: null, name: "x" }], [{ was: null, name: "Other" }], [{ was: "Gone", name: "Gone" }], [{ was: null, name: "<b>bad</b>" }], "x"]) assert.ok(plan(bad, now).error);
console.log("PASS: business categories");
