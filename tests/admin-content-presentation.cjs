// GOV-03/14: admin News/Events/Media lists show plain-text previews (never raw HTML), handle Urdu
// direction, and collapse into cards on phones; public titles also use automatic direction.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const admin = fs.readFileSync("src/app/pages/AdminPage.tsx", "utf8");
assert.ok(!admin.includes("{item.body.slice(0, 60)}"), "no raw HTML slice in the news list");
assert.ok(admin.includes("excerptFromHtml(item.body, 110)"), "news preview is plain text");
assert.equal((admin.match(/className="rtable/g) || []).length, 3, "news, events and media lists are responsive tables");
assert.ok((admin.match(/dir="auto"/g) || []).length >= 5, "Urdu titles/previews render right-to-left automatically");
assert.ok(admin.includes('minHeight: 36, minWidth: 36'), "action buttons are touch-sized");
const css = fs.readFileSync("src/styles/responsive-fixes.css", "utf8");
assert.ok(css.includes(".rtable thead { display: none; }") && css.includes("content: attr(data-label)"), "phone card layout with labels");
for (const f of ["src/app/pages/UpdatesPage.tsx", "src/app/pages/MediaPage.tsx", "src/app/components/home/ActivitiesSection.tsx"])
  assert.ok(fs.readFileSync(f, "utf8").includes('dir="auto"'), f + " uses automatic text direction");
console.log("PASS: plain-text admin previews, Urdu direction, responsive card lists and touch-sized actions.");
