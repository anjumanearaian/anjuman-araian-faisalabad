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
