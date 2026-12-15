import prisma from "../lib/prisma";
import { emailConfigured, emailFrame, sendEmail } from "../lib/email";
import { registrationGuidePdf } from "../lib/registrationGuidePdf";

const TEN_DAYS = 10 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 8;
const SUBJECT = "اپنی انجمن کا حصہ بنیے | Please complete your membership application";
// GOV-03/09/10. Preview and delivery share the same escaped copy and fixed portal.
export function invitation(name?: string|null, progress?: number, guide=false) {
  const clean = (name || "").trim().replace(/[\r\n]+/g," ").slice(0,100);
  const known = clean && !/^applicant$/i.test(clean);
  const link = "https://anjumanearaian.org/member/register";
  const intro = (key:string, fallback:string) => {
    const value = process.env[key]?.trim();
    return value && value.length <= 400 && !/[<>@{}:/\\]/.test(value) ? value : fallback;
  };
  const ur = [known ? "محترم/محترمہ "+clean+"، السلام علیکم۔" : "السلام علیکم۔",
    intro("MEMBERSHIP_INTRO_UR","انجمن آرائیاں فیصل آباد کی رکنیت میں دلچسپی کا شکریہ۔"),
    progress === undefined ? "اپنے تصدیق شدہ اکاؤنٹ سے رکنیت کی درخواست شروع کریں۔" :
    progress === 100 ? "آپ کا فارم 100 فیصد مکمل ہے۔ درخواست ابھی جمع نہیں ہوئی۔ معلومات کا جائزہ لے کر فارم جمع کروائیں۔" :
    "آپ کا محفوظ فارم "+progress+" فیصد مکمل ہے۔ باقی ضروری معلومات درج کرکے فارم جمع کروائیں۔",
    "جہاں فیس لاگو ہو وہاں پورٹل کی ہدایات دیکھیں۔ اگر ثبوت جمع کروا چکے ہیں تو تصدیق کا انتظار کریں۔ رکنیت منظوری کے بعد جاری ہوگی۔",
    ...(guide ? ["رہنما کتابچہ منسلک ہے۔"] : [])];
  const en = [intro("MEMBERSHIP_INTRO_EN","Thank you for your interest in Anjuman-e-Araian Faisalabad."),
    progress === undefined ? "Start your membership application." : progress === 100 ?
    "Ready to submit. Please review and submit your saved application." :
    "Your saved form is "+progress+"% complete. Finish the required fields and submit.",
    "Sign in using Send Login Code. Never share your OTP.",
    "یاد دہانیاں بند کرنے کے لیے لاگ ان کرکے Stop registration reminders منتخب کریں۔",
    "To opt out, sign in and choose Stop registration reminders."];
  const escape=(v:string)=>v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const paragraphs=(lines:string[])=>lines.map(line=>"<p>"+escape(line)+"</p>").join("");
  return {subject:SUBJECT,text:[...ur,link,...en].join("\n\n"),html:emailFrame("انجمن آرائیاں فیصل آباد",
    '<div dir="rtl" lang="ur" style="font-size:16px;line-height:1.9;text-align:right">'+paragraphs(ur)+'</div>'+
    '<div style="text-align:center;background:#f2f6ef;border:1px solid #d9e4d6;border-radius:10px;padding:18px;margin:20px 0">'+
    '<a href="'+link+'" style="display:inline-block;background:#194b35;color:#ffffff;border-radius:7px;padding:13px 20px;font-size:16px;font-weight:bold;text-decoration:none">Open membership application / درخواست کھولیں</a>'+
    '<p style="font-size:13px;word-break:break-all;margin:12px 0 0">'+link+'</p></div>'+
    '<div lang="en" dir="ltr" style="font-size:15px;line-height:1.7">'+paragraphs(en)+'</div>')};
}
function failure(error:unknown) {
  const e=error as {response?:string,message?:string};
  return /\b[45]\.2\.2\b|mailbox full/i.test(String(e?.response||e?.message)) ? "mailbox_full" : "failed";
}
type Candidate={authUserId:string;email:string;name?:string;completion?:number};
type Outcome="sent"|"failed"|"skipped"|"mailbox_full";

export async function runRegistrationReminders(startedAt=Date.now(),now=new Date()){
 const stats={status:"disabled",due:0,claimed:0,sent:0,failed:0,mailbox_full:0,skipped:0,guideAttached:0};
 if(process.env.REGISTRATION_REMINDERS_ENABLED !== "true")return stats;
 // An absent ledger is a deliberate fail-closed release gate. Never send without durable deduplication.
 if(!emailConfigured())return {...stats,status:"smtp_not_configured"};
 const ledger=await prisma.$queryRaw<Array<{ready:boolean}>>`SELECT to_regclass('public."RegistrationReminderLedger"') IS NOT NULL AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='RegistrationReminderLedger' AND column_name='mailboxFull') AS ready`;
 if(!ledger[0]?.ready)return {...stats,status:"awaiting_ledger_install"};
 if(Date.now()-startedAt>18000)return {...stats,status:"deferred_time_budget"};
 const cutoff=new Date(now.getTime()-TEN_DAYS);
 const candidates=await prisma.$queryRaw<Candidate[]>`
   SELECT f."authUserId",u.email
   FROM public."FormDraft" f JOIN public."AuthUser" u ON u.id=f."authUserId"
   LEFT JOIN public."RegistrationReminderLedger" r ON r."authUserId"=u.id
   WHERE f."formType"='membership' AND f.status='incomplete' AND f.completion BETWEEN 0 AND 100
     AND f."submittedAt" IS NULL AND f."paymentStatus"='pending'
     AND f."updatedAt" <= ${cutoff} AND u."verifiedAt" IS NOT NULL
     AND u.email ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'
     AND NOT EXISTS (SELECT 1 FROM public."Member" m WHERE m."authUserId"=u.id OR lower(m.email)=lower(u.email))
     AND r."interestAt" BETWEEN u."verifiedAt" AND ${cutoff}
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
         SELECT f."authUserId",u.email,u.name,f.completion FROM public."FormDraft" f JOIN public."AuthUser" u ON u.id=f."authUserId"
         JOIN public."RegistrationReminderLedger" consent ON consent."authUserId"=u.id
         WHERE consent."interestAt" >= u."verifiedAt" AND consent."interestAt" <= ${cutoff}
           AND f."authUserId"=${candidate.authUserId} AND f."formType"='membership'
           AND f.status='incomplete' AND f.completion BETWEEN 0 AND 100 AND f."submittedAt" IS NULL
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
       ) SELECT e."authUserId",e.email,e.name,e.completion FROM eligible e JOIN claim c ON c."authUserId"=e."authUserId"`;
     if(!claim.length){stats.skipped++;return;}
     claimed=true;stats.claimed++;
     const current=await prisma.$queryRaw<Array<{eligible:boolean}>>`
       SELECT EXISTS (SELECT 1 FROM public."FormDraft" f JOIN public."AuthUser" u ON u.id=f."authUserId"
       JOIN public."RegistrationReminderLedger" r ON r."authUserId"=u.id
       WHERE f."authUserId"=${candidate.authUserId} AND f."formType"='membership'
         AND f.status='incomplete' AND f.completion BETWEEN 0 AND 100 AND f."submittedAt" IS NULL AND f."paymentStatus"='pending'
         AND f."updatedAt"<=${cutoff} AND r."interestAt" BETWEEN u."verifiedAt" AND ${cutoff}
         AND r."lastAttemptAt"=${now} AND r."lastOutcome"='claimed' AND NOT r."optedOut" AND u."verifiedAt" IS NOT NULL AND u.email=${claim[0].email}
         AND NOT EXISTS (SELECT 1 FROM public."Member" m WHERE m."authUserId"=u.id OR lower(m.email)=lower(u.email))) AS eligible`;
     let outcome:Outcome="skipped";
     if(current[0]?.eligible && Number.isInteger(claim[0].completion)){
       try{
         // Claim attachment once, even when SMTP outcome is ambiguous.
         const guide=await prisma.$queryRaw<Array<{authUserId:string}>>`
           UPDATE public."RegistrationReminderLedger" SET "guideAttemptedAt"=${now}
           WHERE "authUserId"=${candidate.authUserId} AND "lastAttemptAt"=${now}
             AND "guideAttemptedAt" IS NULL AND NOT "optedOut"
           RETURNING "authUserId"`;
         const withGuide=guide.length===1;
         const attachments=withGuide?[{filename:"Anjuman-Membership-Registration-Guide.pdf",content:registrationGuidePdf(),contentType:"application/pdf"}]:[];
         const mail=invitation(claim[0].name,claim[0].completion,withGuide);
         outcome=(await sendEmail(claim[0].email,mail.subject,mail.html,attachments,mail.text)).sent?"sent":"failed";
         if(withGuide&&outcome==="sent")stats.guideAttached++;
       }catch(error){outcome=failure(error);}
     }
     stats[outcome]++;
     // Retain the attempt even on ambiguous SMTP failure, so retries cannot create duplicates.
     await prisma.$executeRaw`UPDATE public."RegistrationReminderLedger" SET "lastOutcome"=${outcome==="mailbox_full"?"failed":outcome},"mailboxFull"=${outcome==="mailbox_full"},
       "lastSentAt"=CASE WHEN ${outcome}='sent' THEN ${now} ELSE "lastSentAt" END
       WHERE "authUserId"=${candidate.authUserId} AND "lastAttemptAt"=${now}`;
   }catch{if(!claimed)stats.skipped++;else stats.failed++; }
 }));
 return stats;
}

// GOV-03/09/10. At most two attempts across both stages. A saved draft takes precedence.
export async function runInterestReminders(startedAt:number, now:Date) {
  const counts = {sent:0, failed:0,mailbox_full:0, skipped:0};
  if (process.env.MEMBERSHIP_INTEREST_ENABLED !== "true") return {...counts,status:"disabled"};
  if (!emailConfigured()) return {...counts,status:"smtp_not_configured"};
  if (Date.now()-startedAt>18000) return {...counts,status:"deferred_time_budget"};
  const cutoff = new Date(now.getTime()-TEN_DAYS);
  const claimed = await prisma.$queryRaw<Candidate[]>`WITH due AS (
    SELECT p."authUserId",p.email,p."interestAt" FROM public."PendingMembershipInterest" p
    JOIN public."RegistrationReminderLedger" l USING ("authUserId")
    WHERE EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='RegistrationReminderLedger' AND column_name='mailboxFull') AND p."interestAt"<=${cutoff} AND l."noticeCount"<2 AND (l."lastAttemptAt" IS NULL OR l."lastAttemptAt"<=${cutoff})
    ORDER BY p."interestAt" LIMIT ${BATCH_SIZE} FOR UPDATE OF l SKIP LOCKED
  ) UPDATE public."RegistrationReminderLedger" r SET "noticeCount"=r."noticeCount"+1,"lastAttemptAt"=${now},"lastOutcome"='claimed'
    FROM due WHERE r."authUserId"=due."authUserId" AND NOT r."optedOut" AND r."interestAt"=due."interestAt"
    AND r."noticeCount"<2 AND (r."lastAttemptAt" IS NULL OR r."lastAttemptAt"<=${cutoff})
    RETURNING r."authUserId",due.email`;
  await Promise.all(claimed.map(async ({authUserId,email})=>{
    let outcome:Outcome="skipped";
    try {
      const current = await prisma.$queryRaw<Candidate[]>`SELECT p."authUserId",p.email,(SELECT name FROM public."AuthUser" WHERE id=p."authUserId") AS name
        FROM public."PendingMembershipInterest" p JOIN public."RegistrationReminderLedger" l USING ("authUserId")
        WHERE p."authUserId"=${authUserId} AND p.email=${email} AND p."interestAt"<=${cutoff}
        AND l."lastAttemptAt"=${now} AND l."lastOutcome"='claimed'`;
      if (current.length) {
        const mail=invitation(current[0].name);
        outcome=(await sendEmail(email,mail.subject,mail.html,[],mail.text)).sent?"sent":"failed";
      }
    } catch(error) { outcome=failure(error); }
    counts[outcome]++;
    await prisma.$executeRaw`UPDATE public."RegistrationReminderLedger" SET "lastOutcome"=${outcome==="mailbox_full"?"failed":outcome},"mailboxFull"=${outcome==="mailbox_full"},
      "lastSentAt"=CASE WHEN ${outcome}='sent' THEN ${now} ELSE "lastSentAt" END
      WHERE "authUserId"=${authUserId} AND "lastAttemptAt"=${now}`;
  }));
  return {...counts,status:"checked"};
}
