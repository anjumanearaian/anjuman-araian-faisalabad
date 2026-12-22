// GOV-05/09: admin can restore archived posts and bodies; bodies are never hard-deleted; every change is audited and visible.
const fs = require("fs"), path = require("path"), assert = require("assert");
const g = fs.readFileSync(path.join(__dirname, "../backend/routes/governance.ts"), "utf8");
const del = g.slice(g.indexOf('router.delete("/units/:id"'), g.indexOf('router.post("/units/:id/restore"'));
assert.ok(!/organizationUnit\.delete\(/.test(del), "bodies are archived, never deleted");
for (const [route, action] of [['router.delete("/units/:id"', "unit_archived"], ['router.post("/units/:id/restore"', "unit_restored"], ['router.delete("/assignments/:id"', "assignment_archived"], ['router.post("/assignments/:id/restore"', "assignment_restored"], ['router.put("/assignments/:id"', "assignment_updated"]]) {
  const i = g.indexOf(route); assert.ok(i > 0, route);
  assert.ok(g.slice(i, i + 1600).includes(`"${action}"`), route + " is audited as " + action);
  assert.match(g.slice(i, i + 120), /requireAdmin/, route + " needs an admin");
}
assert.match(g, /"role_created"/); assert.match(g, /"role_retired"/);
const r = g.slice(g.indexOf('router.post("/assignments/:id/restore"'), g.indexOf('router.get("/audit"'));
assert.match(r, /Restore the body/); assert.match(r, /activeRoleTitle\(before\.role\)/, "restore checks the post is still in the Roles list");
assert.match(g, /router\.get\("\/audit", requireAdmin/);
const ops = fs.readFileSync(path.join(__dirname, "../src/app/pages/AdminOperationsCenterPage.tsx"), "utf8");
assert.match(ops, /restoreAndReload\("assignment"/); assert.match(ops, /restoreAndReload\("unit"/);
assert.match(ops, /tab === "history"/); assert.match(ops, /downloadCsv\("change-history"/);
console.log("governance-restore-history: ok");
