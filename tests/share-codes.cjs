// GOV-14: codes are fixed for ever because they are printed; these values must never change.
const assert = require("node:assert/strict"), esbuild = require("esbuild");
const m = { exports: {} }; new Function("module", "exports", "require", esbuild.buildSync({ entryPoints: ["backend/lib/shortCodes.ts"], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text)(m, m.exports, require);
const { albumCode, albumKey, cleanCode, codeText, interviewCode, shortCode, SHORT_CODE } = m.exports;
assert.equal(shortCode("60900af9-57dc-4490-a6aa-b31f95202bc1"), "60900af9");
for (const c of [shortCode("old-id"), albumCode("a"), interviewCode("a")]) assert.match(c, SHORT_CODE);
assert.deepEqual([albumCode("family-gala-2026__2026-09-18"), interviewCode("i_1")], ["5193393d", "37feff99"]);
assert.notEqual(albumCode("a"), interviewCode("a"));
assert.deepEqual([codeText("1a2b3c4d"), cleanCode(" 1A2B-3C4D ")], ["1A2B-3C4D", "1a2b3c4d"]);
assert.equal(albumKey({ title: "Family Gala 2026", date: "2026-09-18T00:00" }), "family-gala-2026__2026-09-18", "links to old albums still work");
assert.notEqual(albumKey({ title: "پہلا البم", date: "2026-09-18" }), albumKey({ title: "دوسرا البم", date: "2026-09-18" }));
console.log("PASS: short codes.");

// Shared mobile internet: public reads have their own higher limit; nothing private or changing does.
const lim = { exports: {} }; new Function("module", "exports", "require", esbuild.buildSync({ entryPoints: ["backend/middleware/rateLimiter.ts"], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text)(lim, lim.exports, require);
for (const p of ["/settings", "/__proxy__businesses__published", "/files/60900af9-57dc-4490-a6aa-b31f95202bc1", "/__proxy__content__published"]) assert.ok(lim.exports.isPublicRead("GET", p), p);
for (const [m, p] of [["POST", "/settings"], ["GET", "/businesses"], ["GET", "/__proxy__businesses__offer__AEA-AAAAAA"], ["GET", "/fees"], ["GET", "/__proxy__matrimonial__card__AAF-MAT-1"], ["GET", "/__proxy__auth__admin"], ["GET", "/members"], ["GET", "/content"]]) assert.ok(!lim.exports.isPublicRead(m, p), m + p);
console.log("PASS: public reading limit.");

// Every form that sends data is protected; sign-in, files and counters are not.
process.env.DATABASE_URL ||= "postgresql://unused:unused@127.0.0.1:1/unused"; // never opened here
const g = { exports: {} }; new Function("module", "exports", "require", esbuild.buildSync({ entryPoints: ["backend/middleware/submissionGuard.ts"], bundle: true, write: false, format: "cjs", platform: "node", external: ["@prisma/client"] }).outputFiles[0].text)(g, g.exports, require);
const wait = (p, m = "POST", t = "application/json") => g.exports.guardSeconds(m, p, t);
for (const p of ["/api/finance/transactions", "/api/members/register", "/api/content", "/api/governance/meetings", "/api/some-future-form"]) assert.equal(wait(p), 60, p);
for (const p of ["/api/businesses/submit", "/api/messages", "/api/matrimonial/submit"]) assert.equal(wait(p), 600, p);
for (const p of ["/api/auth/admin/login", "/api/members/login", "/api/visits", "/api/upload", "/api/matrimonial/private-upload", "/api/fees"]) assert.equal(wait(p), 0, p);
assert.deepEqual([wait("/api/content", "GET"), wait("/api/content", "POST", "multipart/form-data; boundary=x")], [0, 0]);
assert.notEqual(g.exports.submissionKey("a", "/api/x", { n: 1 }), g.exports.submissionKey("b", "/api/x", { n: 1 }), "another person is another sender");
console.log("PASS: duplicate submission rules.");
