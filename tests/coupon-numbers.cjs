// GOV-03/09: how a typed or scanned coupon number is read.
const assert = require("node:assert/strict"), path = require("path"), esbuild = require("esbuild");
const code = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../backend/lib/couponTypes.ts")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text, m = { exports: {} };
new Function("module", "exports", "require", code)(m, m.exports, require);
const { readSerial, COUPON_SERIAL } = m.exports, good = "AEA-F5HFKR-0007-K7M2";
for (const v of [good, " aea f5hfkr 0007 k7m2 ", "F5HFKR-0007-K7M2", "AEAF5HFKR0007K7M2", "https://anjumanearaian.org/coupon/" + good + "?x=1"]) assert.equal(readSerial(v), good, v);
assert.equal(readSerial("AEA-F5HFKR-10234-2345"), "AEA-F5HFKR-10234-2345");
for (const v of ["", null, "AEA-F5HFKR", "AEA-F5HFKR-0007", "AEA-F5HFKR-07-K7M2", "x".repeat(200)]) assert.equal(readSerial(v), null, String(v));
assert.ok(COUPON_SERIAL.test(good));
console.log("PASS: coupon numbers");
