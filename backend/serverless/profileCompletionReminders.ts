// GOV-03/05/09/10/12: private transactional reminders; disabled until reviewed release.
import prisma from "../lib/prisma";
import { emailConfigured, emailFrame, sendEmail } from "../lib/email";
import { missingMembershipFields, type MembershipBasics } from "../lib/membershipCompleteness";
type Candidate = MembershipBasics & { id: string; email: string };
const TEN_DAYS = 864000000;
export async function runProfileCompletionReminders(startedAt = Date.now(), now = new Date()) {
  const stats = { status: "disabled", claimed: 0, sent: 0, failed: 0, skipped: 0 };
  if (process.env.PROFILE_COMPLETION_REMINDERS_ENABLED !== "true") return stats;
  if (!emailConfigured()) return { ...stats, status: "smtp_not_configured" };
  const ledger = await prisma.$queryRaw<Array<{ ready: boolean }>>`SELECT to_regclass('public."ProfileCompletionReminderLedger"') IS NOT NULL AND to_regclass('public."RegistrationReminderLedger"') IS NOT NULL AS ready`;
  if (!ledger[0]?.ready) return { ...stats, status: "awaiting_ledger_install" };
  if (Date.now() - startedAt > 18000) return { ...stats, status: "deferred_time_budget" };
  const cutoff = new Date(now.getTime() - TEN_DAYS);
  // Bounded scan ordered by last check prevents complete records starving older incomplete profiles.
  const candidates = await prisma.$queryRaw<Candidate[]>`
    SELECT m.id
    FROM public."Member" m JOIN public."AuthUser" u ON u.id=m."authUserId"
    LEFT JOIN public."ProfileCompletionReminderLedger" r ON r."memberId"=m.id
    LEFT JOIN public."RegistrationReminderLedger" budget ON budget."authUserId"=u.id
    WHERE budget."interestAt" BETWEEN u."verifiedAt" AND ${cutoff}
      AND greatest(m."updatedAt",m."approvedAt")<=${cutoff}
      AND coalesce(budget."noticeCount",0)<2 AND NOT coalesce(budget."optedOut",false)
      AND (budget."lastAttemptAt" IS NULL OR budget."lastAttemptAt"<=${cutoff})
      AND m.status='approved' AND NOT coalesce(m."isArchived",false)
      AND u."verifiedAt" IS NOT NULL AND lower(u.email)=lower(m.email)
      AND NOT coalesce(r."optedOut",false)
      AND (r."lastAttemptAt" IS NULL OR r."lastAttemptAt"<=${cutoff})
    ORDER BY r."lastAttemptAt" ASC NULLS FIRST,m.id LIMIT 8`;
  stats.status = "checked";
  await Promise.all(candidates.map(async candidate => {
    try {
      // Serialize claims on the canonical member, with a fresh verified recipient and state.
      const current = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM public."Member" WHERE id=${candidate.id} FOR UPDATE`;
        const rows = await tx.$queryRaw<Candidate[]>`
          SELECT m.id,m."fullName",m.address,m.phone,m.email,m.cnic,m.dob,m."cnicFrontUrl",m."cnicBackUrl",m."paymentStatus",m."membershipBasis"
          FROM public."Member" m JOIN public."AuthUser" u ON u.id=m."authUserId"
          JOIN public."RegistrationReminderLedger" consent ON consent."authUserId"=u.id
          WHERE consent."interestAt" BETWEEN u."verifiedAt" AND ${cutoff} AND NOT consent."optedOut"
            AND greatest(m."updatedAt",m."approvedAt")<=${cutoff}
            AND m.id=${candidate.id} AND m.status='approved' AND NOT coalesce(m."isArchived",false)
            AND u."verifiedAt" IS NOT NULL AND lower(u.email)=lower(m.email)`;
        if (!rows[0]) return null;
        const claimed = await tx.$queryRaw<Array<{ memberId: string }>>`
          INSERT INTO public."ProfileCompletionReminderLedger" ("memberId","lastAttemptAt","lastOutcome")
          VALUES (${candidate.id},${now},'claimed')
          ON CONFLICT ("memberId") DO UPDATE SET "lastAttemptAt"=EXCLUDED."lastAttemptAt","lastOutcome"='claimed'
          WHERE NOT "ProfileCompletionReminderLedger"."optedOut"
            AND ("ProfileCompletionReminderLedger"."lastAttemptAt" IS NULL OR "ProfileCompletionReminderLedger"."lastAttemptAt"<=${cutoff})
          RETURNING "memberId"`;
        if (!claimed.length) return null;
        // GOV-05/10: reserve from the same account budget as drafts and interest.
        // Checking an already complete profile costs no email allowance.
        if (missingMembershipFields(rows[0]).length) {
          const reserved = await tx.$queryRaw<Array<{authUserId:string}>>`INSERT INTO public."RegistrationReminderLedger"
            ("authUserId","noticeCount","lastAttemptAt")
            SELECT m."authUserId",1,${now} FROM public."Member" m WHERE m.id=${candidate.id}
            ON CONFLICT ("authUserId") DO UPDATE SET
              "noticeCount"="RegistrationReminderLedger"."noticeCount"+1,"lastAttemptAt"=EXCLUDED."lastAttemptAt"
            WHERE NOT "RegistrationReminderLedger"."optedOut" AND "RegistrationReminderLedger"."noticeCount"<2
              AND ("RegistrationReminderLedger"."lastAttemptAt" IS NULL OR "RegistrationReminderLedger"."lastAttemptAt"<=${cutoff})
            RETURNING "authUserId"`;
          if (!reserved.length) return null;
        }
        return rows[0];
      });
      if (!current) { stats.skipped++; return; }
      stats.claimed++;
      const missing = missingMembershipFields(current);
      let outcome = "complete";
      if (missing.length) {
        // Final recheck observes opt-out/completion after claim. No field values in the message.
        const fresh = await prisma.$queryRaw<Candidate[]>`
          SELECT m.id,m."fullName",m.address,m.phone,m.email,m.cnic,m.dob,m."cnicFrontUrl",m."cnicBackUrl",m."paymentStatus",m."membershipBasis"
          FROM public."Member" m JOIN public."AuthUser" u ON u.id=m."authUserId"
          JOIN public."ProfileCompletionReminderLedger" r ON r."memberId"=m.id
          JOIN public."RegistrationReminderLedger" budget ON budget."authUserId"=u.id
          WHERE budget."interestAt" BETWEEN u."verifiedAt" AND ${cutoff}
            AND greatest(m."updatedAt",m."approvedAt")<=${cutoff}
            AND NOT budget."optedOut" AND budget."lastAttemptAt"=${now} AND m.id=${current.id} AND m.status='approved' AND NOT coalesce(m."isArchived",false)
            AND NOT r."optedOut" AND u."verifiedAt" IS NOT NULL
            AND lower(u.email)=lower(m.email) AND m.email=${current.email}`;
        const labels = fresh[0] ? missingMembershipFields(fresh[0]) : [];
        outcome = "skipped";
        if (labels.length) {
          try {
            const result = await sendEmail(current.email, "Please complete your membership profile",
              emailFrame("Membership profile update", "<p>Please review these required items in your private membership profile:</p><ul>" +
                labels.map(label => "<li>" + label + "</li>").join("") +
                '</ul><p><a href="https://anjumanearaian.org/member/portal">Sign in to update your profile</a></p><p>Payment items require finance review. To stop these reminders, reply to the association office.</p>'));
            outcome = result.sent ? "sent" : "failed";
          } catch { outcome = "failed"; }
        }
      }
      if (outcome === "sent") stats.sent++;
      else if (outcome === "failed") stats.failed++;
      else stats.skipped++;
      await prisma.$executeRaw`UPDATE public."ProfileCompletionReminderLedger" SET "lastOutcome"=${outcome},
        "lastSentAt"=CASE WHEN ${outcome}='sent' THEN ${now} ELSE "lastSentAt" END
        WHERE "memberId"=${candidate.id} AND "lastAttemptAt"=${now}`;
    } catch { stats.failed++; } // Claim remains durable on ambiguous SMTP/DB outcomes; no immediate replay.
  }));
  return stats;
}
