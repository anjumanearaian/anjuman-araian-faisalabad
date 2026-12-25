// GOV-02/14: rules for the website wording and the offices, and that no public page keeps its own copy of the text.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const Module = require("node:module");
function load(file) {
  const m = new Module(file); m.filename = path.resolve(file); m.paths = Module._nodeModulePaths(path.dirname(m.filename));
  const real = m.require.bind(m);
  m.require = (id) => (id.startsWith("./") ? load(path.join(path.dirname(file), id + ".ts")) : real(id));
  m._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: "commonjs", target: "es2022" } }).outputText, m.filename);
  return m.exports;
}
const c = load("backend/lib/siteContent.ts");

for (const page of c.CONTENT_PAGES) assert.deepEqual(c.checkPage(page.id, c.readPage(page.id)), c.readPage(page.id), page.id + ": the first text must be valid");
assert.equal(new Set(c.CONTENT_PAGES.map((p) => p.id)).size, c.CONTENT_PAGES.length);
const about = c.readPage("about");
assert.equal(c.readPage("about", { heading: "نیا عنوان" }).heading, "نیا عنوان");
assert.equal(c.readPage("about", { heading: "New" }).body, about.body, "text that was not saved keeps its first wording");
assert.equal(c.readPage("about", { values: "not a list" }).values, about.values);
assert.throws(() => c.checkPage("about", { ...about, title: " " }), /can not be empty/);
assert.throws(() => c.checkPage("about", { ...about, extra: "x" }), /not known/);
assert.throws(() => c.checkPage("about", { ...about, image: "javascript:alert(1)" }), /upload a picture/);
assert.throws(() => c.checkPage("nothing", {}), /can not be edited/);
const home = c.readPage("home");
assert.throws(() => c.checkPage("home", { ...home, services_cards: home.services_cards.slice(1) }), /number of cards/, "cards that hold links can not be removed");
assert.deepEqual(c.checkPage("about", { ...about, values: ["A", "  ", "B"] }).values, ["A", "B"]);
assert.deepEqual(c.paragraphs("one\n\n\ntwo\nthree"), ["one", "two\nthree"]);

const [first] = c.readOffices(null, { address: "Old address", contactPhone: "+92 300 865 5522", contactEmail: "a@b.pk" });
assert.equal(first.address, "Old address");
const uk = { ...first, id: "uk", type: "Foreign office", name: "UK office", address: "London", country: "United Kingdom", phone: "+44 20 7946 0000", inFooter: false };
assert.equal(c.checkOffices([first, uk]).length, 2);
assert.equal(c.footerOffice([uk, first]).id, first.id);
assert.throws(() => c.checkOffices([]), /at least one/);
assert.throws(() => c.checkOffices([{ ...first, inFooter: false }]), /footer/);
assert.throws(() => c.checkOffices([first, { ...uk, inFooter: true }]), /footer/);
assert.throws(() => c.checkOffices([{ ...first, active: false }]), /footer/);
assert.throws(() => c.checkOffices([first, { ...uk, address: "" }]), /address/);
assert.throws(() => c.checkOffices([first, { ...uk, mapUrl: "javascript:x" }]), /https/);
assert.throws(() => c.checkOffices([first, { ...uk, id: first.id }]), /Refresh/);

const yt = { site: "YouTube", label: "", url: "https://www.youtube.com/@anjuman" };
assert.deepEqual(c.checkSocial([yt]), [yt]);
for (const bad of ["https://www.youtube.com/", "http://www.youtube.com/@a", "javascript:alert(1)", "youtube"]) assert.throws(() => c.checkSocial([{ ...yt, url: bad }]), undefined, bad);
assert.throws(() => c.checkSocial([yt, yt]), /already/); assert.throws(() => c.checkSocial([{ site: "Other", label: "", url: "https://a.pk/x" }]), /name/);
assert.deepEqual(c.readSocial(null, { facebookUrl: "https://www.facebook.com/A/", twitterUrl: "https://twitter.com" }).map((x) => x.site), ["Facebook"]);
const talk = { id: "i1", name: "Synthetic Person", post: "", title: "", url: "https://youtu.be/abcdefghijk", date: "2026-12-24", summary: "", active: true };
assert.deepEqual(c.checkInterviews([talk]), [talk]);
for (const url of ["https://www.youtube.com/watch?v=abcdefghijk", "https://www.youtube.com/shorts/abcdefghijk"]) assert.equal(c.youtubeId(url), "abcdefghijk");
for (const url of ["https://www.youtube.com/@anjuman", "https://evil.example/watch?v=abcdefghijk", ""]) assert.throws(() => c.checkInterviews([{ ...talk, url }]), /YouTube/);
const v = load("backend/lib/visits.ts");
assert.deepEqual(["/", "/about/", "/rishta/AAF-1", "/updates/secret-id/slug", "/members/verify/CARD-1", "/member/portal", "/admin/finance", "/messages/conversation/token", "/x"].map(v.visitPage), ["/", "/about", "/rishta (one profile)", "/updates (one post)", "/members", null, null, null, null], "no id, token or private page is ever counted by name");
assert.deepEqual(["", "https://www.google.com.pk/search?q=x", "https://l.facebook.com/", "https://anjumanearaian.org/about", "https://notgoogle.example/", "https://chatgpt.com/", "https://gemini.google.com/"].map(v.visitSource), ["Direct or app", "Google", "Facebook", "Direct or app", "Other website", "AI assistants", "AI assistants"]);
assert.ok(v.isBot("") && v.isBot("Googlebot/2.1") && !v.isBot("Mozilla/5.0 (Linux; Android 14) Mobile")); assert.equal(v.visitCountry("PK"), "PK"); assert.equal(v.visitCountry("pakistan'"), "Unknown");
const read = (f) => fs.readFileSync(f, "utf8");
const mig = read("backend/prisma/migrations/20261224090000_site_visit_daily/migration.sql"); assert.match(mig, /ENABLE ROW LEVEL SECURITY/); assert.ok(!/DROP TABLE [^"]*"(?!SiteVisitDaily)|ALTER TABLE "(?!SiteVisitDaily)|\bUPDATE\b|\bDELETE\b/.test(mig.replace(/^--.*$/gm, "")));
const flags = [...read("backend/lib/countries.ts").matchAll(/^ {2}\["([a-z]{2})"/gm)].map((m) => m[1]); assert.ok(flags.length > 240); for (const code of flags) assert.ok(fs.existsSync(`public/flags/${code}.svg`), code);
const pages = { about: "AboutPage", "vision-mission": "VisionMissionPage", history: "HistoryPage", constitution: "ConstitutionPage", "leadership-messages": "LeadershipMessagesPage", founders: "FoundersPage", "ex-presidents": "ExPresidentsPage", "advisory-board": "AdvisoryBoardPage", cabinet: "CabinetPage", contact: "ContactPage", overseas: "OverseasPage" };
for (const [id, file] of Object.entries(pages)) assert.ok(read(`src/app/pages/${file}.tsx`).includes(`usePageText("${id}")`), file + " must read its text from the one record");
// Every editable field is really used on a page, so nothing in Admin is a dead box.
const site = ["src/app/pages", "src/app/components", "src/app/components/home", "src/app/components/matrimonial"].flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith(".tsx")).map((f) => read(path.join(d, f)))).join("\n");
for (const page of c.CONTENT_PAGES) for (const f of page.fields) assert.ok(new RegExp(`\\b(t|text|policy|brand)\\.${f.key}\\b`).test(site), `${page.id}.${f.key} is not shown anywhere`);
const route = read("backend/routes/siteContent.ts");
assert.ok(!/UPDATE "GovernanceAuditLog"|DELETE FROM/.test(route), "earlier versions are never changed");
assert.match(route, /router\.put\("\/page\/:page", requireAdmin/);
const admin = read("src/app/pages/AdminPage.tsx");
for (const part of ["<OfficesPanel />", "<WebsiteTextPanel />", "<LeadershipTab />", "<OverseasTab />", "<SocialPanel />", "<InterviewsPanel />"]) assert.ok(admin.includes(part), part + " must be reachable in Site Settings");
console.log("PASS: website text and offices");
