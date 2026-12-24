// GOV-04/05/09: the same form sent twice is saved once. It covers every form that sends data, so a new form is protected without extra work.
// Only a one-way fingerprint and a time are kept. A form that was refused can be sent again at once.
import { createHash } from "node:crypto";
import prisma from "../lib/prisma";

// Sign-in, counters, files, backups, exports and checks may repeat; they do not create a record twice.
// One person can only ever have one number of a coupon, and a number closes once; the table itself refuses a second.
// Fees have their own stricter rule: a waiting proposal is never repeated, and a saved fee changes the version the next save needs.
const FREE = /^(auth(\/|$)|visits$|upload$|online-backup|direct-backup|automation|members\/(login|export)$|finance\/report$|fees$|coupons\/|.*(private-upload|\/download|change-password|quote)$)/;
// Public forms stay protected longer, because people press again when a phone is slow.
const LONG = /^(businesses\/submit|messages|matrimonial\/(submit|concerns))$/;
export const guardSeconds = (method: string, path: string, type: string) => {
  const p = path.split("?")[0].replace(/^\/+(api\/+)?|\/+$/g, "").replace(/^__proxy__(.*)$/, (_, rest: string) => rest.replace(/__/g, "/")); // both ways the website writes an address
  return method !== "POST" || !/^application\/json/i.test(type) || FREE.test(p) ? 0 : LONG.test(p) ? 600 : 60;
};
export const submissionKey = (sender: string, path: string, body: unknown) => createHash("sha256").update(JSON.stringify([sender, path.split("?")[0].replace(/\/+$/, ""), body ?? null])).digest("hex");

export async function submissionGuard(req: any, res: any, next: (error?: unknown) => unknown) {
  const path = String(req.originalUrl || req.url || ""), seconds = guardSeconds(String(req.method || ""), path, String(req.headers?.["content-type"] || ""));
  if (!seconds) return next();
  const sender = String(req.headers?.authorization || "") || `${String(req.headers?.["x-forwarded-for"] || req.ip || "").split(",")[0]}|${req.headers?.["user-agent"] || ""}`, key = submissionKey(sender, path, req.body);
  let claimed: unknown[];
  try {
    claimed = await prisma.$queryRaw`INSERT INTO "SubmissionGuard" ("key", "at") VALUES (${key}, now()) ON CONFLICT ("key") DO UPDATE SET "at" = now() WHERE "SubmissionGuard"."at" < now() - make_interval(secs => ${seconds}::int) RETURNING "key"`;
    if (Math.random() < 0.02) await prisma.$executeRaw`DELETE FROM "SubmissionGuard" WHERE "at" < now() - interval '1 day'`;
  } catch (error) { console.error("[SUBMISSION_GUARD_UNAVAILABLE]", error instanceof Error ? error.message.slice(0, 200) : ""); return next(); }
  if (!claimed.length) return void res.status(409).json({ error: `This form was already received a moment ago, so it was not saved twice. Refresh the page to see it. To send exactly the same again, wait ${seconds > 60 ? "10 minutes" : "one minute"}.`, duplicate: true });
  const end = res.end;
  res.end = function (...args: any[]) {
    res.end = end;
    if (res.statusCode < 400) return end.apply(res, args);
    prisma.$executeRaw`DELETE FROM "SubmissionGuard" WHERE "key" = ${key}`.catch(() => 0).finally(() => end.apply(res, args));
    return res;
  };
  return next();
}
