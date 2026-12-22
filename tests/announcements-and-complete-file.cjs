// GOV-03/09/14: birthday pop-up privacy, opt-in ownership, complete file access, developer credit.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const hub = fs.readFileSync("backend/routes/dataHub.ts", "utf8");
const feed = hub.split('router.get("/public/announcements"')[1].split("\n});")[0];
assert.ok(feed.includes("announceBirthday"), "only opted-in members");
assert.ok(feed.includes("m.status = 'approved'") && feed.includes("isArchived"), "approved, not archived");
const projection = feed.split("birthdays: birthdays.map")[1].split("notices,")[0];
assert.ok(!/dob|cnic|phone|email|address/i.test(projection), "public projection never carries DOB or contacts");
assert.ok(feed.includes("b.publicCard && b.photoUrl"), "photo only for members with a public card");
assert.ok(feed.includes("'condolence', 'urgent notice'") && feed.includes("status = 'published'"), "only published condolence / urgent notices");
assert.ok(!/\$executeRaw|INSERT |UPDATE |DELETE /.test(hub), "data hub stays read-only");
assert.ok(hub.includes('router.get("/complete-file.csv", requireSuperAdmin'), "complete data file is Super Admin only");
assert.ok(hub.includes(`/^[=+\\-@\\t\\r]/.test(t) ? "'" + t : t`), "complete file neutralises spreadsheet formulas");

const members = fs.readFileSync("backend/routes/members.ts", "utf8");
const opt = members.split("async function birthdayAccess")[1].split('router.patch("/:id", requireMember')[0];
assert.ok(opt.includes('user.role === "member") return user.id === id'), "a member can switch only their own opt-in");
assert.ok(opt.includes("m.authUserId === user.id"), "applicant only for own record");
assert.match(opt, /z\.object\(\{ announce: z\.boolean\(\), dob: [^\n]*\.refine\(plausibleBirthDate\)\.optional\(\) \}\)\.strict\(\)/, "strict input: boolean choice and an optional valid date");
assert.ok(opt.includes("jsonb_build_object('announceBirthday'"), "stored on the member record, merged not replaced");

const popup = fs.readFileSync("src/app/components/AnnouncementPopup.tsx", "utf8");
assert.ok(popup.includes("try { return localStorage.getItem(KEY) === date; } catch"), "storage access guarded");
assert.ok(popup.includes('role="dialog"') && popup.includes('aria-modal="true"') && popup.includes("Escape"), "accessible dialog");
assert.ok(popup.includes("birthdays: Array<{ name: string; memberNo: string; post: string | null; photo: string | null; card: string | null }>"), "pop-up data has no date of birth or age field");
assert.ok(!/\bb\.(dob|age|year)/.test(popup), "pop-up never renders a date of birth or age");

const email = fs.readFileSync("backend/lib/email.ts", "utf8");
assert.ok(email.includes("Platform developed by Muhammad Atif Naseem · The Vet Connect"), "developer credit in every email frame");
const footer = fs.readFileSync("src/app/components/Footer.tsx", "utf8");
assert.ok(footer.includes("Developed by <Link to={DEVELOPER.page}"), "developer credit in site footer");
const seo = JSON.parse(fs.readFileSync("src/app/lib/publicPageSeo.json", "utf8"));
assert.ok(seo["/developer"], "developer page has SEO metadata");
assert.ok(fs.readFileSync("public/sitemap.xml", "utf8").includes("https://anjumanearaian.org/developer"));
console.log("PASS: opt-in birthday privacy, notice filter, Super Admin complete file, formula safety, developer credit and SEO registration.");
