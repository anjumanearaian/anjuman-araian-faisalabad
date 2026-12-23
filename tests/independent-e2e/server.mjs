// Issue #68: local-only integration server. No production service credentials.
// Run only in a disposable GitHub Actions PostgreSQL job.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import net from "node:net";

assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.AEA_INDEPENDENT_AUDIT, "1");
assert.equal(process.env.DATABASE_URL, "postgresql://postgres:synthetic_only@127.0.0.1:5432/aea_independent_qa");
for (const k of ["POSTGRES_URL", "POSTGRES_PRISMA_URL", "DIRECT_URL", "BLOB_READ_WRITE_TOKEN", "SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "GMAIL_USER", "GMAIL_APP_PASSWORD", "GOOGLE_CLIENT_ID", "CRON_SECRET", "ADMIN_USERNAME", "ADMIN_PASSWORD", "VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"]) {
  assert.ok(!process.env[k], "Unexpected external configuration: " + k);
}
assert.equal(process.env.NODE_ENV, "test");
process.env.VERCEL = "1"; // export the real Express app rather than binding its default port
process.env.JWT_SECRET = "isolated-aea-audit-not-a-production-secret";
process.env.OFFICIAL_EMAIL = "office@example.invalid";
process.env.INFO_EMAIL = "office@example.invalid";
const require = createRequire(import.meta.url);

// Block socket connections except loopback; Prisma is separately pinned to the fixture URL.
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof options === "object" && options ? options.host : (typeof args[1] === "string" ? args[1] : undefined);
  if (host && !["localhost", "127.0.0.1", "::1"].includes(host)) throw Error("External connection forbidden during isolated QA");
  return originalConnect.apply(this, args);
};
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const u = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  assert.ok(["localhost", "127.0.0.1", "::1"].includes(u.hostname), "External fetch forbidden");
  return realFetch(input, init);
};

const prisma = require("../../backend/dist/lib/prisma.js").default;
const [database] = await prisma.$queryRawUnsafe("SELECT current_database() AS name");
assert.equal(database.name, "aea_independent_qa");
assert.equal(await prisma.admin.count(), 0, "Fixture database must be empty");
assert.equal(await prisma.member.count(), 0, "Fixture database must be empty");
const bcrypt = require("bcryptjs");
const password = await bcrypt.hash("Synthetic-AEA-Only-2026!", 10);
for (const role of ["super_admin", "admin", "welfare_manager", "finance_secretary", "content_manager"]) {
  await prisma.admin.create({ data: { username: role + "@example.invalid", password, role } });
}

// Mock outbound delivery at the provider boundary only, including OTP capture.
// Never log OTPs, bearer tokens, private documents, or message bodies.
const mail = require("../../backend/dist/lib/email.js");
const inbox = resolve(process.env.RUNNER_TEMP, "aea-test-otp.json");
mail.emailConfigured = () => true;
mail.sendEmail = async (to, subject, html) => {
  if (subject.includes("login code")) {
    const code = html.match(/>([0-9]{6})</)?.[1];
    assert.ok(code, "OTP template did not contain a six-digit code");
    fs.writeFileSync(inbox, JSON.stringify({ to, code }), { mode: 0o600 });
  }
  if (subject.startsWith("Lawyer request")) fs.appendFileSync(resolve(process.env.RUNNER_TEMP, "aea-test-office-mail.txt"), to + "|" + subject + "|" + (html.includes("Synthetic private note") ? "LEAK" : "clean") + "\n");
  // Subjects of fixture messages only, so a test can prove the office was told before the response.
  if (subject.startsWith("New website message")) fs.appendFileSync(resolve(process.env.RUNNER_TEMP, "aea-test-office-mail.txt"), to + "|" + subject + "\n");
  return { sent: true, status: "smtp_accepted", messageId: "synthetic-mail" };
};

// Real deployment adapter and backend; no fake API responses.
const { default: handler } = await import("../../api/[...path].ts");
const { default: lifecycle } = await import("../../api/matrimonial-lifecycle.ts");
const express = require("express");
const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  const url = new URL(req.url, "http://127.0.0.1:43168");
  if (url.pathname === "/__audit/ready") return res.send("isolated fixture");
  // Deny all automation and recovery routes in this harness. They are tested separately.
  if (/^\/api\/(?:__proxy__)?(?:automation|online-backup|direct-backup)(?:\/|__|$)/.test(url.pathname)) return res.sendStatus(403);
  // Standalone Vercel function with its own file; same handler as production.
  if (/^\/api\/(?:__proxy__)?matrimonial-lifecycle$/.test(url.pathname)) return express.json()(req, res, () => Promise.resolve(lifecycle(req, res)).catch(next));
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/members/verify/")) {
    // The Vercel adapter receives body-parsed JSON for its standalone handlers.
    if (/^\/api\/(?:__proxy__members__admin-create|members\/admin-create|__proxy__matrimonial__manual-flow|matrimonial\/manual-flow)$/.test(url.pathname)) {
      return express.json()(req, res, () => Promise.resolve(handler(req, res)).catch(next));
    }
    return Promise.resolve(handler(req, res)).catch(next);
  }
  next();
});
app.use(express.static(resolve("dist"), { index: false }));
app.use((req, res) => {
  if (req.method !== "GET") return res.sendStatus(404);
  return res.sendFile(resolve("dist/index.html"));
});
app.use((err, _req, res, _next) => {
  console.error("Isolated adapter error:", err?.name || "error");
  if (!res.headersSent) res.sendStatus(500);
});
const listener = app.listen(43168, "127.0.0.1", () => console.log("PASS: isolated app listening on loopback"));
process.on("SIGTERM", () => listener.close(async () => { await prisma.$disconnect(); process.exit(0); }));
