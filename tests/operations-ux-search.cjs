// GOV-05/14: Operations Center usability, CSV downloads and the one site-wide search rule.
const fs = require("fs"), path = require("path"), assert = require("assert");
const r = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const esbuild = require("esbuild");

// 1) CSV helper: formulas neutralised, quotes escaped
const out = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../src/app/lib/csvDownload.ts")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text;
const load = (code) => { const m = { exports: {} }; new Function("module", "exports", "require", code)(m, m.exports, require); return m.exports; };
const csv = load(out);
assert.strictEqual(csv.csvCell("=HYPERLINK(1)"), `"'=HYPERLINK(1)"`);
assert.strictEqual(csv.csvCell("-5"), `"'-5"`);
assert.strictEqual(csv.csvCell('say "hi"'), '"say ""hi"""');
assert.strictEqual(csv.csvCell(null), '""');
assert.strictEqual(csv.toCsv(["a", "b"], [[1, "x"]]), '"a","b"\r\n"1","x"');

// 2) Multi-word search: every word must match, in any order, list narrows as words are added
const ss = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../src/app/lib/smartSearch.ts")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text;
const S = load(ss);
const rec = ["Dr. M Ahsanul Haq", "AAF0001", "President", "Executive Council / Cabinet"];
assert.ok(S.smartSearchMatch(rec, "ahsan"));
assert.ok(S.smartSearchMatch(rec, "haq president"));
assert.ok(S.smartSearchMatch(rec, "president haq cabinet"));
assert.ok(!S.smartSearchMatch(rec, "haq treasurer"), "an extra unmatched word narrows it out");

// 3) No plain single-phrase searches left in the screens that were converted
for (const f of ["src/app/pages/BusinessPage.tsx", "src/app/pages/NewsPage.tsx", "src/app/pages/UpdatesPage.tsx", "src/app/pages/AdminBusinessCenterPage.tsx", "src/app/pages/AdminLeadershipCenterPage.tsx", "src/app/pages/AdminMatrimonialPage.tsx", "src/app/pages/AdminMatrimonialManualMatchPage.tsx", "src/app/pages/AdminMemberCenterPage.tsx", "src/app/components/MatrimonialPortalDirectory.tsx", "src/app/components/admin/HistoricalMembersPanel.tsx", "src/app/components/admin/DataHubPanels.tsx"])
  assert.match(r(f), /smartSearchMatch\(/, f + " uses the shared search");
assert.match(r("backend/routes/members.ts"), /q\.split\(\/\\s\+\/\)\.filter\(Boolean\)\.slice\(0, 6\)/, "referral search is word by word");

// 4) Operations Center
const ops = r("src/app/pages/AdminOperationsCenterPage.tsx");
for (const name of ["members-and-posts", "roles-list", "cabinets-committees-zones", "meetings", "overseas-chapters", "finance-ledger"]) assert.ok(ops.includes(`downloadCsv("${name}"`), "CSV for " + name);
assert.match(ops, /document\.title = `\$\{TAB_TITLES\[tab\]\}/, "browser title follows the tab");
assert.match(ops, /searchParams\.set\("tab", tab\)/, "address keeps the tab");
assert.match(r("src/app/App.tsx"), /pageOwnsTitle === "1"/, "site metadata does not overwrite the page title");
assert.ok(!r("src/app/App.tsx").includes("AdminRoleAssignmentEditor"), "duplicate injected Edit button removed");
assert.ok(!fs.existsSync(path.join(__dirname, "../src/app/components/admin/AdminRoleAssignmentEditor.tsx")));
assert.match(ops, /function DocMenu/); assert.ok(!/Notice PDF<\/button>/.test(ops), "meeting documents live in one menu");
assert.match(ops, /className="ops-warn">Duplicate/, "duplicate posts are flagged");
assert.match(ops, /countryOptions\.filter\(\(x\)=>x\.code!=="PK"\)/, "Pakistan is not an overseas chapter");
assert.match(ops, /td small\{display:block/, "secondary text on its own line");
console.log("operations-ux-search: ok");
