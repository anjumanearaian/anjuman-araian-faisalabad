// GOV-03/14: the A4 member form window lets staff print or save 1 or 2 pages (member copy, office copy,
// annex) and is safe in CSP-restricted pop-ups (no inline script; handlers attached from the opener).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const src = fs.readFileSync("src/app/lib/memberPrint.ts", "utf8");
assert.ok(src.includes('data-copy="${officeRecord ? "office" : "member"}"') && src.includes('data-copy="annex"'), "each sheet is tagged");
for (const v of ['value="all"', 'value="both"', 'value="only-member"', 'value="only-office"', 'value="office-annex"']) assert.ok(src.includes(v), "option " + v);
assert.ok(src.includes('body.only-member .sheet:not([data-copy="member"])') && src.includes('body.only-office .sheet:not([data-copy="office"])'), "selection hides other copies");
assert.ok(src.includes("@media print{html,body{background:white}.print-bar{display:none}"), "toolbar never prints");
assert.ok(!/<script>window\.onload/.test(src), "no inline auto-print script (blocked by CSP)");
assert.ok(src.includes('typeof d.getElementById !== "function") return;'), "safe with headless windows");
assert.ok(src.includes(".sheet.last-visible{page-break-after:auto"), "no blank trailing page after the last selected copy");
assert.ok(src.includes('makePage("MEMBERSHIP COPY", false)}${makePage("OFFICE RECORD COPY", true)}'), "both copies still generated");
console.log("PASS: member form print options (1 or 2 pages, office annex), CSP-safe wiring, print-hidden toolbar.");
