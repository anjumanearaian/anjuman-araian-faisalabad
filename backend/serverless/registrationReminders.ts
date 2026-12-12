import prisma from "../lib/prisma";
import { emailConfigured, emailFrame, sendEmail } from "../lib/email";
import { registrationGuidePdf } from "../lib/registrationGuidePdf";

const TEN_DAYS = 10 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 8;
const SUBJECT = "اپنی انجمن کا حصہ بنیے | Please complete your membership application";
const BODY = (withGuide:boolean, draft=true)=>emailFrame("انجمن ارائیاں فیصل آباد",
  `<div dir="rtl" lang="ur" style="text-align:right;font-size:18px;line-height:2">
  <p>السلام علیکم!</p>
  <p>آپ نے انجمن ارائیاں فیصل آباد کی رکنیت میں دلچسپی ظاہر کی، جس پر ہم آپ کے شکر گزار ہیں۔ یہ آپ کی اپنی انجمن ہے۔ ہمیں خوشی ہوگی کہ آپ بھی اس خاندان کا حصہ بنیں۔</p>
  <p>${draft ? "آپ کا فارم محفوظ ہے۔ آپ جہاں تک معلومات درج کر چکے ہیں، وہیں سے آگے بڑھ سکتے ہیں۔" : "جب بھی آپ کو سہولت ہو، رکنیت کا فارم شروع کیجیے۔"}</p>
  <p>نیچے دیے گئے لنک پر کلک کریں۔ اگر سائن اِن کرنے کو کہا جائے تو یہی ای میل درج کریں، <b dir="ltr">Send Login Code</b> دبائیں اور ای میل پر موصول ہونے والا چھ ہندسوں کا کوڈ (OTP) ویب سائٹ پر درج کریں۔ پھر باقی معلومات مکمل کر کے فارم جمع کروا دیں۔</p>
  <p><a href="https://anjumanearaian.org/member/register">${draft ? "اپنا محفوظ فارم مکمل کریں" : "رکنیت کا فارم شروع کریں"}</a></p>
  ${withGuide ? "<p>آپ کی سہولت کے لیے رہنما کتابچہ بھی ساتھ بھیجا ہے۔</p>" : ""}
  <p>خلوص کے ساتھ،<br>انجمن ارائیاں فیصل آباد</p>
  <p style="font-size:14px">اگر آپ فارم جمع کروا چکے ہیں تو مزید کچھ کرنے کی ضرورت نہیں۔ یاد دہانیاں بند کرنے کے لیے اسی لنک پر سائن اِن کر کے <span dir="ltr">Stop registration reminders</span> منتخب کریں۔ اپنا کوڈ کسی سے شیئر نہ کریں۔</p></div>`);
type Candidate={authUserId:string;email:string};
type Outcome="sent"|"failed"|"skipped";

export async function runRegistrationReminders(startedAt=Date.now(),now=new Date()){
 const stats={status:"disabled",due:0,claimed:0,sent:0,failed:0,skipped:0,guideAttached:0};
 if(process.env.REGISTRATION_REMINDERS_ENABLED !== "true")return stats;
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
     AND NOT coalesce(r."optedOut",false) AND coalesce(r."noticeCount",0)<2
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
         INSERT INTO public."RegistrationReminderLedger" ("authUserId","lastAttemptAt","lastOutcome","noticeCount")
         SELECT "authUserId",${now},'claimed',1 FROM eligible
         ON CONFLICT ("authUserId") DO UPDATE SET "noticeCount"="RegistrationReminderLedger"."noticeCount"+1,"lastAttemptAt"=EXCLUDED."lastAttemptAt","lastOutcome"='claimed'
         WHERE "RegistrationReminderLedger"."noticeCount"<2 AND NOT "RegistrationReminderLedger"."optedOut"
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
         AND f."updatedAt"<=${cutoff} AND NOT r."optedOut" AND u."verifiedAt" IS NOT NULL AND u.email=${claim[0].email}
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

// GOV-03/09/10. At most two attempts across both stages. A saved draft takes precedence.
export async function runInterestReminders(startedAt:number, now:Date) {
  const counts = {sent:0, failed:0, skipped:0};
  if (process.env.MEMBERSHIP_INTEREST_ENABLED !== "true") return {...counts,status:"disabled"};
  if (!emailConfigured()) return {...counts,status:"smtp_not_configured"};
  if (Date.now()-startedAt>18000) return {...counts,status:"deferred_time_budget"};
  const cutoff = new Date(now.getTime()-TEN_DAYS);
  const claimed = await prisma.$queryRaw<Candidate[]>`WITH due AS (
    SELECT p."authUserId",p.email,p."interestAt" FROM public."PendingMembershipInterest" p
    JOIN public."RegistrationReminderLedger" l USING ("authUserId")
    WHERE p."interestAt"<=${cutoff} AND l."noticeCount"<2 AND (l."lastAttemptAt" IS NULL OR l."lastAttemptAt"<=${cutoff})
    ORDER BY p."interestAt" LIMIT ${BATCH_SIZE} FOR UPDATE OF l SKIP LOCKED
  ) UPDATE public."RegistrationReminderLedger" r SET "noticeCount"=r."noticeCount"+1,"lastAttemptAt"=${now},"lastOutcome"='claimed'
    FROM due WHERE r."authUserId"=due."authUserId" AND NOT r."optedOut" AND r."interestAt"=due."interestAt"
    AND r."noticeCount"<2 AND (r."lastAttemptAt" IS NULL OR r."lastAttemptAt"<=${cutoff})
    RETURNING r."authUserId",due.email`;
  await Promise.all(claimed.map(async ({authUserId,email})=>{
    let outcome:Outcome="skipped";
    try {
      const current = await prisma.$queryRaw<Candidate[]>`SELECT p."authUserId",p.email
        FROM public."PendingMembershipInterest" p JOIN public."RegistrationReminderLedger" l USING ("authUserId")
        WHERE p."authUserId"=${authUserId} AND p.email=${email} AND p."interestAt"<=${cutoff}
        AND l."lastAttemptAt"=${now} AND l."lastOutcome"='claimed'`;
      if (current.length) {
        const html=BODY(false,false);
        outcome=(await sendEmail(email,SUBJECT,html)).sent?"sent":"failed";
      }
    } catch { outcome="failed"; }
    counts[outcome]++;
    await prisma.$executeRaw`UPDATE public."RegistrationReminderLedger" SET "lastOutcome"=${outcome},
      "lastSentAt"=CASE WHEN ${outcome}='sent' THEN ${now} ELSE "lastSentAt" END
      WHERE "authUserId"=${authUserId} AND "lastAttemptAt"=${now}`;
  }));
  return {...counts,status:"checked"};
}
