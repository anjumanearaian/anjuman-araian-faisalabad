// GOV-03/09/14: message reply thread — admin-only replies, signed sender link, limits, additive migration.
const fs = require("fs"), assert = require("assert"), path = require("path");
const r = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const routes = r("backend/routes/messages.ts");
const mig = r("backend/prisma/migrations/20261222130000_message_replies/migration.sql");
assert.match(routes, /router\.get\("\/:id\/thread", requireAdmin/, "thread is admin-only");
assert.match(routes, /router\.post\("\/:id\/reply", requireAdmin/, "reply is admin-only");
for (const m of ["get", "post"]) {
  const i = routes.indexOf(`router.${m}("/public/conversation/:id"`);
  assert.ok(i > 0, "public " + m + " exists");
  assert.match(routes.slice(i, i + 900), /tokenOk\(id, message\.email, req\.query\.t\)/, "public " + m + " checks the signed token");
}
assert.match(routes, /timingSafeEqual/, "constant-time token compare");
assert.match(routes, /if \(!secret\) throw/, "no token without a secret");
assert.match(routes, /min\(2\)\.max\(5000\)/); assert.match(routes, /min\(2\)\.max\(3000\)/);
assert.match(routes, />= 10\) return void res\.status\(429\)/, "sender flood guard");
const pubGet = routes.slice(routes.indexOf('router.get("/public/conversation/:id"'), routes.indexOf('router.post("/public/conversation/:id"'));
assert.ok(!/phone|email:\s*message\.email|authorAdminId/.test(pubGet.replace(/select: \{[^}]*\}/, "").replace(/tokenOk\([^)]*\)/, "")), "public view leaks no contact or admin data");
assert.match(routes, /esc\(message\.name\)/, "email body is escaped");
assert.ok(!/DROP (TABLE|COLUMN)|TRUNCATE|DELETE FROM|ALTER TABLE "Message" /i.test(mig), "migration is additive");
assert.match(mig, /CREATE TABLE IF NOT EXISTS "MessageReply"|CREATE TABLE "MessageReply"/);
assert.match(mig, /ENABLE ROW LEVEL SECURITY/); assert.match(mig, /REVOKE ALL ON "MessageReply" FROM anon, authenticated/i);
assert.match(r("src/app/pages/AdminPage.tsx"), /<MessageThread key=\{viewingMessage\.id\}/);
assert.match(r("src/app/routes.ts"), /messages\/conversation\/:id/);
assert.match(r("vercel.json"), /"\/messages\/conversation\/\(\.\*\)"/);
console.log("message-replies: ok");
// WhatsApp channel
assert.match(routes, /channel: z\.enum\(\["email", "whatsapp"\]\)/);
assert.match(routes, /"https:\/\/wa\.me\/" \+ number \+ "\?text=" \+ encodeURIComponent/);
assert.match(routes, /router\.post\("\/:id\/log-sender-reply", requireAdmin/);
assert.match(mig, /"channel" TEXT NOT NULL DEFAULT 'email' CHECK \("channel" IN \('email', 'whatsapp', 'website'\)\)/);
{
  const src = routes.slice(routes.indexOf("export function whatsappNumber"), routes.indexOf("const paragraphs ="));
  const fn = new Function(src.replace("export function whatsappNumber(raw: unknown): string | null", "return function (raw)").replace(/: string \| null|: unknown/g, ""))();
  const cases = { "0300-1234567": "923001234567", "+92 300 1234567": "923001234567", "3001234567": "923001234567", "00923001234567": "923001234567", "+44 7700 900123": "447700900123", "12345": null, "": null };
  for (const [k, v] of Object.entries(cases)) assert.strictEqual(fn(k), v, k);
}
console.log("message-replies whatsapp: ok");
