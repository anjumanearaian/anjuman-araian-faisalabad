// GOV-09/11/12: source checks, not runtime or deployment acceptance.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const src=fs.readFileSync("src/app/components/admin/MembershipNotificationStatus.tsx","utf8");
assert.ok(src.includes('apiClient<Status>("/members/notification-status", { cache: "no-store" })'));
assert.ok(src.includes('completed("incomplete")'));
assert.ok(src.includes('stageTotal("submitted","verified")'));
assert.ok(src.includes('Automation not ready / disabled'));
assert.ok(src.includes('disabled aria-describedby="mn-control-limit"'));
assert.ok(src.includes('onClick={()=>moveTo(historyRef.current)}'));
assert.ok(src.includes('onClick={()=>void refresh()}'));
assert.ok(src.includes('SMTP accepted'));
assert.doesNotMatch(src,/method:\s*["'](?:POST|PATCH|DELETE|PUT)["']/);
assert.doesNotMatch(src,/Daily Automation Active/);
console.log("PASS notification dashboard source contract; runtime QA remains required.");

const route=fs.readFileSync("backend/routes/members.ts","utf8");
assert.ok(route.includes('count(DISTINCT "authUserId")::int AS count FROM public."PendingMembershipInterest"'));
assert.ok(route.includes('observedAt:new Date().toISOString()'));
assert.ok(src.includes('n == null ? "Unavailable"'));
assert.ok(src.includes('data?.registrationStats?.attemptedAccounts'));
assert.ok(src.includes('filteredHistory?.map'));

assert.ok(src.includes("Copy reminder letter"));
assert.ok(src.includes("reminderSubject"));
assert.ok(src.includes("Preview and copy do not send email."));
assert.ok(route.includes("reminderSubject: invitation(null).subject"));
const reminderSource=fs.readFileSync("backend/serverless/registrationReminders.ts","utf8");
assert.ok(reminderSource.includes("subject:SUBJECT"));
assert.ok(reminderSource.includes("sendEmail(email,mail.subject,mail.html"));
assert.ok(reminderSource.includes("Open membership application / درخواست کھولیں"));
