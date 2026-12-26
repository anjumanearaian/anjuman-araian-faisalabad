// GOV-01/09/11: Google sign-in. Real signed tokens with a test key; Google itself is not called.
const assert = require("node:assert/strict"), { generateKeyPairSync } = require("node:crypto"), jwt = require("jsonwebtoken"), esbuild = require("esbuild"), fs = require("node:fs"), { OAuth2Client } = require("google-auth-library");
const m = { exports: {} }; new Function("module", "exports", "require", esbuild.buildSync({ entryPoints: ["backend/lib/googleSignIn.ts"], bundle: true, write: false, platform: "node", format: "cjs", external: ["google-auth-library"] }).outputFiles[0].text)(m, m.exports, require);
const { googlePerson, googleClientId } = m.exports, own = generateKeyPairSync("rsa", { modulusLength: 2048 }), other = generateKeyPairSync("rsa", { modulusLength: 2048 }), id = "123-test.apps.googleusercontent.com";
OAuth2Client.prototype.getFederatedSignonCertsAsync = async () => ({ certs: { k: own.publicKey.export({ type: "spki", format: "pem" }) }, format: "PEM" });
const token = (claims = {}, { key = own, exp = 300 } = {}) => jwt.sign({ iss: "https://accounts.google.com", aud: id, sub: "1", email: "Office@Gmail.com", email_verified: true, name: "Office", ...claims }, key.privateKey, { algorithm: "RS256", keyid: "k", expiresIn: exp });
const status = (credential) => googlePerson(credential).then(() => 200, (e) => e.status);
(async () => {
  delete process.env.GOOGLE_CLIENT_ID; assert.equal(await status(token()), 503); process.env.GOOGLE_CLIENT_ID = "not an id"; assert.equal(googleClientId(), "");
  process.env.GOOGLE_CLIENT_ID = id;
  assert.deepEqual(await googlePerson(token()), { email: "office@gmail.com", name: "Office", ownsAddress: true });
  for (const [why, credential] of [["another key", token({}, { key: other })], ["another website", token({ aud: "999-x.apps.googleusercontent.com" })], ["not Google", token({ iss: "https://evil.example" })], ["too old", token({}, { exp: -7200 })], ["not verified", token({ email_verified: false })], ["no signature", jwt.sign({ aud: id, email: "a@gmail.com" }, "", { algorithm: "none" })]]) assert.equal(await status(credential), 401, why);
  assert.equal(await status(""), 400); assert.equal(await status({}), 400);
  assert.equal((await googlePerson(token({ email: "boss@company.example" }))).ownsAddress, false, "Google does not run this mailbox, so the office does not accept it");
  assert.equal((await googlePerson(token({ email: "boss@company.example", hd: "company.example" }))).ownsAddress, true);
  const server = fs.readFileSync("backend/index.ts", "utf8"), part = server.slice(server.indexOf('"/api/auth/admin/google"'), server.indexOf('"/api/auth/admin/google"') + 900);
  assert.match(part, /loginLimiter/); assert.match(part, /ownsAddress/); assert.match(part, /active === false/); assert.ok(!/admin\.(create|upsert|update)/.test(part), "it never makes an account");
  console.log("PASS: Google sign-in accepts only real, current Google tokens made for this website, and only existing office accounts.");
})().catch((e) => { console.error(e); process.exit(1); });
