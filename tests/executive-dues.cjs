// GOV-03/04/14: Executive dues register — independent synthetic fixtures, no database.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { buildDuesRegister, executiveRoster, duesCsv, yearOf, isExecutivePost } = require("../backend/dist/lib/executiveDues.js");

const members = [
  { id: "a", memberNo: "M-1", fullName: "Cabinet Paid", membershipType: "life", posts: ["General Secretary"], inCabinet: true },
  { id: "b", memberNo: "M-2", fullName: "Exec Partial", membershipType: "life", posts: ["Executive Member"], inCabinet: false },
  { id: "c", memberNo: "M-3", fullName: "Exec Unpaid", membershipType: "ordinary", posts: ["Senior Executive Member"], inCabinet: false },
  { id: "d", memberNo: "M-4", fullName: "Plain Member", membershipType: "life", posts: [], inCabinet: false },
  { id: "e", memberNo: "M-5", fullName: "Payer No Post", membershipType: "life", posts: [], inCabinet: false },
];
const payments = [
  { memberId: "a", amount: 12000, date: "2026-03-01T00:00:00Z", receiptNo: "R-1" },
  { memberId: "a", amount: 12000, date: "2025-06-01T00:00:00Z", receiptNo: "R-0" },
  { memberId: "b", amount: 2000, date: new Date("2026-12-14T00:00:00Z"), receiptNo: "R-2" },
  { memberId: "e", amount: 12000, date: "2027-01-05T00:00:00Z", receiptNo: "R-9" }, // next year: not counted for 2026
];
const attendance = [
  ...["2026-02-01", "2026-05-01", "2026-09-01"].map(d => ({ memberId: "a", meetingDate: d, status: "present" })),
  { memberId: "a", meetingDate: "2025-01-01", status: "present" },          // other year
  { memberId: "b", meetingDate: "2026-02-01", status: "absent" },          // not attended
  { memberId: "b", meetingDate: "2026-05-01", status: "online" },
];

assert.equal(yearOf("2026-09-21"), 2026);
assert.equal(yearOf(new Date("2025-12-31T10:00:00Z")), 2025);
assert.ok(isExecutivePost("Senior Executive Member") && !isExecutivePost("President"));

const roster = executiveRoster(members, payments);
assert.deepEqual(roster.map(r => r.id).sort(), ["a", "b", "c", "e"], "cabinet, executive posts and fee payers; never a plain member");

const reg = buildDuesRegister({ members, payments, attendance, year: 2026, startYear: 2025, fee: 12000 });
const by = Object.fromEntries(reg.rows.map(r => [r.memberId, r]));
assert.equal(by.a.status, "paid"); assert.equal(by.a.balance, 0); assert.equal(by.a.arrears, 0);
assert.equal(by.a.meetingsAttended, 3); assert.equal(by.a.executiveStanding, "active");
assert.deepEqual(by.a.receipts, ["R-1"]);
assert.equal(by.b.status, "partial"); assert.equal(by.b.paid, 2000); assert.equal(by.b.balance, 10000);
assert.equal(by.b.arrears, 12000, "2025 unpaid counts as arrears"); assert.equal(by.b.totalOutstanding, 22000);
assert.equal(by.b.meetingsAttended, 1, "absent is not attendance; online is");
assert.equal(by.c.status, "pending"); assert.equal(by.c.executiveStanding, "fee_pending");
assert.equal(by.e.paid, 0, "a payment dated in another year does not count for this year");
assert.equal(reg.summary.members, 4); assert.equal(reg.summary.paid, 1); assert.equal(reg.summary.partial, 1); assert.equal(reg.summary.pending, 2);
assert.equal(reg.summary.collected, 14000);
assert.deepEqual(reg.years, [2025, 2026]);
assert.equal(reg.rows[0].memberId, "c", "largest outstanding first (two unpaid years)"); assert.equal(by.c.totalOutstanding, 24000);

const fallback = buildDuesRegister({ members, payments, attendance, year: 2026, startYear: 2026, fee: null });
assert.equal(fallback.summary.fee, 12000, "default fee when the Finance head has no amount");
assert.equal(fallback.rows.find(r => r.memberId === "b").arrears, 0, "no arrears before the chosen start year");

const shortAttendance = buildDuesRegister({ members, payments: [{ memberId: "b", amount: 12000, date: "2026-01-01" }], attendance, year: 2026, startYear: 2026, fee: 12000 });
assert.equal(shortAttendance.rows.find(r => r.memberId === "b").executiveStanding, "attendance_short");

const csv = duesCsv(buildDuesRegister({ members: [{ ...members[1], fullName: "=HYPERLINK(\"x\")" }], payments, attendance, year: 2026, startYear: 2026, fee: 12000 }), c => c);
assert.ok(csv.startsWith("\ufeff"), "Excel-friendly BOM");
assert.ok(csv.includes("\"'=HYPERLINK(\"\"x\"\")\""), "spreadsheet formulas are neutralised");

const route = fs.readFileSync("backend/routes/dataHub.ts", "utf8");
assert.ok(!/\.(create|update|upsert|delete)(Many)?\(|\$executeRaw|INSERT |UPDATE |DELETE /.test(route), "data hub routes never write");
assert.ok(route.includes('router.get("/executive-dues", requireDuesAccess') && route.includes('router.get("/health", requireAdmin'), "both views require an admin role");
assert.ok(route.includes("post_created_as_unit"), "flags posts created as units");
const gov = fs.readFileSync("backend/routes/governance.ts", "utf8");
assert.ok(gov.includes('router.post("/roles", requireSuperAdmin') && gov.includes('router.put("/roles/:id", requireSuperAdmin'), "only Super Admin changes the Roles list");
assert.equal((gov.match(/Choose a post from the Roles list/g) || []).length, 2, "create and update assignments both require a listed post");
assert.ok(gov.includes("updateMany({ where: { role: current.designation }, data: { role: data.designation } })"), "rename updates every holder in the same transaction");
assert.ok(!/governanceRoleMaster\.delete/.test(gov), "posts are retired, never deleted");
const index = fs.readFileSync("backend/index.ts", "utf8");
assert.ok(index.includes('app.use("/api/data-hub", dataHubRouter);'));

console.log("PASS: executive roster, year-wise dues, arrears, attendance standing, CSV safety and read-only data hub routes.");
