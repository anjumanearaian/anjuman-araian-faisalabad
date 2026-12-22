// GOV-01/05/14: one hierarchy — Roles list order drives admin, /cabinet and the directory badge.
const path = require("path"), assert = require("assert"), fs = require("fs"), esbuild = require("esbuild");
const code = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../backend/lib/leadership.ts")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text;
const m = { exports: {} }; new Function("module", "exports", "require", code)(m, m.exports, require); const L = m.exports;

const roles = [["President",1],["General Secretary",2],["Senior Vice President - Overseas",3],["Senior Vice President - Legal",4],["Senior Vice President",5],["Vice President",6],["Information Secretary",9],["Finance Secretary",10],["Joint Secretary",11],["Media Coordinator",13],["Chief Election Commissioner",14],["Senior Executive Member",15],["Executive Member",16]];
const order = new Map(roles.map(([d, o]) => [L.key(d), o]));
const row = (id, name, role, unit = "Executive Council / Cabinet", type = "cabinet", rank = 150) => ({ memberId: id, fullName: name, role, rank, unitName: unit, unitType: type });
const rows = [
  row("e1", "Exec One", "Executive Member", undefined, undefined, 1), // low old rank must NOT lift him
  row("p1", "Ahsan", "President"), row("p1", "Ahsan", "President"),   // duplicate post → one card
  row("v1", "Nadeem", "Vice President"),
  row("s3", "Amanat", "Senior Vice President"), row("s1", "Naeem", "Senior Vice President - Overseas"), row("s2", "Mansoor", "Senior Vice President - Legal"),
  row("g1", "Saqib", "General Secretary"), row("f1", "Imtiaz", "Finance Secretary"), row("i1", "Shouq", "Information Secretary"),
  row("c1", "Mushtaq", "Chief Election Commissioner"), row("c1", "Mushtaq", "Chief Election Commissioner", "Election Commission", "committee"),
  row("n1", "Naeem", "Senior Vice President", "Overseas Pakistani", "zone"),
];
const out = L.buildLeadership(rows, order);
const tiers = out.sections.map((s) => s.tier);
assert.deepStrictEqual(tiers, ["president", "general_secretary", "senior_vice_president", "vice_president", "office_bearer", "executive"]);
const names = (t) => out.sections.find((s) => s.tier === t).people.map((p) => p.fullName);
assert.deepStrictEqual(names("president"), ["Ahsan"], "duplicate post shows once");
assert.deepStrictEqual(names("senior_vice_president"), ["Naeem", "Mansoor", "Amanat"], "SVPs in Roles list order");
assert.deepStrictEqual(names("office_bearer"), ["Shouq", "Imtiaz"], "office bearers follow Roles list (Information 9, Finance 10)");
assert.deepStrictEqual(out.election.map((p) => p.fullName), ["Mushtaq"], "Election Commission separate, once");
assert.ok(!out.sections.some((s) => s.people.some((p) => p.role.includes("Election"))), "CEC not inside the cabinet groups");
assert.strictEqual(L.leadershipTier("Senior Vice President - Overseas"), "senior_vice_president");
assert.strictEqual(L.leadershipTier("Vice President"), "vice_president");
assert.strictEqual(L.leadershipTier("Patron-in-Chief"), "patron");

const cab = fs.readFileSync(path.join(__dirname, "../src/app/pages/CabinetPage.tsx"), "utf8");
assert.match(cab, /\/governance\/public\/leadership/); assert.ok(!cab.includes("fetchMemberDirectory"));
const gov = fs.readFileSync(path.join(__dirname, "../backend/routes/governance.ts"), "utf8");
const pub = gov.slice(gov.indexOf('router.get("/public/leadership"'), gov.indexOf('router.get("/public/meetings'));
assert.ok(!/phone|email|cnic|whatsapp|address/i.test(pub), "public leadership returns no contact data");
console.log("leadership-hierarchy: ok");
