import { runProfileCompletionReminders } from "./profileCompletionReminders";
import prisma from "../lib/prisma";
import { findFee, termMonths } from "../lib/membershipFees";
import { currentMembershipFees } from "../lib/membershipFeeSchedule";
import { runRegistrationReminders, runInterestReminders } from "./registrationReminders";
import { MASTER_EMAIL, emailConfigured, emailFrame, sendEmail } from "../lib/email";

const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;

function pktDateParts(date = new Date()) {
  const shifted = new Date(date.getTime() + PKT_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    iso: shifted.toISOString().slice(0, 10),
    md: shifted.toISOString().slice(5, 10),
  };
}

function annualExpiry(approvedAt: Date, months = 12) {
  const expiry = new Date(approvedAt);
  expiry.setUTCMonth(expiry.getUTCMonth() + months);
  return expiry;
}

function daysBetweenPakistanDates(target: Date, now = new Date()) {
  const today = pktDateParts(now);
  const targetPkt = new Date(target.getTime() + PKT_OFFSET_MS);
  const a = Date.UTC(today.year, today.month - 1, today.day);
  const b = Date.UTC(targetPkt.getUTCFullYear(), targetPkt.getUTCMonth(), targetPkt.getUTCDate());
  return Math.round((b - a) / 86400000);
}

function dobMonthDay(value?: string | null) {
  const raw = String(value || "").trim();
  const match = raw.match(/(?:^|\D)(\d{4})-(\d{2})-(\d{2})(?:\D|$)/) || raw.match(/^(\d{2})[\/-](\d{2})[\/-](\d{4})$/);
  if (!match) return "";
  const [year, month, day] = match[1]?.length === 4
    ? [Number(match[1]), Number(match[2]), Number(match[3])]
    : [Number(match[3]), Number(match[2]), Number(match[1])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || date > new Date()) return "";
  return date.toISOString().slice(5, 10);
}


async function alreadyLogged(memberId: string, action: string) {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "MemberAuditLog"
    WHERE "memberId" = ${memberId} AND "action" = ${action}
    LIMIT 1
  `;
  return rows.length > 0;
}

async function logAutomation(memberId: string, action: string, reason: string) {
  await prisma.$executeRaw`
    INSERT INTO "MemberAuditLog"
      ("memberId", "action", "actorAdminId", "actorName", "actorRole", "reason")
    VALUES
      (${memberId}, ${action}, NULL, 'System Automation', 'system', ${reason})
  `;
}

async function sendOnce(memberId: string, action: string, to: string, subject: string, html: string, reason: string) {
  if (!to || await alreadyLogged(memberId, action)) return false;
  const result = await sendEmail(to, subject, html);
  if (result.sent) await logAutomation(memberId, action, reason);
  return Boolean(result.sent);
}

// A durable claim prevents duplicate birthday mail during concurrent invocations.
function validBirthdayAddress(email: string) {
  return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) && !/\.local$/i.test(email);
}
function escapeBirthdayHtml(value: string) {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, character => entities[character] || character);
}
async function birthdaySendOnce(memberId: string, action: string, to: string, subject: string, html: string, reason: string): Promise<"sent" | "already_sent" | "failed" | "skipped"> {
  if (!emailConfigured() || !validBirthdayAddress(to)) return "skipped";
  const claim = await prisma.$transaction(async tx => {
    const rows = await tx.$queryRaw<Array<{id:string}>>`SELECT "id" FROM "Member" WHERE "id"=${memberId} AND "status"='approved' AND NOT "isArchived" FOR UPDATE`;
    if (!rows.length) return "skipped" as const;
    const logs = await tx.$queryRaw<Array<{action:string}>>`SELECT "action" FROM "MemberAuditLog" WHERE "memberId"=${memberId} AND "action" IN (${action}, ${action + "_claimed"})`;
    if (logs.some(row => row.action === action)) return "already_sent" as const;
    if (logs.length) return "skipped" as const;
    await tx.$executeRaw`INSERT INTO "MemberAuditLog" ("memberId","action","actorAdminId","actorName","actorRole","reason") VALUES (${memberId},${action + "_claimed"},NULL,'System Automation','system','Birthday email attempt claimed')`;
    return "claimed" as const;
  });
  if (claim !== "claimed") return claim;
  try {
    const result = await sendEmail(to, subject, html);
    if (result.sent) {
      await logAutomation(memberId, action, reason);
      return "sent";
    }
  } catch { /* Ambiguous SMTP outcomes require review rather than automatic resend. */ }
  await logAutomation(memberId, action + "_failed", "Birthday email outcome not confirmed; review before retrying");
  return "failed";
}
type BirthdayLine = { memberId: string; text: string; mail: string };
/** One email a day for the office, only on a day with a birthday, also when the member has no email address. */
async function birthdayAdminReport(lines: BirthdayLine[], date: string) {
  return birthdaySendOnce(lines[0].memberId, "birthday_office_" + date, MASTER_EMAIL, `Birthdays today: ${lines.length}`,
    emailFrame("Birthdays today", `<ul style="padding-left:20px;font-size:16px;line-height:1.8">${lines.map((l) => `<li><strong>${l.text}</strong><br><span style="font-size:14px">${l.mail}</span></li>`).join("")}</ul><p style="text-align:center;margin:24px 0"><a href="https://anjumanearaian.org/admin/members" style="display:inline-block;background:#194b35;color:#ffffff;border-radius:7px;padding:13px 20px;font-size:16px;font-weight:bold;text-decoration:none">Make the birthday card</a></p><p style="font-size:14px">Open it, save the card and send it to your WhatsApp group.</p>`),
    "Birthday list sent to the office for " + date);
}
const MAIL_TEXT = { sent: "Greeting email sent.", already_sent: "Greeting email sent.", failed: "The greeting email could not be confirmed.", skipped: "No greeting email: no email address is saved." } as const;
const greeting = (name: string, line: string) => `<div style="background:#123f29;border-radius:12px;padding:30px 20px;text-align:center;color:#ffffff"><div style="font-size:30px;font-weight:bold;color:#f0d58c">Happy Birthday</div><div lang="ur" dir="rtl" style="font-size:22px;line-height:2">سالگرہ مبارک</div><div style="font-size:24px;font-weight:bold;margin-top:8px">${name}</div></div><p style="font-size:16px;line-height:1.7">${line}</p><p lang="ur" dir="rtl" style="font-size:17px;line-height:2">اللہ تعالیٰ آپ کو صحت، خوشی اور کامیابی عطا فرمائے۔ آمین</p>`;
function authorized(req: any) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return String(req?.headers?.authorization || "") === `Bearer ${secret}`;
}

export async function memberAutomation(req: any, res: any) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, noarchive, nosnippet");
  if (!authorized(req)) return res.status(401).json({ error: "Unauthorized automation request" });

  const now = new Date();
  const startedAt = Date.now();
  const today = pktDateParts(now);
  const stats = { birthdayEmails: 0, childBirthdayEmails: 0, birthdayAdminEmails: 0, birthdayUnconfirmed: 0, birthdaySkipped: 0, expiryReminders: 0, expiredToday: 0, adminSummary: false };

  try {
    const archived = await prisma.$queryRaw<Array<{id:string}>>`SELECT "id" FROM "Member" WHERE "isArchived"=true`;
    const members = await prisma.member.findMany({
      where: { status: { in: ["approved", "expired"] }, id: { notIn: archived.map(row=>row.id) } },
      select: {
        id: true, memberNo: true, fullName: true, email: true, dob: true,
        membershipType: true, status: true, approvedAt: true,
        children: { select: { id: true, fullName: true, dob: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const fees = await currentMembershipFees(prisma);
    const adminLines: string[] = [];
    const birthdayLines: BirthdayLine[] = [];

    for (const member of members) {
      if (member.status === "approved" && dobMonthDay(member.dob) === today.md) {
        const action = `birthday_member_${today.year}`;
        const sent = await birthdaySendOnce(
          member.id,
          action,
          member.email,
          "Happy Birthday from Anjuman-e-Araian Faisalabad",
          emailFrame("Happy Birthday", greeting(escapeBirthdayHtml(member.fullName), "Anjuman-e-Araian Faisalabad wishes you a very happy birthday and a year of health, happiness and success.")),
          `Birthday greeting sent for ${today.iso}`,
        );
        if (sent === "sent") stats.birthdayEmails++;
        if (sent === "failed") stats.birthdayUnconfirmed++;
        if (sent === "skipped") stats.birthdaySkipped++;
        birthdayLines.push({ memberId: member.id, text: `${escapeBirthdayHtml(member.fullName)} (${escapeBirthdayHtml(member.memberNo)})`, mail: MAIL_TEXT[sent] });
      }

      if (member.status === "approved") {
        for (const child of member.children || []) {
          if (!child.dob || dobMonthDay(child.dob) !== today.md) continue;
          const action = `birthday_child_${child.id}_${today.year}`;
          const sent = await birthdaySendOnce(
            member.id,
            action,
            member.email,
            "Family birthday wishes from Anjuman-e-Araian Faisalabad",
            emailFrame("Birthday wishes for your family", greeting(escapeBirthdayHtml(child.fullName), `Dear ${escapeBirthdayHtml(member.fullName)}, Anjuman-e-Araian Faisalabad wishes your child a very happy birthday.`)),
            `Family birthday greeting sent on ${today.iso}`,
          );
          if (sent === "sent") stats.childBirthdayEmails++;
          if (sent === "failed") stats.birthdayUnconfirmed++;
          if (sent === "skipped") stats.birthdaySkipped++;
          birthdayLines.push({ memberId: member.id, text: `${escapeBirthdayHtml(child.fullName)}, child of ${escapeBirthdayHtml(member.fullName)} (${escapeBirthdayHtml(member.memberNo)})`, mail: MAIL_TEXT[sent] });
        }
      }

      // GOV-03/14: how long a membership lasts comes from the approved category (null = for life).
      const months = termMonths(findFee(fees, member.membershipType));
      if (!months || !member.approvedAt) continue;
      const expiry = annualExpiry(member.approvedAt, months);
      const days = daysBetweenPakistanDates(expiry, now);
      const expiryIso = new Date(expiry.getTime() + PKT_OFFSET_MS).toISOString().slice(0, 10);

      if (member.status === "approved" && days < 0) {
        await prisma.member.update({ where: { id: member.id }, data: { status: "expired", paymentStatus: "pending" } });
        const action = `membership_expired_${expiryIso}`;
        const sent = await sendOnce(
          member.id,
          action,
          member.email,
          "Membership expired - renewal required",
          emailFrame("Membership Renewal Required", `<p>Dear ${member.fullName},</p><p>Your membership of Anjuman-e-Araian Faisalabad expired on <strong>${expiry.toLocaleDateString("en-GB")}</strong>.</p><p>Member No: <strong>${member.memberNo}</strong></p><p>Please contact the Anjuman office to renew your membership.</p>`),
          `Annual membership expired on ${expiryIso}`,
        );
        if (sent) stats.expiryReminders++;
        stats.expiredToday++;
        adminLines.push(`${member.memberNo} - ${member.fullName} expired ${expiryIso}`);
        continue;
      }

      if (member.status !== "approved") continue;
      const reminder = days === 30 ? "30d" : days === 7 ? "7d" : days === 0 ? "due" : "";
      if (!reminder) continue;
      const action = `membership_expiry_${reminder}_${expiryIso}`;
      const sent = await sendOnce(
        member.id,
        action,
        member.email,
        days === 0 ? "Membership expires today" : `Membership expires in ${days} days`,
        emailFrame("Membership Reminder", `<p>Dear ${member.fullName},</p><p>Your membership of Anjuman-e-Araian Faisalabad ${days === 0 ? "expires today" : `will expire in <strong>${days} days</strong>`}.</p><p>Expiry date: <strong>${expiry.toLocaleDateString("en-GB")}</strong><br>Member No: <strong>${member.memberNo}</strong></p><p>Please arrange renewal to keep your membership active.</p>`),
        `Annual membership reminder: ${days} days until ${expiryIso}`,
      );
      if (sent) stats.expiryReminders++;
      adminLines.push(`${member.memberNo} - ${member.fullName}: ${days === 0 ? "expires today" : `${days} days remaining`}`);
    }

    if (birthdayLines.length) {
      const report = await birthdayAdminReport(birthdayLines, today.iso);
      if (report === "sent") stats.birthdayAdminEmails++;
      if (report === "failed") stats.birthdayUnconfirmed++;
    }

    if (adminLines.length) {
      const summary = adminLines.slice(0, 100).map((line) => `<li>${line}</li>`).join("");
      const result = await sendEmail(
        MASTER_EMAIL,
        `Membership expiry summary - ${today.iso}`,
        emailFrame("Membership Expiry Summary", `<p>The following memberships need attention:</p><ul>${summary}</ul><p>Open the Member & Approval Center to review renewal status.</p>`),
      );
      stats.adminSummary = Boolean(result.sent);
    }

    let profileCompletionReminders;
    try { profileCompletionReminders = await runProfileCompletionReminders(startedAt, now); }
    catch { profileCompletionReminders = { status: "failed", sent: 0 }; }
    let registrationReminders;
    try { registrationReminders = await runRegistrationReminders(startedAt,now); }
    catch { registrationReminders = { status: "failed", sent: 0 }; }
    let interestReminders;
    try { interestReminders = await runInterestReminders(startedAt, now); }
    catch { interestReminders = { status: "failed" }; }
    return res.status(200).json({ ok: true, date: today.iso, ...stats, registrationReminders, profileCompletionReminders, interestReminders });
  } catch (error: any) {
    console.error("member automation failed", error);
    return res.status(500).json({ error: "Member automation failed", detail: process.env.NODE_ENV === "production" ? undefined : error?.message });
  }
}
