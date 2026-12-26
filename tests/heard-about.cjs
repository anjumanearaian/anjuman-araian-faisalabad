// GOV-03/09/14: which forms count the answer, and what is never counted; the daily birthday email.
const assert = require("node:assert/strict"), fs = require("node:fs"), ts = require("typescript"), vm = require("node:vm");
const load = (file) => { const c = { exports: {}, require }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, c); return c.exports; };
const h = load("backend/lib/heardAbout.ts");
assert.equal(h.heardForm("POST", "/api/members/register", {}), "Membership");
assert.equal(h.heardForm("POST", "/api/__proxy__matrimonial__submit?x=1", {}), "Matrimonial");
assert.equal(h.heardForm("POST", "/matrimonial/submit", { profileId: "a" }), null, "a changed file is not a new person");
assert.equal(h.heardForm("POST", "/api/__proxy__businesses__submit", {}), "Business");
assert.equal(h.heardForm("POST", "/api/service-listings", {}), "Services");
assert.equal(h.heardForm("POST", "/api/messages", { type: "forgot_password" }), null);
assert.equal(h.heardForm("PUT", "/api/members/register", {}), null); assert.equal(h.heardForm("POST", "/api/auth/login", {}), null);
assert.equal(h.heardAnswer("Facebook"), "Facebook"); assert.equal(h.heardAnswer("<script>"), h.NO_ANSWER); assert.equal(h.heardAnswer(undefined), h.NO_ANSWER);
for (const [, form] of [["", "Membership"], ["", "Matrimonial"]]) for (const o of h.HEARD_OPTIONS) assert.ok(`${form}|${o.key}`.length <= 60, "fits the table");
for (const page of ["src/app/pages/MemberRegisterPage.tsx", "src/app/pages/MatrimonialPage.tsx", "src/app/pages/BusinessSubmitVerifiedPage.tsx", "src/app/pages/ContactPage.tsx", "src/app/components/member/MemberServices.tsx"]) assert.match(fs.readFileSync(page, "utf8"), /<HeardAbout\/>/, page);
for (const page of ["src/app/pages/MemberRegisterPage.tsx", "src/app/pages/AdminMemberCenterPage.tsx", "src/app/components/member/FamilyEditor.tsx"]) assert.match(fs.readFileSync(page, "utf8"), /<ChildGender /, page);
const mail = fs.readFileSync("backend/serverless/memberAutomation.ts", "utf8");
// Vercel does not open /api/a/b by itself, so the daily job has to be called on its flat address. The nested one answered 404 and no email ever left.
assert.deepEqual(JSON.parse(fs.readFileSync("vercel.json", "utf8")).crons.map((c) => c.path), ["/api/__proxy__automation__daily-membership"]);
assert.equal((mail.match(/await birthdayAdminReport\(/g) || []).length, 1, "one office email a day, not one for each birthday");
assert.match(mail, /"birthday_office_" \+ date/);
assert.ok(!/~ '\^\\d/.test(fs.readFileSync("backend/routes/dataHub.ts", "utf8")), "a single backslash is lost inside a query, and then no birthday is ever found");
const sql = fs.readFileSync("backend/prisma/migrations/20261225150000_heard_about_and_child_gender/migration.sql", "utf8");
assert.ok(!/DELETE|TRUNCATE|DROP (TABLE|COLUMN)|UPDATE /i.test(sql), "no existing data is changed");
console.log("PASS: how people heard about us, boy or girl, one birthday email a day.");
{ // GOV-03/09/14: countries and overseas chapters
  const C = load("backend/lib/countries.ts"), code = ts.transpileModule(fs.readFileSync("backend/lib/overseasCountries.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, c = { exports: {}, require: () => C }; vm.runInNewContext(code, c);
  assert.equal(C.COUNTRY_CHOICES[0], "Pakistan"); assert.equal(new Set(C.COUNTRY_CHOICES).size, C.COUNTRIES.length, "every country of the world, once");
  for (const name of C.COUNTRY_CHOICES) { assert.equal(C.countryName(name), name); assert.ok(fs.existsSync(`public/flags/${C.countryCode("", name)}.svg`), "flag of " + name); }
  assert.equal(C.countryName("Saudi Arabia "), "Saudi Arabia"); assert.equal(C.countryName("Atlantis"), "");
  const rows = c.exports.overseasCountries([{ id: "1", country: "Saudi Arabia ", flag: "", city: "Al Jubail", established: "2025", coordinator: "A", phone: "1", email: "", members: 40 }], [{ country: "Canada", name: "Open", city: "Toronto", memberNo: "1", photo: null, post: null, open: true }, { country: "Canada", name: "Private", city: "Toronto", memberNo: "2", photo: null, post: null, open: false }, { country: "Pakistan", name: "Home", city: "", memberNo: "3", photo: null, post: null, open: true }]);
  assert.deepEqual(JSON.parse(JSON.stringify(rows.map((r) => [r.country, r.code, r.members, r.people.map((p) => p.name)]))), [["Saudi Arabia", "sa", 40, []], ["Canada", "ca", 2, ["Open"]]]);
  console.log("PASS: all countries with flags; a country opens by itself and private members are only counted.");
}
