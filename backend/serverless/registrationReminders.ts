import prisma from "../lib/prisma";
import { emailConfigured, emailFrame, sendEmail } from "../lib/email";
import { registrationGuidePdf } from "../lib/registrationGuidePdf";

const TEN_DAYS = 10 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 8;
const SUBJECT = "Reminder: complete your Anjuman-e-Araian membership application";
const BODY = (withGuide:boolean)=>emailFrame("Complete Your Membership Application",
  '<p>Dear Applicant,</p><p>You started your membership registration with Anjuman-e-Araian Faisalabad, but your application has not yet been submitted.</p><p>Please sign in using the same email address and complete your saved form.</p><p><a href="https://anjumanearaian.org/member/register" style="display:inline-block;background:#1a4d2e;color:white;padding:12px 20px;text-decoration:none;border-radius:6px;font-weight:bold">Continue Your Registration</a></p><p>If you have already completed your application, please disregard this message. If you no longer wish to receive these reminders, reply to this email and ask our office to stop them.</p><p>Thank you for your interest in joining Anjuman-e-Araian Faisalabad.</p>' + (withGuide ? '<p>Attached is a registration guide for your reference. Your saved personal information remains available only after signing in.</p>' : ""));
type Candidate={authUserId:string;email:string};
type Outcome="sent"|"failed"|"skipped";

export async function runRegistrationReminders(startedAt=Date.now(),now=new Date()){
 const stats={status:"disabled",due:0,claimed:0,sent:0,failed:0,skipped:0,guideAttached:0};
 // An absent ledger is a deliberate fail-closed release gate. Never send without durable deduplication.
 if(!emailConfigured())return {...stats,status:"smtp_not_configured"};
 const ledger=await prisma.$queryRaw<Array<{ready:boolean}>>`SELECT to_regclass('public."RegistrationReminderLedger"') IS NOT NULL AS ready`;
 if(!ledger[0]?.ready)return {...stats,status:"awaiting_ledger_install"};
 if(Date.now()-startedAt>18000)return {...stats,status:"deferred_time_budget"};
 const cutoff=new Date(now.getTime()-TEN_DAYS);
 const candidates=await prisma.$queryRaw<Candidate[]>`
   SELECT f."authUserId",u.email
   FROM public."FormDraft" f JOIN public."AuthUser" u ON u.id=f."authUserId"
   LEFT JOIN public."RegistrationReminderLedger" r ON r."authUserId"=u.id
   WHERE f."formType"='membership' AND f.status='incomplete' AND f.completion<100
     AND f."submittedAt" IS NULL AND f."paymentStatus"='pending'
     AND f."updatedAt" <= ${cutoff} AND u."verifiedAt" IS NOT NULL
     AND u.email ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'
     AND NOT EXISTS (SELECT 1 FROM public."Member" m WHERE m."authUserId"=u.id OR lower(m.email)=lower(u.email))
     AND NOT coalesce(r."optedOut",false)
     AND (r."lastAttemptAt" IS NULL OR r."lastAttemptAt" <= ${cutoff})
   ORDER BY coalesce(r."lastAttemptAt",f."updatedAt"), f."authUserId"
   LIMIT ${BATCH_SIZE}`;
 stats.status="checked";stats.due=candidates.length;
 await Promise.all(candidates.map(async candidate=>{
   let claimed=false;
   try{
     // Claim before SMTP. Concurrent cron calls cannot send the same reminder twice.
     // Recheck the authoritative draft and linked membership, not just cached candidate data.
     const claim=await prisma.$queryRaw<Candidate[]>`
       WITH eligible AS (
         SELECT f."authUserId",u.email FROM public."FormDraft" f JOIN public."AuthUser" u ON u.id=f."authUserId"
         WHERE f."authUserId"=${candidate.authUserId} AND f."formType"='membership'
           AND f.status='incomplete' AND f.completion<100 AND f."submittedAt" IS NULL
           AND f."paymentStatus"='pending' AND f."updatedAt" <= ${cutoff}
           AND u."verifiedAt" IS NOT NULL AND u.email=${candidate.email}
           AND NOT EXISTS (SELECT 1 FROM public."Member" m WHERE m."authUserId"=u.id OR lower(m.email)=lower(u.email))
       ), claim AS (
         INSERT INTO public."RegistrationReminderLedger" ("authUserId","lastAttemptAt","lastOutcome")
         SELECT "authUserId",${now},'claimed' FROM eligible
         ON CONFLICT ("authUserId") DO UPDATE SET "lastAttemptAt"=EXCLUDED."lastAttemptAt","lastOutcome"='claimed'
         WHERE NOT "RegistrationReminderLedger"."optedOut"
           AND ("RegistrationReminderLedger"."lastAttemptAt" IS NULL OR "RegistrationReminderLedger"."lastAttemptAt"<=${cutoff})
         RETURNING "authUserId"
       ) SELECT e."authUserId",e.email FROM eligible e JOIN claim c ON c."authUserId"=e."authUserId"`;
     if(!claim.length){stats.skipped++;return;}
     claimed=true;stats.claimed++;
     const current=await prisma.$queryRaw<Array<{eligible:boolean}>>`
       SELECT EXISTS (SELECT 1 FROM public."FormDraft" f JOIN public."AuthUser" u ON u.id=f."authUserId"
       JOIN public."RegistrationReminderLedger" r ON r."authUserId"=u.id
       WHERE f."authUserId"=${candidate.authUserId} AND f."formType"='membership'
         AND f.status='incomplete' AND f.completion<100 AND f."submittedAt" IS NULL AND f."paymentStatus"='pending'
         AND f."updatedAt"<=${cutoff} AND NOT r."optedOut" AND u.email=${claim[0].email}
         AND NOT EXISTS (SELECT 1 FROM public."Member" m WHERE m."authUserId"=u.id OR lower(m.email)=lower(u.email))) AS eligible`;
     let outcome:Outcome="skipped";
     if(current[0]?.eligible){
       try{
         // Claim attachment once, even when SMTP outcome is ambiguous.
         const guide=await prisma.$queryRaw<Array<{authUserId:string}>>`
           UPDATE public."RegistrationReminderLedger" SET "guideAttemptedAt"=${now}
           WHERE "authUserId"=${candidate.authUserId} AND "lastAttemptAt"=${now}
             AND "guideAttemptedAt" IS NULL AND NOT "optedOut"
           RETURNING "authUserId"`;
         const withGuide=guide.length===1;
         const attachments=withGuide?[{filename:"Anjuman-Membership-Registration-Guide.pdf",content:registrationGuidePdf(),contentType:"application/pdf"}]:[];
         outcome=(await sendEmail(claim[0].email,SUBJECT,BODY(withGuide),attachments)).sent?"sent":"failed";
         if(withGuide&&outcome==="sent")stats.guideAttached++;
       }catch{outcome="failed";}
     }
     stats[outcome]++;
     // Retain the attempt even on ambiguous SMTP failure, so retries cannot create duplicates.
     await prisma.$executeRaw`UPDATE public."RegistrationReminderLedger" SET "lastOutcome"=${outcome},
       "lastSentAt"=CASE WHEN ${outcome}='sent' THEN ${now} ELSE "lastSentAt" END
       WHERE "authUserId"=${candidate.authUserId} AND "lastAttemptAt"=${now}`;
   }catch{if(!claimed)stats.skipped++;else stats.failed++; }
 }));
 return stats;
}
