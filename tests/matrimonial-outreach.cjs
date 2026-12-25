// AEA-MAT-03 / GOV-03/09/14: rishta alerts, document stamp, link previews, fee-save feedback.
const fs = require("fs"), path = require("path"), assert = require("assert"), esbuild = require("esbuild");
const root = path.join(__dirname, "..");
const load = (file, extra = {}) => { const code = esbuild.buildSync({ entryPoints: [path.join(root, file)], bundle: true, write: false, format: "cjs", platform: "node", external: ["sharp", "./prisma", "../lib/prisma", "@prisma/client"] }).outputFiles[0].text; const m = { exports: {} }; new Function("module", "exports", "require", code)(m, m.exports, (x) => extra[x] || require(x)); return m.exports; };
const r = (f) => fs.readFileSync(path.join(root, f), "utf8");

(async () => {
  // 1) Stamp: right categories, images become stamped JPEG of the same size, PDFs untouched
  const W = load("backend/lib/watermark.ts");
  assert.strictEqual(W.stampKindFor("member-cnicFrontUrl:owner"), "document");
  assert.strictEqual(W.stampKindFor("matrimonial-cnic"), "document");
  assert.strictEqual(W.stampKindFor("matrimonial-photo"), "photo");
  assert.strictEqual(W.stampKindFor("finance-receipt"), "document");
  assert.strictEqual(W.stampKindFor("content-image"), null, "public content photos are not stamped");
  let sharp = null; try { sharp = require("sharp"); } catch {}
  if (sharp) {
    const src = await sharp({ create: { width: 640, height: 400, channels: 3, background: "#dde" } }).png().toBuffer();
    const out = await W.stampImage(src, "image/png", "document");
    assert.ok(out.stamped && out.mimeType === "image/jpeg");
    const meta = await sharp(out.data).metadata(); assert.deepStrictEqual([meta.width, meta.height], [640, 400]);
  } else console.log("(sharp not installed locally — image stamping checked in CI)");
  assert.strictEqual((await W.stampImage(Buffer.from("%PDF-1.4"), "application/pdf", "document")).stamped, false);
  const idx = r("backend/index.ts"), mat = r("backend/routes/matrimonial.ts");
  assert.match(idx, /stampImage\(Buffer\.from\(file\.data\), file\.mimeType, kind\)/, "/api/files stamps private documents");
  assert.match(mat, /const served=await stampImage\(/, "rishta private files are stamped");
  assert.match(mat, /stampImage\(Buffer\.from\(f\.data\),f\.mimeType,"photo"\)/, "photo shown after mutual consent is stamped");
  assert.match(r("backend/lib/watermark.ts"), /require\("sharp"\)/, "static require so the deploy includes the library");
  assert.match(r("package.json"), /"sharp": "0\.35\.6"/);

  // 2) Alerts: no personal details; WhatsApp numbers normalised; only Super Admin edits recipients
  const A = load("backend/lib/matrimonialAlerts.ts", { "./prisma": {}, "./email": { MASTER_EMAIL: "office@example.org", emailFrame: (t, b) => b, sendEmail: async () => ({ sent: true }) } });
  const card = { profileCode: "AAF-MAT-1A2B3C4D", gender: "female", age: "27", city: "Faisalabad", education: "MBA", profession: "Banker", url: "https://anjumanearaian.org/rishta/AAF-MAT-1A2B3C4D" };
  const en = A.shareText(card, "en");
  assert.match(en, /AAF-MAT-1A2B3C4D/); assert.match(en, /girl's rishta profile is available on the platform/);
  // Owner, 25 Dec 2026: the Anjuman is not looking for a match itself; height in feet and inches; the wanted area; no weight; no signs that WhatsApp breaks.
  for (const lang of ["ur", "en"]) { const t = A.shareText({ ...card, heightCm: 176, weightKg: 70, memberFile: false, maritalStatus: "Never Married", preferredCity: "Any area" }, lang); assert.ok(!/درکار|تصدیق|verif|سینٹی| cm|kg|وزن/i.test(t) && !/[\u{10000}-\u{10FFFF}\uFE0F]/u.test(t), t); assert.ok(lang === "ur" ? t.includes("5 فٹ 9 انچ") && t.includes("پلیٹ فارم") && t.includes("کوئی بھی علاقہ") && t.includes("غیر شادی شدہ") : t.includes("5 ft 9 in") && t.includes("Area: Any area")); }
  assert.ok(!/\b03\d{9}\b|@/.test(en));
  assert.strictEqual(A.waTo("0300 1234567", "x"), "https://wa.me/923001234567?text=x");
  assert.strictEqual(A.waTo("12", "x"), null);
  assert.match(mat, /Only the Super Admin can change alert recipients\./);
  assert.match(mat, /alertNewProfile\(id\)/); assert.match(mat, /if\(status==="approved"&&!wasShared\)\{try\{const r=await alertShareReady\(id\)/);
  const alerts = r("backend/lib/matrimonialAlerts.ts");
  assert.ok(!/p\.name|\.contact\b|cnic/i.test(alerts.replace(/never includes[^\n]*/i, "").replace(/Name, phone, CNIC and photos are not included/, "")), "alerts never read name/contact/CNIC");

  // 3) Link previews: default thumbnail in the page, crawler rewrites before the app catch-all, safe HTML
  assert.match(r("index.html"), /property="og:image" content="https:\/\/anjumanearaian\.org\/og\/anjuman-share\.png"/);
  assert.ok(fs.existsSync(path.join(root, "public/og/anjuman-share.png")) && fs.existsSync(path.join(root, "public/og/rishta-share.png")));
  assert.ok(!/document\.head\.querySelector\(selector\)\?\.remove\(\)/.test(r("src/app/components/Layout.tsx")), "Layout no longer deletes the thumbnail");
  const v = JSON.parse(r("vercel.json")).rewrites;
  const iR = v.findIndex((x) => x.source === "/rishta/:code" && x.has), iAll = v.findIndex((x) => x.source === "/(.*)");
  assert.ok(iR >= 0 && (iAll < 0 || iR < iAll), "crawler rewrite precedes catch-all");
  assert.match(v[iR].has[0].value, /WhatsApp/); assert.match(v[iR].has[0].value, /facebookexternalhit/);
  const P = load("backend/lib/sharePreview.ts", { "./prisma": {}, "./matrimonialCard": { basicCard: () => ({}), publicShareAllowed: () => false } });
  const html = P.previewHtml({ title: 'A "quote" <b>', description: "d", image: "https://anjumanearaian.org/og/anjuman-share.png", url: "https://anjumanearaian.org/", imageAlt: "x" });
  assert.ok(html.includes("&quot;quote&quot; &lt;b&gt;") && html.includes('property="og:image"'));

  // 4) Fee proposal: visible result next to the button; no silent browser block
  const fee = r("src/app/components/admin/fees/shared.tsx") + r("src/app/components/admin/fees/FeesPanel.tsx");
  assert.match(fee, /Please write the reason/); assert.match(fee, /Waiting for approval/); assert.match(fee, /aria-live="polite"/); assert.match(fee, /stays in force until it is approved/);
  console.log("matrimonial-outreach: ok");
})().catch((e) => { console.error(e); process.exit(1); });
