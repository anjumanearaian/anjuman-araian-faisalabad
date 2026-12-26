// GOV-04/05: today's dollar rate. The internet is a stub here; the list of days is kept in memory.
const assert = require("node:assert/strict"), fs = require("node:fs"), esbuild = require("esbuild");
const days = new Map(); let answers = [], asked = 0, now = Date.parse("2026-12-26T10:00:00Z");
const prisma = {
  $queryRaw: async (_s, day) => { const d = [...days.keys()].filter((k) => k <= day && Date.parse(day) - Date.parse(k) < 8 * 864e5).sort().pop(); return d ? [{ day: d, ...days.get(d) }] : []; },
  $executeRaw: async (q, day, rate) => { const office = q.join("?").includes("'office'"); if (office || !days.has(day)) days.set(day, { rate, source: office ? "office" : "internet" }); },
};
const built = esbuild.buildSync({ entryPoints: ["backend/lib/dollarRate.ts"], bundle: true, write: false, platform: "node", format: "cjs", external: ["./prisma"] }).outputFiles[0].text;
const m = { exports: {} }; new Function("module", "exports", "require", built)(m, m.exports, (n) => (n === "./prisma" ? { default: prisma, __esModule: true } : require(n)));
const { dollarRate, rateOn, setDollarRate, inRupees, believable } = m.exports;
Date.now = () => now; globalThis.fetch = async () => { asked++; const a = answers.shift(); if (!a) throw Error("no internet"); return { ok: true, json: async () => a }; };
const main = (PKR) => ({ result: "success", base_code: "USD", rates: { PKR } }), second = (pkr) => ({ usd: { pkr } });
(async () => {
  assert.equal(inRupees(20, 276.536167), 5531); assert.equal(inRupees(100, 280), 28000); assert.equal(inRupees(20, 278.05), 5561, "never less than the fee, and no rounding mistake");
  for (const wrong of [NaN, 0, 2, 9000, Infinity]) assert.equal(believable(wrong), false); assert.equal(believable(400, 280), false); assert.equal(believable(285, 280), true);
  assert.equal(await dollarRate(), null, "no internet and nothing saved: only the dollars show"); const first = asked; await dollarRate(); assert.equal(asked, first, "a failed list is not asked again and again");
  now += 21 * 60000; answers = [main(276.536167)]; assert.deepEqual(await Promise.all([dollarRate(), dollarRate()]), Array(2).fill({ day: "2026-12-26", rate: 276.5362, byOffice: false })); assert.equal(asked, first + 1, "asked once for all");
  await dollarRate(); assert.equal(asked, first + 1, "and once a day");
  now += 864e5; answers = [main(900), second(277)]; assert.equal((await dollarRate()).rate, 277, "a jump is not used, the second list is");
  await setDollarRate(prisma, 281.5, "office"); assert.deepEqual(await dollarRate(), { day: "2026-12-27", rate: 281.5, byOffice: true });
  now += 864e5; answers = []; assert.equal((await dollarRate()).day, "2026-12-27", "the last saved rate stays when the internet fails");
  assert.equal((await rateOn("2026-12-26")).rate, 276.5362, "an earlier payment keeps its own day"); assert.equal(await rateOn("2027-01-20"), null, "an old rate is not used");
  const server = fs.readFileSync("backend/index.ts", "utf8"); assert.match(server, /app\.put\("\/api\/dollar-rate", requireFinanceAdmin/); assert.match(server, /"dollar_rate_set"/);
  console.log("PASS: the dollar rate comes once a day, a wrong jump is refused, the office can write its own, and each payment keeps its day.");
})().catch((e) => { console.error(e); process.exit(1); });
