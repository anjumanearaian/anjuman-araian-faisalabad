import { invitation } from "../serverless/registrationReminders";
import { missingMembershipFields } from "../lib/membershipCompleteness";
import { Router, Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import prisma from "../lib/prisma";
import { hasCurrentRole, requireAdmin, requireWelfareAdmin, requireMember, requireSuperAdmin } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { loginLimiter, registerLimiter } from "../middleware/rateLimiter";
import { MASTER_EMAIL, emailConfigured, emailFrame, sendEmail } from "../lib/email";
import { createReceiptPdf } from "../lib/receiptPdf";
import { createApplicationPacketPdf, rowsFromRecord } from "../lib/applicationPacketPdf";
import { historicalDocumentRows, type MemberDocumentEvidence } from "../lib/memberDocumentEvidence";

const router = Router();

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured");
  return secret;
}

import { RegisterSchema, ChildSchema } from "../lib/registrationSchema";
function membershipPayment(type: string) {
  const key = String(type || "ordinary").toLowerCase();
  if (["life", "lifetime"].includes(key)) return { category: "Life Membership Fee", amount: 3000, currency: "PKR" };
  if (key === "patron") return { category: "Patron Membership Fee", amount: 25000, currency: "PKR" };
  if (key === "overseas") return { category: "Overseas Membership Fee", amount: 100, currency: "USD" };
  return { category: "Annual Membership Fee", amount: 1000, currency: "PKR" };
}

const LoginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

const stripPassword = (member: any) => {
  const { password, ...safe } = member;
  return safe;
};

function parsePhotos(value?: string | null): string[] {
  try { return value ? JSON.parse(value) : []; } catch { return []; }
}

function canonicalDesignation(value: unknown) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const key = raw.toLowerCase().replace(/[.\-_]/g, " ").replace(/\s+/g, " ").trim();
  const aliases: Record<string, string> = {
    ceo: "Chief Executive Officer", "chief executive": "Chief Executive Officer", "chief executive officer": "Chief Executive Officer",
    md: "Managing Director", "managing director": "Managing Director", gm: "General Manager", "general manager": "General Manager",
    svp: "Senior Vice President", "senior vice president": "Senior Vice President", vp: "Vice President", "vice president": "Vice President",
    "gen sec": "General Secretary", "general secretary": "General Secretary", owner: "Owner / Proprietor", proprietor: "Owner / Proprietor",
  };
  return aliases[key] || raw;
}

function canonicalLocation(value: unknown) {
  const raw = String(value || "").trim().replace(/\s+/g, " ");
  if (!raw) return "";
  const aliases: Record<string, string> = {
    fsd: "Faisalabad", faislabad: "Faisalabad", faisalabad: "Faisalabad",
    lhr: "Lahore", lahore: "Lahore", khi: "Karachi", karachi: "Karachi",
    isb: "Islamabad", islamabad: "Islamabad", rwp: "Rawalpindi", rawalpindi: "Rawalpindi",
    multan: "Multan", gujranwala: "Gujranwala", sialkot: "Sialkot", peshawar: "Peshawar", quetta: "Quetta",
  };
  return aliases[raw.toLowerCase()] || raw;
}

function parseAmount(fee: string) {
  const match = String(fee || "").replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function frequency(fee: string) {
  const lower = String(fee || "").toLowerCase();
  if (lower.includes("month")) return "monthly";
  if (lower.includes("year") || lower.includes("annual")) return "yearly";
  return "one_time";
}

const defaultTiers = [
  { type: "ordinary", name: "Regular / Annual Member", fee: "Rs. 1,000 / year" },
  { type: "life", name: "Life Member", fee: "Rs. 3,000 once" },
  { type: "patron", name: "Patron Member", fee: "Rs. 25,000 once" },
  { type: "overseas", name: "Overseas Member", fee: "$100 / year" },
];


 // GOV-03/04/09: exact member-linked receipts only. No inferred installment allocation.
async function membershipFeeReview(db:any,id:string,type:string){
 const settings=await db.siteSettings.findUnique({where:{id:"settings"}});
 const tiers=Array.isArray(settings?.membershipTiers)&&settings.membershipTiers.length?settings.membershipTiers:defaultTiers;
 const tier=tiers.find((x:any)=>x.type===type)||defaultTiers.find(x=>x.type===type);
 const fee=type==="overseas"?null:parseAmount(tier?.fee||"");
 const rows=await db.financeTransaction.findMany({where:{memberId:id,status:"posted",direction:"credit",type:"revenue",category:{in:["Annual Membership Fee","Life Membership Fee","Patron Membership Fee","Overseas Membership Fee"]}},orderBy:[{transactionDate:"desc"},{createdAt:"desc"}],take:20,select:{id:true,amount:true,category:true,receiptNo:true,transactionDate:true}});
 const latest=rows[0]||null,matching=rows.find((x:any)=>x.category===membershipPayment(type).category)||null;
 return {label:tier?.name||type,fee:fee&&Number.isFinite(fee)?fee:null,currency:type==="overseas"?"USD":"PKR",latest,matching,exactFull:Boolean(fee&&matching&&Number(matching.amount)===fee)};
}
router.get("/:id/fee-review",requireWelfareAdmin,async(req,res,next)=>{
 res.set("Cache-Control","private, no-store");
 try{
 const id=z.string().uuid().parse(req.params.id);
 const member=await prisma.member.findUnique({where:{id},select:{membershipType:true,status:true,paymentStatus:true,updatedAt:true}});
 if(!member||(await archiveState(id))?.isArchived)return void res.sendStatus(404);
 const type=z.enum(["ordinary","life","patron","overseas"]).parse(req.query.type||member.membershipType);
 res.json({...await membershipFeeReview(prisma,id,type),member});
 }catch(e){next(e);}
});
router.patch("/:id/membership-category",requireSuperAdmin,async(req,res,next)=>{
 try{
 const id=z.string().uuid().parse(req.params.id);
 const input=z.object({type:z.enum(["ordinary","life","patron","overseas"]),reason:z.string().trim().min(5).max(500),expectedUpdatedAt:z.string().datetime()}).strict().parse(req.body);
 if((await archiveState(id))?.isArchived)return void res.sendStatus(409);
 const who=await adminActor(req);
 const saved=await prisma.$transaction(async tx=>{
 const current=await tx.member.findUnique({where:{id}});
 if(!current||current.updatedAt.getTime()!==new Date(input.expectedUpdatedAt).getTime()||current.membershipType===input.type||!["pending","approved"].includes(current.status))return false;
 const result=await tx.member.updateMany({where:{id,updatedAt:current.updatedAt,membershipType:current.membershipType},data:{membershipType:input.type,status:"pending",paymentStatus:"pending",showOnWeb:false,showOnPortal:false}});
 if(result.count!==1)return false;
 await appendMemberAudit(id,"membership_category_corrected",who,current.membershipType+" to "+input.type+"; prior status "+current.status+" / "+current.paymentStatus+"; "+input.reason,tx);
 return true;
 });
 if(!saved)return void res.status(409).json({error:"Refresh the active member record before correction."});
 res.json({saved:true});
 }catch(e){next(e);}
});
// A single read-only snapshot of the current record and narrowly scoped audit evidence.
async function memberDocumentEvidence(id: string): Promise<MemberDocumentEvidence | null> {
  const [evidence] = await prisma.$queryRaw<MemberDocumentEvidence[]>`
    SELECT m.status, m."paymentStatus", m."updatedAt",
      CASE WHEN m."paymentStatus"='recorded' THEN h.event ELSE NULL END AS historical,
      CASE WHEN m.status='approved' AND a.action='status_approved' THEN a.event ELSE NULL END AS approval
    FROM "Member" m
    LEFT JOIN LATERAL (
      SELECT jsonb_build_object('id',id,'actorName',"actorName",'actorRole',"actorRole",'reason',reason,
        'createdAt',to_char("createdAt",'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) AS event
      FROM "MemberAuditLog" WHERE "memberId"=m.id AND action='historical_payment_recorded'
      ORDER BY "createdAt" DESC,id DESC LIMIT 1
    ) h ON true
    LEFT JOIN LATERAL (
      SELECT action,jsonb_build_object('id',id,'actorName',"actorName",'actorRole',"actorRole",'reason',reason,
        'createdAt',to_char("createdAt",'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) AS event
      FROM "MemberAuditLog" WHERE "memberId"=m.id AND action IN ('status_approved','status_pending','status_rejected','status_suspended','status_expired','status_inactive','status_deceased')
      ORDER BY "createdAt" DESC,id DESC LIMIT 1
    ) a ON true
    WHERE m.id=${id} AND NOT m."isArchived"
  `;
  return evidence || null;
}

router.get("/:id/document-evidence", requireWelfareAdmin, async (req,res,next) => {
  res.set("Cache-Control","private, no-store");
  try {
    const evidence = await memberDocumentEvidence(String(req.params.id));
    if (!evidence) return void res.sendStatus(404);
    // Internal official print only. No before/after snapshots or identity uploads.
    const superAdmin = (req as any).user?.role === "super_admin";
    const limited = (event: MemberDocumentEvidence["historical"]) => event && ({...event, actorName: null, reason: null});
    res.json(superAdmin ? evidence : {...evidence, historical: limited(evidence.historical), approval: limited(evidence.approval), restrictedDetails: true});
  } catch (error) { next(error); }
});

router.get("/:id/share-summary",requireWelfareAdmin,async(req,res,next)=>{
 res.set("Cache-Control","private, no-store");
 try{
 const id=z.string().uuid().parse(req.params.id);
 const member=await prisma.member.findUnique({where:{id},select:{memberNo:true,fullName:true,membershipType:true,status:true,paymentStatus:true}});
 if(!member||(await archiveState(id))?.isArchived)return void res.sendStatus(404);
 const evidence=await memberDocumentEvidence(id);
 if(!evidence||evidence.status!==member.status||evidence.paymentStatus!==member.paymentStatus)return void res.status(409).json({error:"Record changed; refresh before preparing the summary."});
 const pdf=createApplicationPacketPdf({title:"MEMBERSHIP SUMMARY - NOT A RECEIPT",reference:member.memberNo,status:member.status,rows:[["Name",member.fullName],["Category",member.membershipType],["Payment status",member.paymentStatus],...historicalDocumentRows(evidence),["Notice","Administrative summary only. Refer to Finance for actual receipts."]]});
 res.json({filename:"Membership-summary.pdf",pdfBase64:pdf.toString("base64")});
 }catch(e){next(e);}
});

type ArchiveRow = { id: string; isArchived: boolean; archivedAt: Date | null; archivedByName: string | null; archiveReason: string | null };

async function archivedIds() {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Member" WHERE "isArchived" = true`;
  return rows.map((row) => row.id);
}

async function archiveState(id: string) {
  const rows = await prisma.$queryRaw<ArchiveRow[]>`SELECT "id", "isArchived", "archivedAt", "archivedByName", "archiveReason" FROM "Member" WHERE "id" = ${id} LIMIT 1`;
  return rows[0] || null;
}

async function adminActor(req: Request) {
  const user: any = (req as any).user || {};
  let name = "Administrator";
  if (user.id) {
    try {
      const admin = await prisma.admin.findUnique({ where: { id: String(user.id) }, select: { username: true } });
      if (admin?.username) name = admin.username;
    } catch {}
  }
  return { id: user.id ? String(user.id) : null, role: String(user.role || "super_admin"), name };
}

async function appendMemberAudit(memberId: string, action: string, actorInfo: { id: string | null; name: string; role: string }, reason?: string, db: Pick<typeof prisma, "$executeRaw"> = prisma) {
  await db.$executeRaw`INSERT INTO "MemberAuditLog" ("memberId", "action", "actorAdminId", "actorName", "actorRole", "reason") VALUES (${memberId}, ${action}, ${actorInfo.id}, ${actorInfo.name}, ${actorInfo.role}, ${reason || null})`;
}

// GOV-03/05/09/12: aggregate operational evidence only; never expose recipients or draft contents.
router.get("/notification-status", requireWelfareAdmin, async (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const ready = await prisma.$queryRaw<Array<{ registration: boolean; profile: boolean; upgraded:boolean; interest:boolean }>>`
      SELECT to_regclass('public."RegistrationReminderLedger"') IS NOT NULL AS registration,
             to_regclass('public."ProfileCompletionReminderLedger"') IS NOT NULL AS profile,
             to_regclass('public."PendingMembershipInterest"') IS NOT NULL AS interest,
             (SELECT count(*)=2 FROM information_schema.columns WHERE table_schema='public' AND table_name='RegistrationReminderLedger' AND column_name IN ('mailboxFull','attemptHistory')) AS upgraded`;
    const registration = ready[0]?.registration ? await prisma.$queryRaw<Array<{ outcome: string; count: number }>>`
      SELECT "lastOutcome" AS outcome,count(*)::int AS count FROM public."RegistrationReminderLedger" GROUP BY "lastOutcome"` : null;
    const profile = ready[0]?.profile ? await prisma.$queryRaw<Array<{ outcome: string; count: number }>>`
      SELECT "lastOutcome" AS outcome,count(*)::int AS count FROM public."ProfileCompletionReminderLedger" GROUP BY "lastOutcome"` : null;
    const completion = await prisma.$queryRaw<Array<{ status: string; count: number }>>`
      SELECT status,count(*)::int AS count FROM public."FormDraft" WHERE "formType"='membership' GROUP BY status`;
    const stages = await prisma.$queryRaw`
      SELECT CASE WHEN "submittedAt" IS NOT NULL OR status='submitted' THEN 'Submitted'
        WHEN status='incomplete' AND "paymentStatus"='pending' AND completion=100 THEN 'Ready to submit'
        WHEN status='incomplete' AND "paymentStatus"='pending' THEN 'Incomplete' ELSE 'Review' END AS stage,
        "paymentStatus" AS payment, count(*)::int AS count
      FROM public."FormDraft" WHERE "formType"='membership' GROUP BY 1,2 ORDER BY 1,2`;
    const history = ready[0]?.upgraded ? await prisma.$queryRaw`
      SELECT entry->>'at' AS attempted, entry->>'outcome' AS outcome, count(*)::int AS count
      FROM public."RegistrationReminderLedger", LATERAL jsonb_array_elements("attemptHistory") entry
      GROUP BY 1,2 ORDER BY 1 DESC LIMIT 50` : null;
    // GOV-09/10/12: report counts only, never select applicant contact information.
    // NULL means the supporting relation is absent, not zero.
    const interest = ready[0]?.interest ? (await prisma.$queryRaw<Array<{count:number}>>`
      SELECT count(DISTINCT "authUserId")::int AS count FROM public."PendingMembershipInterest"`)[0]?.count ?? 0 : null;
    const registrationStats = ready[0]?.registration ? (await prisma.$queryRaw<Array<{attemptedAccounts:number;optedOut:number;limitReached:number;lastAttemptAt:Date|null}>>`
      SELECT count(*) FILTER (WHERE "lastAttemptAt" IS NOT NULL)::int AS "attemptedAccounts",
             count(*) FILTER (WHERE "optedOut")::int AS "optedOut",
             count(*) FILTER (WHERE "noticeCount">=2)::int AS "limitReached",
             max("lastAttemptAt") AS "lastAttemptAt"
      FROM public."RegistrationReminderLedger"`)[0] : null;
    const profileStats = ready[0]?.profile ? (await prisma.$queryRaw<Array<{attemptedProfiles:number;optedOut:number;lastAttemptAt:Date|null}>>`
      SELECT count(*) FILTER (WHERE "lastAttemptAt" IS NOT NULL)::int AS "attemptedProfiles",
             count(*) FILTER (WHERE "optedOut")::int AS "optedOut",
             max("lastAttemptAt") AS "lastAttemptAt"
      FROM public."ProfileCompletionReminderLedger"`)[0] : null;
    const gates = {
      "Registration ledger upgraded": !!ready[0]?.upgraded,
      "Profile ledger": !!ready[0]?.profile,
      "Interest view": !!ready[0]?.interest,
      "SMTP configured": emailConfigured(),
      "Cron secret configured": !!process.env.CRON_SECRET,
      "Draft reminders enabled": process.env.REGISTRATION_REMINDERS_ENABLED==="true",
      "Interest reminders enabled": process.env.MEMBERSHIP_INTEREST_ENABLED==="true"
    };
    res.json({ registration, profile, completion, stages, gates, history, interest, registrationStats, profileStats, observedAt:new Date().toISOString(),
      previews: [undefined,34,100].map(progress=>invitation(null,progress).text),
      reminderSubject: invitation(null).subject,
      profileRemindersEnabled: process.env.PROFILE_COMPLETION_REMINDERS_ENABLED === "true",
      evidence: "sent means SMTP accepted, not confirmed inbox delivery; counts describe latest outcomes, not historical attempts" });
  } catch (error) { next(error); }
});

router.patch("/:id/profile-reminder-preference", requireWelfareAdmin, async (req, res, next) => {
  if (typeof req.body?.optedOut !== "boolean") return void res.status(400).json({ error: "optedOut must be a boolean" });
  try {
    const id = String(req.params.id);
    const member = await prisma.member.findUnique({ where: { id }, select: { id: true } });
    if (!member) return void res.status(404).json({ error: "Member not found" });
    const who = await adminActor(req);
    await prisma.$transaction(async tx => {
      await tx.$executeRaw`INSERT INTO public."ProfileCompletionReminderLedger" ("memberId","optedOut")
        VALUES (${id},${req.body.optedOut}) ON CONFLICT ("memberId")
        DO UPDATE SET "optedOut"=EXCLUDED."optedOut"`;
      await appendMemberAudit(id, "profile_reminder_preference", who, req.body.optedOut ? "Reminders stopped" : "Reminders enabled", tx);
    });
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ optedOut: req.body.optedOut });
  } catch (error) { next(error); }
});

router.post("/login", loginLimiter, validate(LoginSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;
    const member = await prisma.member.findFirst({ where: { email } });
    if (!member) return void res.status(401).json({ error: "Invalid credentials" });
    const state = await archiveState(member.id);
    if (state?.isArchived) return void res.status(403).json({ error: "This membership record is archived. Please contact the administration." });
    const isMatch = member.password ? await bcrypt.compare(password, member.password) : false;
    if (!isMatch) return void res.status(401).json({ error: "Invalid credentials" });
    if (member.status === "pending") return void res.status(403).json({ error: "Your account is pending admin approval. Please wait for an email or contact the administration." });
    if (["rejected", "suspended", "deceased", "inactive", "expired"].includes(member.status)) return void res.status(403).json({ error: "Your membership is not currently active. Please contact the administration." });
    const token = jwt.sign({ id: member.id, role: "member" }, getJwtSecret(), { expiresIn: "24h" });
    res.json({ token, expiresAt: new Date(Date.now() + 86400000).toISOString(), member: stripPassword(member) });
  } catch (err) { next(err); }
});

router.get("/referral-search", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = String(req.query.q || "").trim();
    if (q.length < 2) return void res.json({ members: [] });
    const excluded = await archivedIds();
    const members = await prisma.member.findMany({
      where: { status: "approved", ...(excluded.length ? { id: { notIn: excluded } } : {}), OR: [{ fullName: { contains: q, mode: "insensitive" } }, { memberNo: { contains: q, mode: "insensitive" } }] },
      take: 12, orderBy: { fullName: "asc" }, select: { id: true, memberNo: true, fullName: true, city: true },
    });
    res.json({ members });
  } catch (err) { next(err); }
});

router.post("/register", registerLimiter, requireMember, validate(RegisterSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { familyInfo, children = [], additionalPhotos, referrerMemberId, paymentSenderName, paymentMethod, paymentReference, ...memberData } = req.body;
    const authUser = (req as any).user;
    if (authUser.role !== "applicant" || String(authUser.email).toLowerCase() !== String(memberData.email).toLowerCase()) return void res.status(403).json({ error: "Please verify this email before submitting" });

    memberData.city = canonicalLocation(memberData.city);
    memberData.district = canonicalLocation(memberData.district);
    memberData.designation = canonicalDesignation(memberData.designation);

    const existing = await prisma.member.findFirst({ where: { OR: [{ email: memberData.email }, { cnic: memberData.cnic }] }, select: { email: true, cnic: true } });
    if (existing) return void res.status(409).json({ error: existing.cnic === memberData.cnic ? "A member with this CNIC already exists" : "An account with this email already exists" });

    const excluded = await archivedIds();
    const referrer = referrerMemberId ? await prisma.member.findFirst({ where: { id: referrerMemberId, status: "approved", ...(excluded.length ? { id: { notIn: excluded } } : {}) }, select: { id: true, fullName: true, memberNo: true, email: true } }) : null;
    if (referrerMemberId && !referrer) return void res.status(400).json({ error: "Selected referrer is not an active approved member" });

    const additionalPhotosJson = additionalPhotos ? JSON.stringify(additionalPhotos) : null;
    const cleanChildren = (children as any[]).map((child) => ({ fullName: String(child.fullName || "").trim(), dob: String(child.dob || ""), education: String(child.education || "") })).filter((child) => child.fullName);

    const newMember = await prisma.$transaction(async (tx) => {
      const year = new Date().getFullYear();
      const prefix = `ARA-${year}-`;
      const latest = await tx.member.findFirst({ where: { memberNo: { startsWith: prefix } }, orderBy: { memberNo: "desc" }, select: { memberNo: true } });
      const lastSeq = latest ? Number(latest.memberNo.split("-").pop() || 0) : 0;
      const memberNo = `${prefix}${String(lastSeq + 1).padStart(5, "0")}`;
      const familyData = familyInfo ? { ...familyInfo, childrenCount: String(cleanChildren.length), childrenDetails: "" } : undefined;
      const created = await tx.member.create({
        data: {
          ...memberData, localArea: memberData.localArea || null, additionalPhotos: additionalPhotosJson, password: null,
          authUserId: authUser.id, paymentStatus: "submitted", memberNo, referrerMemberId: referrer?.id || null,
          referralStatus: referrer ? "pending" : "not_provided",
          ...(familyData ? { familyInfo: { create: familyData } } : {}), ...(cleanChildren.length ? { children: { create: cleanChildren } } : {}),
        },
        include: { familyInfo: true, children: true, referrerMember: { select: { id: true, fullName: true, memberNo: true, city: true } } },
      });

      const { familyInfo: family, ...form } = req.body;
      const submission = {
        data: { form, family: family || {} }, currentStep: 5, completion: 100,
        status: "submitted", paymentStatus: "submitted", submittedAt: created.createdAt,
      };
      await tx.formDraft.upsert({
        where: { authUserId_formType: { authUserId: authUser.id, formType: "membership" } },
        update: submission,
        create: { authUserId: authUser.id, formType: "membership", ...submission },
      });

      // GOV-03/04/05: installations with the finance trigger already have this
      // source key. Only enrich pending evidence, never post a ledger entry.
      const [queue] = await tx.$queryRaw<Array<{ available: boolean }>>`
        SELECT to_regclass('"PaymentSubmission"') IS NOT NULL AS available
      `;
      if (queue.available && created.paymentProofUrl) {
        const payment = membershipPayment(created.membershipType);
        const senderName = paymentSenderName || created.fullName;
        const documents = created.additionalPhotos || "[]";
        const sourceKey = `membership-registration:${created.id}`;
        await tx.$executeRaw`
            INSERT INTO "PaymentSubmission" (
              "sourceType", "sourceRecordId", "sourceKey", "memberId", "payerName", "senderName", "category", "amount", "currency",
              "paymentMethod", "transactionReference", "proofUrl", "supportingDocuments", "description", "status"
            ) VALUES (
              'membership', ${created.id}, ${sourceKey}, ${created.id}, ${created.fullName}, ${senderName}, ${payment.category}, ${payment.amount}, ${payment.currency},
              ${paymentMethod || null}, ${paymentReference || null}, ${created.paymentProofUrl}, ${documents}, 'Submitted with membership registration; finance verification required before ledger posting.', 'pending'
            )
            ON CONFLICT ("sourceKey") DO UPDATE SET
              "senderName" = EXCLUDED."senderName",
              "paymentMethod" = EXCLUDED."paymentMethod",
              "transactionReference" = EXCLUDED."transactionReference",
              "proofUrl" = EXCLUDED."proofUrl",
              "supportingDocuments" = EXCLUDED."supportingDocuments",
              "updatedAt" = CURRENT_TIMESTAMP
            WHERE "PaymentSubmission"."status" = 'pending'
          `;
      }
      return created;
    }, { maxWait: 15000, timeout: 30000 });

    const membershipSubmissionPdf = createApplicationPacketPdf({
      title: "MEMBERSHIP APPLICATION",
      reference: newMember.memberNo,
      status: "Submitted",
      generatedAt: newMember.createdAt,
      rows: rowsFromRecord({
        ...req.body,
        familyInfo: req.body.familyInfo ? JSON.stringify(req.body.familyInfo) : "",
        children: Array.isArray(req.body.children) ? req.body.children.map((x: any) => x.fullName).join(", ") : "",
      }, ["photoUrl", "cnicFrontUrl", "cnicBackUrl", "paymentProofUrl", "additionalPhotos"]),
    });
    const membershipSubmissionAttachment = [{ filename: `Membership-${newMember.memberNo}.pdf`, content: membershipSubmissionPdf, contentType: "application/pdf" }];

    const notificationJobs = [
      sendEmail(MASTER_EMAIL, `ACTION REQUIRED · New membership + payment: ${memberData.fullName}`, emailFrame("New membership & payment submission", `<p><strong>${memberData.fullName}</strong> has submitted a ${memberData.membershipType} membership form and payment proof for review.</p><p>Email: ${memberData.email}<br>Phone: ${memberData.phone}<br>Member No: <strong>${newMember.memberNo}</strong><br>Payment proof: <strong>${memberData.paymentProofUrl ? "Submitted" : "Not submitted"}</strong>${referrer ? `<br>Referrer: ${referrer.fullName} (${referrer.memberNo})` : ""}</p><p>The complete application packet is attached for the official record. Please review the member application and Finance Verification queue.</p>`), membershipSubmissionAttachment),
      sendEmail(memberData.email, "Membership application received", emailFrame("Application received", `<p>Dear ${memberData.fullName},</p><p>Your application is complete and has been sent to the administration. Your verified session can restore the saved form on this or another device.</p><p>Reference: <strong>${newMember.memberNo}</strong></p><p>A copy of your submitted application is attached.</p>`), membershipSubmissionAttachment),
      ...(referrer?.email ? [sendEmail(referrer.email, "You were named as a membership referrer", emailFrame("Membership referral notification", `<p>Dear ${referrer.fullName},</p><p><strong>${memberData.fullName}</strong> has named you as an optional referrer in an Anjuman-e-Araian Faisalabad membership application.</p><p>This does not automatically approve or reject the application. The administration may contact you if verification is required.</p>`))] : []),
    ];
    const notificationResults = await Promise.allSettled(notificationJobs);
    for (const result of notificationResults) if (result.status === "rejected") console.error("[MEMBERSHIP_REGISTRATION_EMAIL_FAILED]", result.reason);

    res.status(201).json(stripPassword(newMember));
  } catch (err: any) {
    if (err.code === "P2002") return void res.status(409).json({ error: "Member with this CNIC or email already exists" });
    next(err);
  }
});

// GOV-03/06/09: authorize each batch against current membership and role state.
router.post("/export", requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = z.array(z.string().min(1).max(128)).min(1).max(200).safeParse(req.body?.ids);
    if (!parsed.success) return void res.status(400).json({ error: "Invalid export selection" });
    const rows = await prisma.member.findMany({
      where: { id: { in: parsed.data, notIn: await archivedIds() } },
      select: {
        id: true, formNo: true, memberNo: true, fullName: true, fatherName: true, cnic: true, dob: true,
        gender: true, bloodGroup: true, email: true, phone: true, whatsapp: true, address: true, localArea: true,
        city: true, district: true, province: true, education: true, occupation: true, designation: true,
        institutionName: true, businessName: true, membershipType: true, paymentStatus: true, status: true,
        referralStatus: true, referrerMember: { select: { fullName: true, memberNo: true } },
        familyInfo: true, children: { select: { fullName: true, education: true, dob: true } },
        showOnPortal: true, showOnWeb: true, createdAt: true, approvedAt: true, updatedAt: true, adminNote: true,
      },
    });
    if (rows.length !== parsed.data.length) return void res.status(409).json({ error: "Export selection changed. Refresh members." });
    const byId = new Map(rows.map(row => [row.id, row]));
    res.json(parsed.data.map(id => byId.get(id)));
  } catch (error) { next(error); }
});

router.post("/import", requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 2000) : [];
    if (!rows.length) return void res.status(400).json({ error: "The spreadsheet has no data rows" });
    const value = (row: any, ...names: string[]) => {
      const entries = Object.entries(row || {});
      for (const name of names) {
        const found = entries.find(([key]) => key.toLowerCase().replace(/[^a-z0-9]/g, "") === name.toLowerCase().replace(/[^a-z0-9]/g, ""));
        if (found && found[1] !== undefined && found[1] !== null) return String(found[1]).trim();
      }
      return "";
    };
    const stamp = Date.now().toString().slice(-8);
    const data = rows.map((row: any, index: number) => {
      const genderRaw = value(row, "gender", "sex").toLowerCase();
      const membershipRaw = value(row, "membershipType", "membership", "memberType", "category").toLowerCase();
      const statusRaw = value(row, "status", "memberStatus").toLowerCase();
      const paymentRaw = value(row, "paymentStatus", "payment", "feeStatus").toLowerCase();
      const gender = genderRaw.startsWith("f") ? "female" : genderRaw.startsWith("o") ? "other" : "male";
      const validStatus = ["pending", "approved", "expired", "rejected", "inactive", "suspended", "deceased"].includes(statusRaw) ? statusRaw : "approved";
      const validPayment = ["pending", "submitted", "received", "verified", "recorded", "rejected"].includes(paymentRaw) ? paymentRaw : "recorded";
      const photo = value(row, "photoUrl", "photo", "imageUrl", "profilePhoto");
      return {
        memberNo: value(row, "memberNo", "membershipNo", "memberId") || `ARA-IMP-${stamp}-${String(index + 1).padStart(4, "0")}`,
        fullName: value(row, "fullName", "name", "memberName") || "Imported Member",
        fatherName: value(row, "fatherName", "father") || "Not provided",
        cnic: value(row, "cnic", "nic") || `IMPORT-${stamp}-${index + 1}`,
        dob: value(row, "dob", "dateOfBirth", "birthday"), gender, bloodGroup: value(row, "bloodGroup", "blood"),
        email: value(row, "email", "emailAddress"), phone: value(row, "phone", "mobile", "contact"), whatsapp: value(row, "whatsapp", "whatsAppNo"),
        address: value(row, "address"), localArea: value(row, "localArea", "area", "village", "town", "tehsil") || null,
        city: canonicalLocation(value(row, "city")), district: canonicalLocation(value(row, "district")), province: value(row, "province") || "Punjab",
        occupation: value(row, "occupation", "profession") || "Not provided", education: value(row, "education", "qualification") || "Not provided",
        designation: canonicalDesignation(value(row, "designation", "role", "title")), institutionName: value(row, "institutionName", "institute", "organization"), businessName: value(row, "businessName", "business"),
        photoUrl: photo && (photo.startsWith("http://") || photo.startsWith("https://") || photo.startsWith("/api/files/") || photo.startsWith("/uploads/")) ? photo : null,
        memberCell: gender === "female" ? "women" : "male", membershipType: membershipRaw.includes("life") ? "life" : membershipRaw.includes("patron") ? "patron" : membershipRaw.includes("overseas") ? "overseas" : "ordinary",
        password: null, status: validStatus, paymentStatus: validPayment, showOnPortal: true, approvedAt: validStatus === "approved" ? new Date() : null,
      };
    });
    const result = await prisma.member.createMany({ data: data as any, skipDuplicates: true });
    res.status(201).json({ imported: result.count, skipped: data.length - result.count, template: "/templates/member-import-template.csv" });
  } catch (error) { next(error); }
});

router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  // This endpoint varies by authenticated role and contains confidential admin records.
  res.setHeader("Cache-Control", "private, no-store");
  res.vary("Authorization");
  try {
    const authHeader = req.headers.authorization;
    let isAdmin = false; let isMember = false; let isSuperAdmin = false;
    if (authHeader?.startsWith("Bearer ")) {
      try {
        const decoded = jwt.verify(authHeader.split(" ")[1], getJwtSecret()) as { role: string };
        isAdmin = ["admin", "super_admin", "welfare_manager"].includes(decoded.role) && await hasCurrentRole(decoded); isMember = decoded.role === "member"; isSuperAdmin = isAdmin && decoded.role === "super_admin";
      } catch { /* public request */ }
    }
    const page = Math.max(1, parseInt(String(req.query.page || "1")) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || "20")) || 20));
    const archiveView = String(req.query.archived || "active");
    if (archiveView !== "active" && !isSuperAdmin) return void res.status(403).json({ error: "Only Super Admin can view archived member records." });
    const archived = await archivedIds();
    let where: any = {};
    if (archiveView === "only") where.id = { in: archived.length ? archived : ["__none__"] };
    else if (archiveView === "all") { /* super admin all records */ }
    else if (archived.length) where.id = { notIn: archived };

    if (isAdmin) { const status = req.query.status ? String(req.query.status) : undefined; if (status) where.status = status; }
    else if (isMember) { where.status = "approved"; where.OR = [{ showOnPortal: true }, { visibility: "public" }]; }
    else { where.status = "approved"; where.OR = [{ showOnWeb: true }, { visibility: "public" }]; }

    const [members, total] = await Promise.all([
      prisma.member.findMany({
        where, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        select: {
          id: true, memberNo: true, formNo: true, fullName: true, fatherName: true, email: true, phone: true, whatsapp: true, whatsappPublic: true,
          city: true, district: true, province: true, localArea: true, occupation: true, education: true, designation: true, institutionName: true, businessName: true,
          memberCell: true, membershipType: true, photoUrl: true, status: true, paymentStatus: true, createdAt: true, approvedAt: true, isFeatured: true, isFeaturedPortal: true,
          showOnPortal: true, showOnWeb: true, visibility: true,
          ...(isAdmin ? { cnic: true, dob: true, bloodGroup: true, gender: true, address: true, adminNote: true, rejectionReason: true, familyInfo: true, children: true, referralStatus: true, referrerMemberId: true, referrerMember: { select: { id: true, memberNo: true, fullName: true, city: true } }, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true } : {})
        }
      }), prisma.member.count({ where }),
    ]);

    const archiveMeta = archiveView !== "active" && members.length
      ? await prisma.$queryRaw<Array<{ id: string; archivedAt: Date | null; archivedByName: string | null; archiveReason: string | null }>>`SELECT "id", "archivedAt", "archivedByName", "archiveReason" FROM "Member" WHERE "id" = ANY(${members.map((m: any) => m.id)}::text[])`
      : [];
    const metaById = new Map(archiveMeta.map((x) => [x.id, x]));

    const parsedMembers = members.map((m: any) => {
      if (isAdmin) return { ...m, missingMembershipFields: missingMembershipFields(m), additionalPhotos: parsePhotos(m.additionalPhotos), ...(metaById.get(m.id) || {}) };
      return { id: m.id, memberNo: m.memberNo, fullName: m.fullName, city: m.city, district: m.district, province: m.province, occupation: m.occupation, education: m.education, designation: m.designation, institutionName: m.institutionName, businessName: m.businessName, memberCell: m.memberCell, membershipType: m.membershipType, photoUrl: m.photoUrl, isFeatured: m.isFeatured, isFeaturedPortal: m.isFeaturedPortal, whatsappPublic: m.whatsappPublic, whatsapp: m.whatsappPublic ? m.whatsapp : "", createdAt: m.createdAt, approvedAt: m.approvedAt };
    });
    res.json({ members: parsedMembers, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } });
  } catch (err) { next(err); }
});

router.patch("/:id/status", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived members are locked. Super Admin must restore the record before changing status." });
    const { status, adminNote, rejectionReason } = req.body;
    const validStatuses = ["pending", "approved", "expired", "rejected", "inactive", "suspended", "deceased"];
    if (!validStatuses.includes(status)) return void res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` });

    const current = await prisma.member.findUnique({ where: { id }, select: { id: true, memberNo: true, fullName: true, email: true, membershipType: true, paymentStatus: true, status: true, approvedAt: true } });
    if (!current) return void res.status(404).json({ error: "Member not found" });
    if (status === "approved" && !["received", "verified", "recorded"].includes(String(current.paymentStatus || ""))) return void res.status(400).json({ error: "Verify or record the membership fee before approving this member." });

    const settings = status === "approved" ? await prisma.siteSettings.findUnique({ where: { id: "settings" } }) : null;
    const tiers = ((settings?.membershipTiers as any[])?.length ? settings?.membershipTiers as any[] : defaultTiers);
    const tier = tiers.find((t: any) => String(t.type) === current.membershipType) || defaultTiers.find((t) => t.type === current.membershipType) || defaultTiers[0];
    const amount = parseAmount(tier?.fee || "0");
    const isRenewal = status === "approved" && current.status === "expired";
    const historicalPayment = current.paymentStatus === "recorded";
    if(status==="approved"&&current.status==="approved")return void res.json(current);
    if(status==="approved"&&!historicalPayment&&current.membershipType!=="overseas"){
      const review=await membershipFeeReview(prisma,id,current.membershipType);
      if(!review.exactFull)return void res.status(409).json({error:"A matching posted receipt for this category's configured fee is required. Review Fee & category; installments require separate reconciliation."});
    }
    if (historicalPayment && isRenewal) return void res.status(409).json({ error: "A historical payment cannot renew an expired membership. Verify the renewal separately." });
    const renewalStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const reference = isRenewal ? `membership:${current.id}:renewal:${renewalStamp}` : `membership:${current.id}`;
    const receiptNo = isRenewal ? `AAF-RCP-${current.memberNo}-R${renewalStamp}` : `AAF-RCP-${current.memberNo}`;

    const who = await adminActor(req);
    const result = await prisma.$transaction(async (tx) => {
      const member = await tx.member.update({
        where: { id }, data: { status, adminNote, rejectionReason, approvedAt: status === "approved" ? new Date() : null },
        select: { id: true, memberNo: true, fullName: true, email: true, phone: true, status: true, membershipType: true, paymentStatus: true, createdAt: true, approvedAt: true }
      });
      let receipt: any = null;
      if (status === "approved" && !historicalPayment) {
        receipt = await tx.revenueRecord.upsert({
          where: { reference },
          update: { customerName: current.fullName, itemName: tier?.name || "Membership", amount, paymentFrequency: frequency(tier?.fee || ""), receiptNo },
          create: { customerName: current.fullName, itemType: "membership", itemName: tier?.name || "Membership", amount, paymentFrequency: frequency(tier?.fee || ""), reference, receiptNo },
        });
      }
      await appendMemberAudit(id, "status_" + status, who, status === "approved" && historicalPayment ? "Existing member approved on recorded historical membership payment; no new revenue or receipt." : undefined, tx);
      return { member, receipt };
    });

    if (["approved", "rejected", "suspended"].includes(status)) {
      try {
        const approvedRecord = status === "approved"
          ? await prisma.member.findUnique({ where: { id }, include: { familyInfo: true, children: true } })
          : null;
        const approvalEvidence = approvedRecord ? await memberDocumentEvidence(id) : null;
        const approvalAttachments = status === "approved" && approvedRecord && approvalEvidence && approvalEvidence.status === "approved" && approvalEvidence.paymentStatus === approvedRecord.paymentStatus ? [
          {
            filename: `Membership-${result.member.memberNo}-Approved.pdf`,
            content: createApplicationPacketPdf({
              title: "APPROVED MEMBERSHIP FORM",
              reference: result.member.memberNo,
              status: "Approved",
              generatedAt: result.member.approvedAt || new Date(),
              rows: [...historicalDocumentRows(approvalEvidence), ...rowsFromRecord({
                ...approvedRecord,
                familyInfo: approvedRecord.familyInfo ? JSON.stringify(approvedRecord.familyInfo) : "",
                children: approvedRecord.children?.map((x: any) => x.fullName).join(", ") || "",
              }, ["id", "password", "authUserId", "photoUrl", "cnicFrontUrl", "cnicBackUrl", "paymentProofUrl", "additionalPhotos", "adminNote"])],
            }),
            contentType: "application/pdf",
          },
          ...(result.receipt ? [{
            filename: `Receipt-${receiptNo}.pdf`,
            content: createReceiptPdf({
              receiptNo,
              date: result.receipt.date,
              payerName: result.member.fullName,
              itemName: tier?.name || "Membership",
              amount: Number(result.receipt.amount || amount),
              paymentStatus: "Verified",
              reference,
            }),
            contentType: "application/pdf",
          }] : []),
        ] : [];

        const delivery = await sendEmail(
          result.member.email,
          status === "approved" ? (isRenewal ? "Your membership has been renewed" : "Your membership is approved") : "Membership application update",
          emailFrame(status === "approved" ? (isRenewal ? "Membership renewed" : "Membership approved") : "Application update", status === "approved"
            ? historicalPayment ? `<p>Your membership is approved. Historical payment recorded; no new payment or receipt was issued.</p>` : `<p>Dear ${result.member.fullName},</p><p>Your Anjuman-e-Araian Faisalabad membership has been ${isRenewal ? "renewed and reactivated" : "approved"}.</p><p>Member No: <strong>${result.member.memberNo}</strong><br>Receipt No: <strong>${receiptNo}</strong><br>Recorded Fee: <strong>${tier?.fee || amount}</strong>${["ordinary","annual","overseas"].includes(String(result.member.membershipType || "").toLowerCase()) && result.member.approvedAt ? `<br>Annual membership valid until: <strong>${new Date(new Date(result.member.approvedAt).setFullYear(new Date(result.member.approvedAt).getFullYear() + 1)).toLocaleDateString("en-GB")}</strong>` : ""}</p><p>${approvalAttachments.length ? "Your approved membership form and official receipt are attached to this email." : "Request the current official membership form and receipt from the administration."}</p>`
            : `<p>Dear ${result.member.fullName},</p><p>Your membership/application status is now <strong>${status}</strong>. ${rejectionReason || "Please contact the office for details."}</p>`),
          approvalAttachments,
        );
        if (status === "approved") {
          await sendEmail(
            MASTER_EMAIL,
            `Membership approved · ${result.member.memberNo} · ${result.member.fullName}`,
            emailFrame("Membership approval recorded", `<p><strong>${result.member.fullName}</strong> has been approved.</p><p>Member No: <strong>${result.member.memberNo}</strong><br>Payment status: <strong>${result.member.paymentStatus}</strong><br>Approval date: <strong>${new Date(result.member.approvedAt || new Date()).toLocaleString("en-GB")}</strong></p><p>${historicalPayment ? "The approved form is attached. No new payment receipt was issued." : "The approved form and receipt are attached for the official record."}</p>`),
            approvalAttachments,
          );
        }
        if (!delivery.sent) {
          console.error("[MEMBERSHIP_STATUS_EMAIL_NOT_SENT]", { memberId: result.member.id, status, reason: delivery.reason });
        }
      } catch (error: any) {
        console.error("[MEMBERSHIP_STATUS_EMAIL_FAILED]", {
          memberId: result.member.id,
          status,
          code: error?.code || "MAIL_FAILED",
          responseCode: error?.responseCode,
          message: error?.message,
        });
      }
    }
    res.json({ ...result.member, receipt: result.receipt ? { receiptNo: result.receipt.receiptNo, reference: result.receipt.reference, amount: result.receipt.amount } : null });
  } catch (err: any) {
    if (err.code === "P2025") return void res.status(404).json({ error: "Member not found" });
    next(err);
  }
});

router.get("/:id/receipt", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const user = (req as any).user;
    const state = await archiveState(id);
    if (state?.isArchived) return void res.status(404).json({ error: "Membership record is archived." });
    const member = await prisma.member.findUnique({ where: { id }, select: { id: true, authUserId: true, memberNo: true, fullName: true, membershipType: true } });
    if (!member) return void res.status(404).json({ error: "Member not found" });
    const isAdmin = ["admin", "super_admin", "welfare_manager"].includes(String(user.role));
    const ownsLegacy = user.role === "member" && user.id === member.id;
    const ownsVerified = user.role === "applicant" && user.id === member.authUserId;
    if (!isAdmin && !ownsLegacy && !ownsVerified) return void res.status(403).json({ error: "You cannot access this receipt" });
    const record = await prisma.revenueRecord.findFirst({ where: { reference: { startsWith: `membership:${id}` } }, orderBy: { date: "desc" } });
    if (!record || !record.receiptNo) return void res.status(404).json({ error: "No official receipt has been generated for this member yet" });
    const pdf = createReceiptPdf({ receiptNo: record.receiptNo, date: record.date, payerName: record.customerName, memberNo: member.memberNo, itemName: record.itemName, amount: record.amount, paymentStatus: "Verified", reference: record.reference });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${record.receiptNo}.pdf"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(pdf);
  } catch (err) { next(err); }
});

router.get("/:id/audit", requireSuperAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = await prisma.$queryRaw<any[]>`SELECT "id", "memberId", "action", "actorAdminId", "actorName", "actorRole", "reason", "beforeData" - 'password' AS "beforeData", "afterData" - 'password' AS "afterData", "createdAt" FROM "MemberAuditLog" WHERE "memberId" = ${String(req.params.id)} ORDER BY "createdAt" ASC`;
    res.json(rows);
  } catch (err) { next(err); }
});

router.patch("/:id/restore", requireSuperAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = String(req.body?.reason || "Restored after Super Admin review").trim();
    if (reason.length < 3) return void res.status(400).json({ error: "A restore reason is required." });
    const state = await archiveState(id);
    if (!state) return void res.status(404).json({ error: "Member not found" });
    if (!state.isArchived) return void res.json({ success: true, message: "Member is already active." });
    const who = await adminActor(req);
    await prisma.$executeRaw`UPDATE "Member" SET "isArchived" = false, "archivedAt" = NULL, "archivedByAdminId" = NULL, "archivedByName" = NULL, "archiveReason" = NULL WHERE "id" = ${id}`;
    await appendMemberAudit(id, "restored_by_super_admin", who, reason);
    res.json({ success: true, message: "Member restored to the active registry." });
  } catch (err) { next(err); }
});

// GOV-05/11: fail closed when application and database guard are out of sync.
// This is a diagnostic only, never a replacement for the database authorization trigger.
const HISTORICAL_SCHEMA_NOT_READY = "Historical payments are temporarily unavailable: database migration MEMBER-LEGACY-PAY-01 has not been activated. No changes saved.";
async function historicalGuardReady(db: Pick<typeof prisma, "$queryRaw"> = prisma, submitted = false) {
  const [row] = await db.$queryRaw<Array<{ready:boolean}>>`
    SELECT EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='require_approved_payment_submission' AND p.pronargs=0
        AND pg_catalog.pg_get_functiondef(p.oid) LIKE '%historical_payment_recorded%'
        AND pg_catalog.pg_get_functiondef(p.oid) LIKE '%pg_current_xact_id%'
        AND pg_catalog.pg_get_functiondef(p.oid) LIKE '%Final payment verification requires Finance approval%'
        AND (NOT ${submitted} OR pg_catalog.pg_get_functiondef(p.oid) LIKE '%AEA-068-SUPERADMIN-SUBMITTED-01%')) AS ready
  `;
  return row?.ready===true;
}
// GOV-01/03/04/05/09/12: protected classification register; no ledger posting.
router.get("/historical-payment-register", requireSuperAdmin, async (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const rows = await prisma.$queryRaw<Array<{
      id: string; memberNo: string; fullName: string; paymentStatus: string; membershipType: string;
      emailPresent: boolean; hasProof: boolean; hasOnlinePayment: boolean;
      historicalNote: string | null; recordedAt: Date | null; recordedBy: string | null;
      originalReceiptNo: string | null; acknowledgementState: string | null; notificationState: string | null;
    }>>`
      SELECT m.id,m."memberNo",m."fullName",m."paymentStatus",m."membershipType",
        length(trim(coalesce(m.email,'')))>0 AS "emailPresent",
        length(trim(coalesce(m."paymentProofUrl",'')))>0 AS "hasProof",
        EXISTS (SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType"='membership'
          AND p."sourceRecordId"=m.id AND p.status IN ('pending','approved')) AS "hasOnlinePayment",
        a.reason AS "historicalNote",a."createdAt" AS "recordedAt",a."actorName" AS "recordedBy",
        doc."afterData"->>'receiptNo' AS "originalReceiptNo", doc.action AS "acknowledgementState", delivery.action AS "notificationState"
      FROM "Member" m LEFT JOIN LATERAL (
        SELECT reason,"createdAt","actorName" FROM "MemberAuditLog"
        WHERE "memberId"=m.id AND action='historical_payment_recorded'
        ORDER BY "createdAt" DESC,id DESC LIMIT 1
      ) a ON true
      LEFT JOIN LATERAL (SELECT action,"afterData" FROM "MemberAuditLog" WHERE "memberId"=m.id AND action='historical_receipt_reference_confirmed' ORDER BY "createdAt" DESC,id DESC LIMIT 1) doc ON true
      LEFT JOIN LATERAL (SELECT action FROM "MemberAuditLog" WHERE "memberId"=m.id AND action IN ('historical_notice_started','historical_notice_accepted','historical_notice_rejected','historical_notice_uncertain') ORDER BY "createdAt" DESC,id DESC LIMIT 1) delivery ON true
      WHERE NOT m."isArchived" AND m.status='approved' ORDER BY m."memberNo",m.id
    `;
    res.json({ rows });
  } catch (err) { next(err); }
});

// GOV-04/05/09/12: immutable evidence of an ORIGINAL receipt, not a new ledger entry.
// The old paper sequence is not known to this system; no synthetic number is allocated.
const HistoricalReceiptSchema = z.object({
  receiptNo: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/),
  paidDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().positive().max(1000000000).refine(n=>Math.abs(n*100-Math.round(n*100))<0.0001),
  evidence: z.string().trim().min(5).max(500),
  confirmed: z.literal(true)
});
function historicalReceiptDate(value:string) {
  const date=new Date(value+"T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value && date<=new Date();
}
router.post("/:id/historical-receipt", requireSuperAdmin, async(req,res,next)=>{
  try {
    const id=String(req.params.id), parsed=HistoricalReceiptSchema.safeParse(req.body);
    if(!parsed.success||!historicalReceiptDate(parsed.data.paidDate))return void res.status(400).json({error:"Provide the actual original receipt number, payment date, PKR amount and register evidence."});
    const who=await adminActor(req), data=parsed.data;
    if(!who.id||who.role!=="super_admin")return void res.status(403).json({error:"Super Admin access required."});
    const ok=await prisma.$transaction(async tx=>{
      // Serialize original-receipt confirmations; do not touch the live ledger sequence.
      await tx.$queryRaw`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(681401)) q`;
      const [member]=await tx.$queryRaw<Array<{eligible:boolean}>>`SELECT (NOT "isArchived" AND status='approved' AND "paymentStatus"='recorded') AS eligible FROM "Member" WHERE id=${id} FOR UPDATE`;
      if(!member?.eligible)return false;
      const [conflict]=await tx.$queryRaw<Array<{exists:boolean}>>`SELECT (
        EXISTS(SELECT 1 FROM "MemberAuditLog" WHERE action='historical_receipt_reference_confirmed' AND ("memberId"=${id} OR lower("afterData"->>'receiptNo')=lower(${data.receiptNo})))
        OR EXISTS(SELECT 1 FROM "RevenueRecord" WHERE lower("receiptNo")=lower(${data.receiptNo}) AND reference IS DISTINCT FROM ('membership:'||${id}))
        OR EXISTS(SELECT 1 FROM "FinanceTransaction" WHERE lower("receiptNo")=lower(${data.receiptNo}) AND "memberId" IS DISTINCT FROM ${id})
      ) AS "exists"`;
      if(conflict?.exists)return false;
      // If an existing same-number digital receipt is present, its amount and date must agree.
      const [mismatch]=await tx.$queryRaw<Array<{exists:boolean}>>`SELECT (
        EXISTS(SELECT 1 FROM "RevenueRecord" WHERE lower("receiptNo")=lower(${data.receiptNo}) AND (amount IS DISTINCT FROM ${data.amount} OR date::date IS DISTINCT FROM ${data.paidDate}::date))
        OR EXISTS(SELECT 1 FROM "FinanceTransaction" WHERE lower("receiptNo")=lower(${data.receiptNo}) AND (amount IS DISTINCT FROM ${data.amount} OR "transactionDate"::date IS DISTINCT FROM ${data.paidDate}::date OR status<>'posted'))
      ) AS "exists"`;
      if(mismatch?.exists)return false;
      await tx.$executeRaw`INSERT INTO "MemberAuditLog" ("memberId",action,"actorAdminId","actorName","actorRole",reason,"afterData") VALUES (${id},'historical_receipt_reference_confirmed',${who.id},${who.name},${who.role},${data.evidence},${JSON.stringify({receiptNo:data.receiptNo,paidDate:data.paidDate,amount:data.amount})}::jsonb)`;
      return true;
    });
    if(!ok)return void res.status(409).json({error:"Record not eligible, original number already confirmed, or existing receipt details conflict. Review; no financial change was made."});
    res.json({saved:true});
  }catch(err){next(err);}
});
async function historicalAcknowledgementData(id:string){
  const rows=await prisma.$queryRaw<Array<{memberNo:string;fullName:string;email:string;verifiedEmail:string|null;receiptNo:string;paidDate:string;amount:string;recordedAt:Date}>>`
    SELECT m."memberNo",m."fullName",m.email,
      CASE WHEN au."verifiedAt" IS NOT NULL AND lower(trim(au.email))=lower(trim(m.email)) THEN au.email END AS "verifiedEmail",
      a."afterData"->>'receiptNo' AS "receiptNo",a."afterData"->>'paidDate' AS "paidDate",a."afterData"->>'amount' AS amount,
      COALESCE((SELECT max(b."createdAt") FROM "MemberAuditLog" b WHERE b."memberId"=m.id AND b.action='historical_payment_recorded'),a."createdAt") AS "recordedAt"
    FROM "Member" m JOIN "MemberAuditLog" a ON a."memberId"=m.id AND a.action='historical_receipt_reference_confirmed'
    LEFT JOIN "AuthUser" au ON au.id=m."authUserId"
    WHERE m.id=${id} AND NOT m."isArchived" AND m.status='approved' AND m."paymentStatus"='recorded' LIMIT 1`;
  return rows[0] || null;
}
async function historicalAcknowledgement(id:string){
  const row=await historicalAcknowledgementData(id);
  if(!row)return null;
  // The existing PDF renderer is ASCII-only: reject unsupported names instead of corrupting them.
  if(!/^[\x20-\x7E]+$/.test(row.fullName)||!/^[\x20-\x7E]+$/.test(row.memberNo))return null;
  const pdf=createReceiptPdf({receiptNo:row.receiptNo,date:row.paidDate+"T00:00:00Z",payerName:row.fullName,memberNo:row.memberNo,itemName:"Membership fee previously received",amount:Number(row.amount),paymentStatus:"Recorded - previously paid",historicalRecordedAt:row.recordedAt});
  return {row,pdf};
}
// Unicode-capable browser print uses structured data and safe text rendering.
router.get("/:id/historical-receipt-print",requireSuperAdmin,async(req,res,next)=>{
  try{
    res.setHeader("Cache-Control","private, no-store");
    const row=await historicalAcknowledgementData(String(req.params.id));
    if(!row)return void res.status(409).json({error:"Original receipt details must be confirmed first."});
    res.json({memberNo:row.memberNo,fullName:row.fullName,receiptNo:row.receiptNo,paidDate:row.paidDate,amount:row.amount,recordedAt:row.recordedAt});
  }catch(err){next(err);}
});
router.get("/:id/historical-receipt",requireSuperAdmin,async(req,res,next)=>{
  try{
    res.setHeader("Cache-Control","private, no-store");
    const result=await historicalAcknowledgement(String(req.params.id));
    if(!result)return void res.status(409).json({error:"Original receipt details are missing or the name requires a Unicode-capable PDF renderer."});
    res.json({filename:"Historical-Payment-Acknowledgement.pdf",pdfBase64:result.pdf.toString("base64")});
  }catch(err){next(err);}
});
// Explicit per-member send, never a side effect of marking Recorded.
// An uncertain SMTP attempt is locked against repeat sends pending manual review.
router.post("/:id/historical-notice",requireSuperAdmin,async(req,res,next)=>{
  try{
    if(req.body?.confirmed!==true)return void res.status(400).json({error:"Explicit delivery confirmation is required."});
    const id=String(req.params.id),who=await adminActor(req);
    if(!who.id||who.role!=="super_admin")return void res.status(403).json({error:"Super Admin access required."});
    const result=await historicalAcknowledgement(id);
    if(!result||!result.row.verifiedEmail)return void res.status(409).json({error:"Original receipt and a matching verified account email are required."});
    if(!emailConfigured())return void res.status(409).json({error:"Email service is not configured."});
    const reserved=await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM "Member" WHERE id=${id} FOR UPDATE`;
      const [existing]=await tx.$queryRaw<Array<{exists:boolean}>>`SELECT EXISTS(SELECT 1 FROM "MemberAuditLog" WHERE "memberId"=${id} AND action='historical_notice_started') AS "exists"`;
      if(existing?.exists)return false;
      await appendMemberAudit(id,"historical_notice_started",who,"Explicit Super Admin delivery request",tx);
      return true;
    });
    if(!reserved)return void res.status(409).json({error:"A delivery attempt already exists. Review audit before any retry."});
    let state="historical_notice_uncertain";
    try{
      const delivery=await sendEmail(result.row.verifiedEmail,"Confirmation of previously received membership payment",emailFrame("Historical membership payment acknowledgement","<p>Your earlier membership fee has been recorded in the digital register. No new payment is required for that fee. The acknowledgement of the original receipt is attached.</p>"),[{filename:"Historical-Payment-Acknowledgement.pdf",content:result.pdf,contentType:"application/pdf"}]);
      state=delivery.sent?"historical_notice_accepted":"historical_notice_rejected";
    }catch{}
    await appendMemberAudit(id,state,who,"SMTP outcome only; not proof of inbox delivery");
    res.json({state});
  }catch(err){next(err);}
});

// GOV-04/05/09/12: notify the active verified Finance Officer, without sending member details.
// Explicit Super Admin action; one aggregate notification per historical event set.
router.post("/historical-payment-register/finance-notice",requireSuperAdmin,async(req,res,next)=>{
  try{
    if(req.body?.confirmed!==true)return void res.status(400).json({error:"Confirm the finance notification first."});
    const who=await adminActor(req);
    if(!who.id||who.role!=="super_admin")return void res.status(403).json({error:"Super Admin access required."});
    if(!emailConfigured())return void res.status(409).json({error:"Email service is not configured."});
    const reserved=await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(681402)) q`;
      const officers=await tx.$queryRaw<Array<{id:string;email:string}>>`
        SELECT DISTINCT m.id,au.email FROM "OrganizationAssignment" a
        JOIN "Member" m ON m.id=a."memberId" JOIN "AuthUser" au ON au.id=m."authUserId"
        WHERE a."isActive" AND lower(trim(a.role)) IN ('finance secretary','finance officer','finance_secretary','finance_officer','assistant finance secretary','assistant_finance_secretary')
          AND m.status='approved' AND NOT m."isArchived" AND au."verifiedAt" IS NOT NULL
          AND length(trim(au.email))>0 AND lower(trim(au.email))=lower(trim(m.email))`;
      if(officers.length!==1)return {kind:"officer_unavailable" as const};
      const rows=await tx.$queryRaw<Array<{id:string}>>`
        SELECT m.id FROM "Member" m WHERE NOT m."isArchived" AND m.status='approved' AND m."paymentStatus"='recorded'
          AND EXISTS(SELECT 1 FROM "MemberAuditLog" a WHERE a."memberId"=m.id AND a.action='historical_payment_recorded')
          AND NOT EXISTS(SELECT 1 FROM "MemberAuditLog" a WHERE a."memberId"=m.id AND a.action='historical_finance_notice_started')
        ORDER BY m.id FOR UPDATE OF m`;
      if(!rows.length)return {kind:"nothing_new" as const};
      for(const row of rows)await appendMemberAudit(row.id,"historical_finance_notice_started",who,"Aggregate finance intimation reserved",tx);
      return {kind:"reserved" as const,ids:rows.map(row=>row.id),email:officers[0].email};
    },{timeout:60000});
    if(reserved.kind==="officer_unavailable")return void res.status(409).json({error:"Exactly one active Finance Officer with a matching verified email is required. Check governance assignments."});
    if(reserved.kind==="nothing_new")return void res.json({state:"nothing_new",count:0});
    let state="historical_finance_notice_uncertain";
    try{
      const result=await sendEmail(reserved.email,"Historical membership payment intimation",emailFrame("Historical membership payment intimation",`<p>${reserved.ids.length} previously paid membership record(s) have been marked Recorded. This is an information-only update: no new funds, ledger entries or receipt serials were created.</p><p>Review the protected Finance Dashboard for the updated counts.</p>`));
      state=result.sent?"historical_finance_notice_accepted":"historical_finance_notice_rejected";
    }catch{}
    await prisma.$transaction(async tx=>{
      for(const id of reserved.ids)await appendMemberAudit(id,state,who,"Aggregate SMTP outcome; inbox delivery not confirmed",tx);
    },{timeout:60000});
    res.json({state,count:reserved.ids.length});
  }catch(err){next(err);}
});

// Bulk confirmation is explicit, Super Admin only, limited to the selected
// currently pending approved members. Any conflict rolls back the entire batch.
router.post("/historical-payment-register/record", requireSuperAdmin, async (req, res, next) => {
  try {
    const parsed = z.object({
      ids: z.array(z.string().uuid()).min(1).max(200),
      confirmedHistorical: z.literal(true),
      reason: z.string().trim().min(5).max(500),
    }).safeParse(req.body);
    if (!parsed.success || new Set(parsed.data.ids).size !== parsed.data.ids.length)
      return void res.status(400).json({error:"Select unique member records and confirm the historical payment register."});
    const who = await adminActor(req);
    if (!who.id || who.role !== "super_admin") return void res.status(403).json({error:"Super Admin access required."});
    if (!(await historicalGuardReady())) return void res.status(503).json({error:HISTORICAL_SCHEMA_NOT_READY});
    const ids = [...parsed.data.ids].sort();
    const result = await prisma.$transaction(async tx => {
      // Acquire locks in a stable order; no updates until every row passes.
      for (const id of ids) {
        const [row] = await tx.$queryRaw<Array<{eligible: boolean}>>`
          SELECT (NOT m."isArchived" AND m.status='approved' AND m."paymentStatus"='pending'
            AND length(trim(coalesce(m."paymentProofUrl",'')))=0
            AND NOT EXISTS (SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType"='membership'
              AND p."sourceRecordId"=m.id AND p.status IN ('pending','approved'))) AS eligible
          FROM "Member" m WHERE m.id=${id} FOR UPDATE OF m
        `;
        if (!row?.eligible) return { conflict: true, count: 0 };
      }
      for (const id of ids) {
        await appendMemberAudit(id,"historical_payment_recorded",who,parsed.data.reason,tx);
        await tx.member.update({where:{id},data:{paymentStatus:"recorded"}});
      }
      return {conflict:false,count:ids.length};
    }, {timeout: 60000});
    if (result.conflict) return void res.status(409).json({error:"One or more selected records changed or are not eligible. No batch changes were saved. Refresh and review."});
    res.json({count:result.count});
  } catch (err: any) {
    if (/Final payment verification requires Finance approval/.test(String(err?.message))) return void res.status(409).json({error:"Database payment protection rejected the batch. No changes saved; ask the administrator to verify the migration and payment evidence."});
    if (/Use the authorized historical membership payment action/.test(String(err?.message))) return void res.status(409).json({error:"Historical authorization rejected the batch. No changes saved; refresh and review the selected records."});
    next(err);
  }
});

// GOV-02/05/09/11: scope friendly failures to member writes, without exposing member data.
function memberWriteFailure(res: Response, err: any, action: "HISTORICAL_RECORD_FAILED" | "MEMBER_UPDATE_FAILED") {
  const cleanCode = (value: unknown) => typeof value === "string" && /^[A-Z0-9]{4,6}$/.test(value) ? value : null;
  const code = cleanCode(err?.code);
  const dbCode = cleanCode(err?.meta?.code);
  const reference = randomUUID();
  console.error("[MEMBER_WRITE_FAILURE]", { action, reference, code, dbCode });
  const schemaUnavailable = ["P2021", "P2022", "P1001", "P1002"].includes(code || "") || ["42P01", "42703", "42883", "42501"].includes(dbCode || "");
  const message = schemaUnavailable
    ? "Member database is unavailable or out of sync. Ask the technical administrator to check the deployment and migrations."
    : "The server could not confirm this member action. Refresh the registry before retrying.";
  return void res.status(schemaUnavailable ? 503 : 500).json({ error: message + " Reference: " + reference, code: action });
}

// GOV-01/03/04/05/09: historical status only; no posting or new receipt.
router.patch("/:id/recorded-payment", requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const parsed = z.object({ confirmedHistorical: z.literal(true), reason: z.string().trim().min(5).max(500) }).safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: "Confirm the fee was paid before the online system and enter a short register reference or note." });
    const who = await adminActor(req);
    if (!who.id || !["admin", "super_admin"].includes(who.role)) return void res.status(403).json({ error: "Admin access required." });
    const result = await prisma.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<Array<{ id: string; paymentStatus: string; isArchived: boolean; status: string }>>`SELECT "id","paymentStatus","isArchived","status" FROM "Member" WHERE "id"=${id} FOR UPDATE`;
      if (!current) return { code: 404, error: "Member not found." };
      if (current.isArchived || current.status !== "approved") return { code: 409, error: "Only active approved historical members can be marked Recorded." };
      if (current.paymentStatus === "recorded") return { code: 200, paymentStatus: "recorded" };
      const submitted = current.paymentStatus === "submitted";
      // AEA-068-SUPERADMIN-SUBMITTED-01: individual, explicitly evidenced legacy correction only.
      // The bulk route remains Pending-only. Never reclassify a linked online submission.
      if (submitted && who.role !== "super_admin") return { code: 403, error: "Only Super Admin can correct a Submitted historical record." };
      if (!submitted && current.paymentStatus !== "pending") return { code: 409, error: "Only Pending or individually reviewed Submitted historical records may be marked Recorded. Other statuses require the existing finance workflow." };
      if (!(await historicalGuardReady(tx, submitted))) return { code: 503, error: submitted
        ? "Historical correction is not available: database migration AEA-068-SUPERADMIN-SUBMITTED-01 has not been activated. No changes saved."
        : HISTORICAL_SCHEMA_NOT_READY };
      const [online] = await tx.$queryRaw<Array<{ exists: boolean }>>`SELECT (EXISTS (SELECT 1 FROM "PaymentSubmission" WHERE "sourceType"='membership' AND "sourceRecordId"=${id} AND (${submitted} OR "status" IN ('pending','approved'))) OR EXISTS (SELECT 1 FROM "Member" WHERE id=${id} AND length(trim(coalesce("paymentProofUrl",'')))>0)) AS "exists"`;
      if (online?.exists) return { code: 409, error: "A payment proof or linked online payment exists. Reconcile the evidence before recording a historical payment; nothing was changed." };
      await appendMemberAudit(id, "historical_payment_recorded", who, parsed.data.reason, tx);
      await tx.member.update({ where: { id }, data: { paymentStatus: "recorded" } });
      return { code: 200, paymentStatus: "recorded" };
    });
    if (result.code !== 200) return void res.status(result.code).json({ error: result.error });
    res.json({ paymentStatus: result.paymentStatus });
  } catch (err: any) {
    if (/Final payment verification requires Finance approval|Use the authorized historical membership payment action/.test(String(err?.message))) return void res.status(409).json({ error: "Historical payment authorization was not accepted by the database. Verify the migration and payment evidence." });
    // Production-safe operational diagnostics: never return SQL or private member data.
    return memberWriteFailure(res, err, "HISTORICAL_RECORD_FAILED");
  }
});

router.patch("/:id", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived members are locked. Super Admin must restore the record before editing." });
    const user = (req as any).user;
    if (user.role === "member" && user.id !== id) return void res.status(403).json({ error: "Access denied. You can only update your own profile." });
    if (!["admin", "super_admin", "welfare_manager", "member", "applicant"].includes(user.role)) return void res.status(403).json({ error: "Access denied" });

    const current = await prisma.member.findUnique({ where: { id }, select: { authUserId: true, status: true, paymentStatus: true, membershipType:true, photoUrl: true, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true } });
    if (!current) return void res.status(404).json({ error: "Member not found" });
    if (user.role === "applicant" && current.authUserId !== user.id) return void res.status(403).json({ error: "This application does not belong to your account" });

    const rawUpdates = { ...req.body };
    const adminLike = ["admin", "super_admin", "welfare_manager"].includes(String(user.role));
    let passwordHash: string | undefined;
    if (adminLike && typeof rawUpdates.password === "string" && rawUpdates.password.trim()) {
      if (rawUpdates.password.trim().length < 8) return void res.status(400).json({ error: "Temporary password must be at least 8 characters." });
      passwordHash = await bcrypt.hash(rawUpdates.password.trim(), 12);
    }
    const memberEditableFields = new Set(["fullName", "fatherName", "dob", "gender", "bloodGroup", "phone", "whatsapp", "whatsappPublic", "address", "localArea", "city", "district", "province", "occupation", "education", "designation", "institutionName", "businessName", "familyInfoPublic", "photoUrl", "cnicFrontUrl", "cnicBackUrl", "paymentProofUrl", "additionalPhotos"]);
    const identityFields = ["fullName", "fatherName", "cnic", "dob", "gender", "bloodGroup"];
    if (current.status === "pending") memberEditableFields.add("cnic");
    else for (const key of identityFields) memberEditableFields.delete(key);
    const adminEditableFields = new Set([...memberEditableFields, ...identityFields, "email", "adminNote", "membershipType", "memberCell", "memberNo",
      "formNo", "paymentStatus", "referrerMemberId", "referralStatus", "showOnWeb", "showOnPortal",
      "visibility", "isFeatured", "isFeaturedPortal"]);
    const updates: Record<string, any> = Object.fromEntries(Object.entries(rawUpdates)
      .filter(([key]) => (adminLike ? adminEditableFields : memberEditableFields).has(key)));
    if(Object.prototype.hasOwnProperty.call(updates,"membershipType")){
      if(updates.membershipType!==current.membershipType)return void res.status(409).json({error:"Use the dedicated Fee & category correction action."});
      delete updates.membershipType;
    }
    if (passwordHash) updates.password = passwordHash;
    for (const field of ["memberNo", "formNo", "cnic", "email"]) {
      if (!(field in updates)) continue;
      const value = String(updates[field] ?? "").trim();
      if (!value) { delete updates[field]; continue; }
      const duplicate = await prisma.member.findFirst({
        where: { id: { not: id }, [field]: field === "email" ? { equals: value, mode: "insensitive" } : value },
        select: { id: true },
      });
      if (duplicate) return void res.status(409).json({ error: "Member identity already in use" });
      updates[field] = value;
    }
    const familyInput = rawUpdates.familyInfo;
    const family = RegisterSchema.shape.familyInfo.safeParse(familyInput && typeof familyInput === "object"
      ? Object.fromEntries(Object.entries(familyInput).filter(([, value]) => value !== null)) : undefined);
    const children = z.array(ChildSchema.extend({ id: z.string().optional() })).max(20).optional().safeParse(rawUpdates.children);
    if (!family.success || !children.success) return void res.status(400).json({ error: "Invalid family information" });
    if ("paymentStatus" in updates) {
      if (updates.paymentStatus === current.paymentStatus) delete updates.paymentStatus;
      else if (!["super_admin", "admin"].includes(user.role)) return void res.status(403).json({ error: "Finance review required" });
      else if (updates.paymentStatus === "recorded") return void res.status(409).json({ error: "Use the authorized Recorded historical payment action." });
      // GOV-04/14: routine profile edits must not undo a historical payment classification.
      else if (current.paymentStatus === "recorded") return void res.status(409).json({ error: "Historical payment is already Recorded. Use the designated historical correction workflow; no profile changes were saved." });
    }
    if (updates.paymentProofUrl === current.paymentProofUrl || (!updates.paymentProofUrl && !current.paymentProofUrl)) delete updates.paymentProofUrl;
    if (typeof updates.city === "string") updates.city = canonicalLocation(updates.city);
    if (typeof updates.district === "string") updates.district = canonicalLocation(updates.district);
    if (typeof updates.designation === "string") updates.designation = canonicalDesignation(updates.designation);
    if (Array.isArray(updates.additionalPhotos)) updates.additionalPhotos = JSON.stringify(updates.additionalPhotos);

    const paymentProofChangedByApplicant = !adminLike
      && Object.prototype.hasOwnProperty.call(updates, "paymentProofUrl")
      && Boolean(updates.paymentProofUrl)
      && updates.paymentProofUrl !== current.paymentProofUrl;

    const who = adminLike ? await adminActor(req) : null;
    const updated = await prisma.$transaction(async (tx) => {
      if (Object.prototype.hasOwnProperty.call(updates, "paymentStatus")) {
        const [locked] = await tx.$queryRaw<Array<{ paymentStatus: string; isArchived: boolean }>>`SELECT "paymentStatus","isArchived" FROM "Member" WHERE "id"=${id} FOR UPDATE`;
        if (!locked || locked.isArchived || locked.paymentStatus !== current.paymentStatus || locked.paymentStatus === "recorded") throw new Error("MEMBER_PAYMENT_STATE_CHANGED");
      }
      const record = await tx.member.update({
        where: { id }, data: updates,
        select: { id: true, memberNo: true, fullName: true, email: true, phone: true, status: true, photoUrl: true, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true, createdAt: true }
      });
      if (family.data) {
        const details = { ...family.data, ...(children.data ? { childrenCount: String(children.data.length) } : {}) };
        await tx.familyInfo.upsert({ where: { memberId: id }, update: details, create: { memberId: id, ...details } });
      }
      if (children.data) {
        const previous = await tx.memberChild.findMany({ where: { memberId: id }, select: { id: true } });
        const remaining = new Set(previous.map(row => row.id));
        for (const { id: childId, ...child } of children.data) {
          if (!childId) await tx.memberChild.create({ data: { memberId: id, ...child } });
          else {
            if (!remaining.delete(childId)) throw new Error("CHILD_REMOVAL_REQUIRES_REVIEW");
            await tx.memberChild.update({ where: { id: childId, memberId: id }, data: child });
          }
        }
        if (remaining.size) throw new Error("CHILD_REMOVAL_REQUIRES_REVIEW");
      }
      if (who) await appendMemberAudit(id, "admin_correction", who, undefined, tx);
      return record;
    });
    // GOV-01: historical submissions and audit snapshots may still reference replaced files.
    if (paymentProofChangedByApplicant) {
      try {
        await sendEmail(
          MASTER_EMAIL,
          `ACTION REQUIRED · Membership payment proof submitted: ${updated.memberNo || updated.fullName}`,
          emailFrame("Membership payment proof submitted", `<p><strong>${updated.fullName}</strong> has uploaded or replaced a membership payment proof.</p><p>Member No: <strong>${updated.memberNo || "Pending"}</strong><br>Email: ${updated.email}<br>Status: ${updated.status}</p><p>Please review the payment in Finance Verification before approving or renewing membership.</p>`),
        );
      } catch (emailError) {
        console.error("[MEMBERSHIP_PAYMENT_ADMIN_EMAIL_FAILED]", emailError);
      }
    }
    res.json({ ...updated, additionalPhotos: parsePhotos(updated.additionalPhotos) });
  } catch (err: any) {
    if (err.message === "MEMBER_PAYMENT_STATE_CHANGED") return void res.status(409).json({ error: "Payment status changed during editing. Refresh the member and use the appropriate payment review action; no changes were saved." });
    if (/Final payment verification requires Finance approval/.test(String(err?.message))) return void res.status(409).json({ error: "Finance approval is required for this payment status. For an old payment use the historical payment review workflow. No changes were saved." });
    if (/Use the authorized historical membership payment action/.test(String(err?.message))) return void res.status(409).json({ error: "Use the authorized historical payment action. No changes were saved." });
    if (err.message === "CHILD_REMOVAL_REQUIRES_REVIEW") return void res.status(409).json({ error: "Removing family records requires review." });
    if (err.code === "P2025") return void res.status(404).json({ error: "Member not found" });
    if (err.code === "P2002") return void res.status(409).json({ error: "A member identity value is already in use. Review the record." });
    if (err.code === "P2003") return void res.status(400).json({ error: "A linked record is invalid. Review the member references." });
    return memberWriteFailure(res, err, "MEMBER_UPDATE_FAILED");
  }
});

router.post("/:id/change-password", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id); const user = (req as any).user;
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived member accounts are locked." });
    if (user.role === "member" && user.id !== id) return void res.status(403).json({ error: "Access denied" });
    if (!["admin", "super_admin", "member"].includes(user.role)) return void res.status(403).json({ error: "Use email or Google sign-in for this account" });
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 8) return void res.status(400).json({ error: "Current password and a new password of at least 8 characters are required" });
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return void res.status(404).json({ error: "Member not found" });
    const matches = member.password ? await bcrypt.compare(currentPassword, member.password) : false;
    if (!matches) return void res.status(401).json({ error: "Current password is incorrect" });
    await prisma.member.update({ where: { id }, data: { password: await bcrypt.hash(newPassword, 12) } });
    res.json({ success: true });
  } catch (err) { next(err); }
});

// GOV-01/03/04/05/09/11/14 | AEA-068-HISTORICAL-RECOVERY-02
// An explicit, individual human-reviewed recovery, not new payment approval.
router.post("/:id/historical-reactivation", requireSuperAdmin, async (req: Request, res: Response) => {
  res.set("Cache-Control","private, no-store");
  const parsed = z.object({
    confirmedHistorical: z.literal(true),
    confirmedStatusCorrection: z.literal(true),
    historicalReference: z.string().trim().min(5).max(250),
    reason: z.string().trim().min(10).max(500),
    expectedUpdatedAt: z.string().datetime()
  }).strict().safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({error:"Confirm historical receipt/register evidence and the erroneous membership status, provide the reason, and refresh the member revision."});
  const id = String(req.params.id);
  const input = parsed.data;
  try {
    const who = await adminActor(req);
    if (!who.id || who.role !== "super_admin") return void res.status(403).json({error:"Super Admin access required."});
    const result = await prisma.$transaction(async tx => {
      const [current] = await tx.$queryRaw<Array<{status:string;paymentStatus:string;isArchived:boolean;updatedAt:Date}>>`SELECT status,"paymentStatus","isArchived","updatedAt" FROM "Member" WHERE id=${id} FOR UPDATE`;
      if (!current) return {code:404,error:"Member not found."};
      if (!current.isArchived && current.status==="approved" && current.paymentStatus==="recorded") return {code:200,status:"approved",paymentStatus:"recorded",changed:false};
      if (current.isArchived || !["rejected","deceased"].includes(current.status) || !["pending","submitted"].includes(current.paymentStatus)) return {code:409,error:"This membership or payment status requires a different review action."};
      if (current.updatedAt.getTime()!==new Date(input.expectedUpdatedAt).getTime()) return {code:409,error:"The record changed. Refresh it before confirming recovery."};
      const [ready] = await tx.$queryRaw<Array<{ready:boolean}>>`SELECT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='require_approved_payment_submission' AND p.pronargs=0 AND pg_get_functiondef(p.oid) LIKE '%AEA-068-HISTORICAL-RECOVERY-02%') AS ready`;
      if (!ready?.ready) return {code:503,error:"Historical reactivation database migration is not active. No changes saved."};
      const [history] = await tx.$queryRaw<Array<{id:string}>>`SELECT a.id::text AS id FROM "MemberAuditLog" a JOIN "Member" m ON m.id=a."memberId" WHERE m.id=${id} AND a.action='updated' AND a."beforeData"->>'status'='approved' AND a."beforeData"->>'paymentStatus'='recorded' AND a."beforeData"->>'memberNo'=m."memberNo" AND a."beforeData"->>'cnic'=m.cnic AND a."beforeData"->>'membershipType'=m."membershipType" AND nullif(a."beforeData"->>'approvedAt','') IS NOT NULL ORDER BY a."createdAt" DESC,a.id DESC LIMIT 1`;
      if (!history) return {code:409,error:"No matching earlier approved/recorded snapshot with an original approval date. Review identity and historical evidence manually."};
      const [conflict] = await tx.$queryRaw<Array<{payment:boolean;duplicate:boolean}>>`SELECT EXISTS(SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType"='membership' AND p."sourceRecordId"=m.id AND (p.status IS DISTINCT FROM 'rejected' OR p."financeTransactionId" IS NOT NULL)) AS payment, EXISTS(SELECT 1 FROM "Member" d WHERE d.id<>m.id AND NOT d."isArchived" AND (regexp_replace(trim(d."memberNo"), '[.]+ async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const parsed = z.object({ confirmedHistorical: z.literal(true), reason: z.string().trim().min(5).max(500) }).safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: "Confirm the fee was paid before the online system and enter a short register reference or note." });
    const who = await adminActor(req);
    if (!who.id || !["admin", "super_admin"].includes(who.role)) return void res.status(403).json({ error: "Admin access required." });
    const result = await prisma.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<Array<{ id: string; paymentStatus: string; isArchived: boolean; status: string }>>`SELECT "id","paymentStatus","isArchived","status" FROM "Member" WHERE "id"=${id} FOR UPDATE`;
      if (!current) return { code: 404, error: "Member not found." };
      if (current.isArchived || current.status !== "approved") return { code: 409, error: "Only active approved historical members can be marked Recorded." };
      if (current.paymentStatus === "recorded") return { code: 200, paymentStatus: "recorded" };
      const submitted = current.paymentStatus === "submitted";
      // AEA-068-SUPERADMIN-SUBMITTED-01: individual, explicitly evidenced legacy correction only.
      // The bulk route remains Pending-only. Never reclassify a linked online submission.
      if (submitted && who.role !== "super_admin") return { code: 403, error: "Only Super Admin can correct a Submitted historical record." };
      if (!submitted && current.paymentStatus !== "pending") return { code: 409, error: "Only Pending or individually reviewed Submitted historical records may be marked Recorded. Other statuses require the existing finance workflow." };
      if (!(await historicalGuardReady(tx, submitted))) return { code: 503, error: submitted
        ? "Historical correction is not available: database migration AEA-068-SUPERADMIN-SUBMITTED-01 has not been activated. No changes saved."
        : HISTORICAL_SCHEMA_NOT_READY };
      const [online] = await tx.$queryRaw<Array<{ exists: boolean }>>`SELECT (EXISTS (SELECT 1 FROM "PaymentSubmission" WHERE "sourceType"='membership' AND "sourceRecordId"=${id} AND (${submitted} OR "status" IN ('pending','approved'))) OR EXISTS (SELECT 1 FROM "Member" WHERE id=${id} AND length(trim(coalesce("paymentProofUrl",'')))>0)) AS "exists"`;
      if (online?.exists) return { code: 409, error: "A payment proof or linked online payment exists. Reconcile the evidence before recording a historical payment; nothing was changed." };
      await appendMemberAudit(id, "historical_payment_recorded", who, parsed.data.reason, tx);
      await tx.member.update({ where: { id }, data: { paymentStatus: "recorded" } });
      return { code: 200, paymentStatus: "recorded" };
    });
    if (result.code !== 200) return void res.status(result.code).json({ error: result.error });
    res.json({ paymentStatus: result.paymentStatus });
  } catch (err: any) {
    if (/Final payment verification requires Finance approval|Use the authorized historical membership payment action/.test(String(err?.message))) return void res.status(409).json({ error: "Historical payment authorization was not accepted by the database. Verify the migration and payment evidence." });
    // Production-safe operational diagnostics: never return SQL or private member data.
    return memberWriteFailure(res, err, "HISTORICAL_RECORD_FAILED");
  }
});

router.patch("/:id", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived members are locked. Super Admin must restore the record before editing." });
    const user = (req as any).user;
    if (user.role === "member" && user.id !== id) return void res.status(403).json({ error: "Access denied. You can only update your own profile." });
    if (!["admin", "super_admin", "welfare_manager", "member", "applicant"].includes(user.role)) return void res.status(403).json({ error: "Access denied" });

    const current = await prisma.member.findUnique({ where: { id }, select: { authUserId: true, status: true, paymentStatus: true, membershipType:true, photoUrl: true, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true } });
    if (!current) return void res.status(404).json({ error: "Member not found" });
    if (user.role === "applicant" && current.authUserId !== user.id) return void res.status(403).json({ error: "This application does not belong to your account" });

    const rawUpdates = { ...req.body };
    const adminLike = ["admin", "super_admin", "welfare_manager"].includes(String(user.role));
    let passwordHash: string | undefined;
    if (adminLike && typeof rawUpdates.password === "string" && rawUpdates.password.trim()) {
      if (rawUpdates.password.trim().length < 8) return void res.status(400).json({ error: "Temporary password must be at least 8 characters." });
      passwordHash = await bcrypt.hash(rawUpdates.password.trim(), 12);
    }
    const memberEditableFields = new Set(["fullName", "fatherName", "dob", "gender", "bloodGroup", "phone", "whatsapp", "whatsappPublic", "address", "localArea", "city", "district", "province", "occupation", "education", "designation", "institutionName", "businessName", "familyInfoPublic", "photoUrl", "cnicFrontUrl", "cnicBackUrl", "paymentProofUrl", "additionalPhotos"]);
    const identityFields = ["fullName", "fatherName", "cnic", "dob", "gender", "bloodGroup"];
    if (current.status === "pending") memberEditableFields.add("cnic");
    else for (const key of identityFields) memberEditableFields.delete(key);
    const adminEditableFields = new Set([...memberEditableFields, ...identityFields, "email", "adminNote", "membershipType", "memberCell", "memberNo",
      "formNo", "paymentStatus", "referrerMemberId", "referralStatus", "showOnWeb", "showOnPortal",
      "visibility", "isFeatured", "isFeaturedPortal"]);
    const updates: Record<string, any> = Object.fromEntries(Object.entries(rawUpdates)
      .filter(([key]) => (adminLike ? adminEditableFields : memberEditableFields).has(key)));
    if(Object.prototype.hasOwnProperty.call(updates,"membershipType")){
      if(updates.membershipType!==current.membershipType)return void res.status(409).json({error:"Use the dedicated Fee & category correction action."});
      delete updates.membershipType;
    }
    if (passwordHash) updates.password = passwordHash;
    for (const field of ["memberNo", "formNo", "cnic", "email"]) {
      if (!(field in updates)) continue;
      const value = String(updates[field] ?? "").trim();
      if (!value) { delete updates[field]; continue; }
      const duplicate = await prisma.member.findFirst({
        where: { id: { not: id }, [field]: field === "email" ? { equals: value, mode: "insensitive" } : value },
        select: { id: true },
      });
      if (duplicate) return void res.status(409).json({ error: "Member identity already in use" });
      updates[field] = value;
    }
    const familyInput = rawUpdates.familyInfo;
    const family = RegisterSchema.shape.familyInfo.safeParse(familyInput && typeof familyInput === "object"
      ? Object.fromEntries(Object.entries(familyInput).filter(([, value]) => value !== null)) : undefined);
    const children = z.array(ChildSchema.extend({ id: z.string().optional() })).max(20).optional().safeParse(rawUpdates.children);
    if (!family.success || !children.success) return void res.status(400).json({ error: "Invalid family information" });
    if ("paymentStatus" in updates) {
      if (updates.paymentStatus === current.paymentStatus) delete updates.paymentStatus;
      else if (!["super_admin", "admin"].includes(user.role)) return void res.status(403).json({ error: "Finance review required" });
      else if (updates.paymentStatus === "recorded") return void res.status(409).json({ error: "Use the authorized Recorded historical payment action." });
      // GOV-04/14: routine profile edits must not undo a historical payment classification.
      else if (current.paymentStatus === "recorded") return void res.status(409).json({ error: "Historical payment is already Recorded. Use the designated historical correction workflow; no profile changes were saved." });
    }
    if (updates.paymentProofUrl === current.paymentProofUrl || (!updates.paymentProofUrl && !current.paymentProofUrl)) delete updates.paymentProofUrl;
    if (typeof updates.city === "string") updates.city = canonicalLocation(updates.city);
    if (typeof updates.district === "string") updates.district = canonicalLocation(updates.district);
    if (typeof updates.designation === "string") updates.designation = canonicalDesignation(updates.designation);
    if (Array.isArray(updates.additionalPhotos)) updates.additionalPhotos = JSON.stringify(updates.additionalPhotos);

    const paymentProofChangedByApplicant = !adminLike
      && Object.prototype.hasOwnProperty.call(updates, "paymentProofUrl")
      && Boolean(updates.paymentProofUrl)
      && updates.paymentProofUrl !== current.paymentProofUrl;

    const who = adminLike ? await adminActor(req) : null;
    const updated = await prisma.$transaction(async (tx) => {
      if (Object.prototype.hasOwnProperty.call(updates, "paymentStatus")) {
        const [locked] = await tx.$queryRaw<Array<{ paymentStatus: string; isArchived: boolean }>>`SELECT "paymentStatus","isArchived" FROM "Member" WHERE "id"=${id} FOR UPDATE`;
        if (!locked || locked.isArchived || locked.paymentStatus !== current.paymentStatus || locked.paymentStatus === "recorded") throw new Error("MEMBER_PAYMENT_STATE_CHANGED");
      }
      const record = await tx.member.update({
        where: { id }, data: updates,
        select: { id: true, memberNo: true, fullName: true, email: true, phone: true, status: true, photoUrl: true, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true, createdAt: true }
      });
      if (family.data) {
        const details = { ...family.data, ...(children.data ? { childrenCount: String(children.data.length) } : {}) };
        await tx.familyInfo.upsert({ where: { memberId: id }, update: details, create: { memberId: id, ...details } });
      }
      if (children.data) {
        const previous = await tx.memberChild.findMany({ where: { memberId: id }, select: { id: true } });
        const remaining = new Set(previous.map(row => row.id));
        for (const { id: childId, ...child } of children.data) {
          if (!childId) await tx.memberChild.create({ data: { memberId: id, ...child } });
          else {
            if (!remaining.delete(childId)) throw new Error("CHILD_REMOVAL_REQUIRES_REVIEW");
            await tx.memberChild.update({ where: { id: childId, memberId: id }, data: child });
          }
        }
        if (remaining.size) throw new Error("CHILD_REMOVAL_REQUIRES_REVIEW");
      }
      if (who) await appendMemberAudit(id, "admin_correction", who, undefined, tx);
      return record;
    });
    // GOV-01: historical submissions and audit snapshots may still reference replaced files.
    if (paymentProofChangedByApplicant) {
      try {
        await sendEmail(
          MASTER_EMAIL,
          `ACTION REQUIRED · Membership payment proof submitted: ${updated.memberNo || updated.fullName}`,
          emailFrame("Membership payment proof submitted", `<p><strong>${updated.fullName}</strong> has uploaded or replaced a membership payment proof.</p><p>Member No: <strong>${updated.memberNo || "Pending"}</strong><br>Email: ${updated.email}<br>Status: ${updated.status}</p><p>Please review the payment in Finance Verification before approving or renewing membership.</p>`),
        );
      } catch (emailError) {
        console.error("[MEMBERSHIP_PAYMENT_ADMIN_EMAIL_FAILED]", emailError);
      }
    }
    res.json({ ...updated, additionalPhotos: parsePhotos(updated.additionalPhotos) });
  } catch (err: any) {
    if (err.message === "MEMBER_PAYMENT_STATE_CHANGED") return void res.status(409).json({ error: "Payment status changed during editing. Refresh the member and use the appropriate payment review action; no changes were saved." });
    if (/Final payment verification requires Finance approval/.test(String(err?.message))) return void res.status(409).json({ error: "Finance approval is required for this payment status. For an old payment use the historical payment review workflow. No changes were saved." });
    if (/Use the authorized historical membership payment action/.test(String(err?.message))) return void res.status(409).json({ error: "Use the authorized historical payment action. No changes were saved." });
    if (err.message === "CHILD_REMOVAL_REQUIRES_REVIEW") return void res.status(409).json({ error: "Removing family records requires review." });
    if (err.code === "P2025") return void res.status(404).json({ error: "Member not found" });
    if (err.code === "P2002") return void res.status(409).json({ error: "A member identity value is already in use. Review the record." });
    if (err.code === "P2003") return void res.status(400).json({ error: "A linked record is invalid. Review the member references." });
    return memberWriteFailure(res, err, "MEMBER_UPDATE_FAILED");
  }
});

router.post("/:id/change-password", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id); const user = (req as any).user;
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived member accounts are locked." });
    if (user.role === "member" && user.id !== id) return void res.status(403).json({ error: "Access denied" });
    if (!["admin", "super_admin", "member"].includes(user.role)) return void res.status(403).json({ error: "Use email or Google sign-in for this account" });
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 8) return void res.status(400).json({ error: "Current password and a new password of at least 8 characters are required" });
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return void res.status(404).json({ error: "Member not found" });
    const matches = member.password ? await bcrypt.compare(currentPassword, member.password) : false;
    if (!matches) return void res.status(401).json({ error: "Current password is incorrect" });
    await prisma.member.update({ where: { id }, data: { password: await bcrypt.hash(newPassword, 12) } });
    res.json({ success: true });
  } catch (err) { next(err); }
});

// DELETE is deliberately implemented as a reversible archive. Physical deletion
// is also blocked by a database trigger as a second line of protection.
router.delete("/:id", requireSuperAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = String(req.body?.reason || req.query.reason || "Archived by Super Admin").trim();
    if (reason.length < 3) return void res.status(400).json({ error: "An archive reason is required." });
    const state = await archiveState(id);
    if (!state) return void res.status(404).json({ error: "Member not found" });
    if (state.isArchived) return void res.json({ success: true, message: "Member is already archived." });
    const who = await adminActor(req);
    await prisma.$executeRaw`UPDATE "Member" SET "isArchived" = true, "archivedAt" = CURRENT_TIMESTAMP, "archivedByAdminId" = ${who.id}, "archivedByName" = ${who.name}, "archiveReason" = ${reason}, "showOnWeb" = false, "showOnPortal" = false WHERE "id" = ${id}`;
    await appendMemberAudit(id, "archived_by_super_admin", who, reason);
    res.json({ success: true, message: "Member archived. The record, files and audit history remain preserved and can be restored by Super Admin." });
  } catch (err) { next(err); }
});

router.get("/me", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return void res.status(401).json({ error: "No token provided" });
    const decoded = jwt.verify(authHeader.split(" ")[1], getJwtSecret()) as any;
    const where = decoded.role === "applicant" ? { OR: [{ authUserId: decoded.id }, { email: { equals: decoded.email, mode: "insensitive" as const } }] } : { id: decoded.id };
    const member = await prisma.member.findFirst({ where, include: { familyInfo: true, children: { orderBy: { createdAt: "asc" } }, referrerMember: { select: { id: true, memberNo: true, fullName: true, city: true } } } });
    if (!member) return void res.status(404).json({ error: "No submitted membership profile yet" });
    if ((await archiveState(member.id))?.isArchived) return void res.status(404).json({ error: "This membership record is archived." });
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ ...stripPassword(member), missingMembershipFields: missingMembershipFields(member), family: member.familyInfo, additionalPhotos: parsePhotos(member.additionalPhotos) });
  } catch (err: any) {
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") return void res.status(401).json({ error: "Invalid or expired token" });
    next(err);
  }
});

export default router;
, '')=regexp_replace(trim(m."memberNo"), '[.]+ async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const parsed = z.object({ confirmedHistorical: z.literal(true), reason: z.string().trim().min(5).max(500) }).safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: "Confirm the fee was paid before the online system and enter a short register reference or note." });
    const who = await adminActor(req);
    if (!who.id || !["admin", "super_admin"].includes(who.role)) return void res.status(403).json({ error: "Admin access required." });
    const result = await prisma.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<Array<{ id: string; paymentStatus: string; isArchived: boolean; status: string }>>`SELECT "id","paymentStatus","isArchived","status" FROM "Member" WHERE "id"=${id} FOR UPDATE`;
      if (!current) return { code: 404, error: "Member not found." };
      if (current.isArchived || current.status !== "approved") return { code: 409, error: "Only active approved historical members can be marked Recorded." };
      if (current.paymentStatus === "recorded") return { code: 200, paymentStatus: "recorded" };
      const submitted = current.paymentStatus === "submitted";
      // AEA-068-SUPERADMIN-SUBMITTED-01: individual, explicitly evidenced legacy correction only.
      // The bulk route remains Pending-only. Never reclassify a linked online submission.
      if (submitted && who.role !== "super_admin") return { code: 403, error: "Only Super Admin can correct a Submitted historical record." };
      if (!submitted && current.paymentStatus !== "pending") return { code: 409, error: "Only Pending or individually reviewed Submitted historical records may be marked Recorded. Other statuses require the existing finance workflow." };
      if (!(await historicalGuardReady(tx, submitted))) return { code: 503, error: submitted
        ? "Historical correction is not available: database migration AEA-068-SUPERADMIN-SUBMITTED-01 has not been activated. No changes saved."
        : HISTORICAL_SCHEMA_NOT_READY };
      const [online] = await tx.$queryRaw<Array<{ exists: boolean }>>`SELECT (EXISTS (SELECT 1 FROM "PaymentSubmission" WHERE "sourceType"='membership' AND "sourceRecordId"=${id} AND (${submitted} OR "status" IN ('pending','approved'))) OR EXISTS (SELECT 1 FROM "Member" WHERE id=${id} AND length(trim(coalesce("paymentProofUrl",'')))>0)) AS "exists"`;
      if (online?.exists) return { code: 409, error: "A payment proof or linked online payment exists. Reconcile the evidence before recording a historical payment; nothing was changed." };
      await appendMemberAudit(id, "historical_payment_recorded", who, parsed.data.reason, tx);
      await tx.member.update({ where: { id }, data: { paymentStatus: "recorded" } });
      return { code: 200, paymentStatus: "recorded" };
    });
    if (result.code !== 200) return void res.status(result.code).json({ error: result.error });
    res.json({ paymentStatus: result.paymentStatus });
  } catch (err: any) {
    if (/Final payment verification requires Finance approval|Use the authorized historical membership payment action/.test(String(err?.message))) return void res.status(409).json({ error: "Historical payment authorization was not accepted by the database. Verify the migration and payment evidence." });
    // Production-safe operational diagnostics: never return SQL or private member data.
    return memberWriteFailure(res, err, "HISTORICAL_RECORD_FAILED");
  }
});

router.patch("/:id", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived members are locked. Super Admin must restore the record before editing." });
    const user = (req as any).user;
    if (user.role === "member" && user.id !== id) return void res.status(403).json({ error: "Access denied. You can only update your own profile." });
    if (!["admin", "super_admin", "welfare_manager", "member", "applicant"].includes(user.role)) return void res.status(403).json({ error: "Access denied" });

    const current = await prisma.member.findUnique({ where: { id }, select: { authUserId: true, status: true, paymentStatus: true, membershipType:true, photoUrl: true, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true } });
    if (!current) return void res.status(404).json({ error: "Member not found" });
    if (user.role === "applicant" && current.authUserId !== user.id) return void res.status(403).json({ error: "This application does not belong to your account" });

    const rawUpdates = { ...req.body };
    const adminLike = ["admin", "super_admin", "welfare_manager"].includes(String(user.role));
    let passwordHash: string | undefined;
    if (adminLike && typeof rawUpdates.password === "string" && rawUpdates.password.trim()) {
      if (rawUpdates.password.trim().length < 8) return void res.status(400).json({ error: "Temporary password must be at least 8 characters." });
      passwordHash = await bcrypt.hash(rawUpdates.password.trim(), 12);
    }
    const memberEditableFields = new Set(["fullName", "fatherName", "dob", "gender", "bloodGroup", "phone", "whatsapp", "whatsappPublic", "address", "localArea", "city", "district", "province", "occupation", "education", "designation", "institutionName", "businessName", "familyInfoPublic", "photoUrl", "cnicFrontUrl", "cnicBackUrl", "paymentProofUrl", "additionalPhotos"]);
    const identityFields = ["fullName", "fatherName", "cnic", "dob", "gender", "bloodGroup"];
    if (current.status === "pending") memberEditableFields.add("cnic");
    else for (const key of identityFields) memberEditableFields.delete(key);
    const adminEditableFields = new Set([...memberEditableFields, ...identityFields, "email", "adminNote", "membershipType", "memberCell", "memberNo",
      "formNo", "paymentStatus", "referrerMemberId", "referralStatus", "showOnWeb", "showOnPortal",
      "visibility", "isFeatured", "isFeaturedPortal"]);
    const updates: Record<string, any> = Object.fromEntries(Object.entries(rawUpdates)
      .filter(([key]) => (adminLike ? adminEditableFields : memberEditableFields).has(key)));
    if(Object.prototype.hasOwnProperty.call(updates,"membershipType")){
      if(updates.membershipType!==current.membershipType)return void res.status(409).json({error:"Use the dedicated Fee & category correction action."});
      delete updates.membershipType;
    }
    if (passwordHash) updates.password = passwordHash;
    for (const field of ["memberNo", "formNo", "cnic", "email"]) {
      if (!(field in updates)) continue;
      const value = String(updates[field] ?? "").trim();
      if (!value) { delete updates[field]; continue; }
      const duplicate = await prisma.member.findFirst({
        where: { id: { not: id }, [field]: field === "email" ? { equals: value, mode: "insensitive" } : value },
        select: { id: true },
      });
      if (duplicate) return void res.status(409).json({ error: "Member identity already in use" });
      updates[field] = value;
    }
    const familyInput = rawUpdates.familyInfo;
    const family = RegisterSchema.shape.familyInfo.safeParse(familyInput && typeof familyInput === "object"
      ? Object.fromEntries(Object.entries(familyInput).filter(([, value]) => value !== null)) : undefined);
    const children = z.array(ChildSchema.extend({ id: z.string().optional() })).max(20).optional().safeParse(rawUpdates.children);
    if (!family.success || !children.success) return void res.status(400).json({ error: "Invalid family information" });
    if ("paymentStatus" in updates) {
      if (updates.paymentStatus === current.paymentStatus) delete updates.paymentStatus;
      else if (!["super_admin", "admin"].includes(user.role)) return void res.status(403).json({ error: "Finance review required" });
      else if (updates.paymentStatus === "recorded") return void res.status(409).json({ error: "Use the authorized Recorded historical payment action." });
      // GOV-04/14: routine profile edits must not undo a historical payment classification.
      else if (current.paymentStatus === "recorded") return void res.status(409).json({ error: "Historical payment is already Recorded. Use the designated historical correction workflow; no profile changes were saved." });
    }
    if (updates.paymentProofUrl === current.paymentProofUrl || (!updates.paymentProofUrl && !current.paymentProofUrl)) delete updates.paymentProofUrl;
    if (typeof updates.city === "string") updates.city = canonicalLocation(updates.city);
    if (typeof updates.district === "string") updates.district = canonicalLocation(updates.district);
    if (typeof updates.designation === "string") updates.designation = canonicalDesignation(updates.designation);
    if (Array.isArray(updates.additionalPhotos)) updates.additionalPhotos = JSON.stringify(updates.additionalPhotos);

    const paymentProofChangedByApplicant = !adminLike
      && Object.prototype.hasOwnProperty.call(updates, "paymentProofUrl")
      && Boolean(updates.paymentProofUrl)
      && updates.paymentProofUrl !== current.paymentProofUrl;

    const who = adminLike ? await adminActor(req) : null;
    const updated = await prisma.$transaction(async (tx) => {
      if (Object.prototype.hasOwnProperty.call(updates, "paymentStatus")) {
        const [locked] = await tx.$queryRaw<Array<{ paymentStatus: string; isArchived: boolean }>>`SELECT "paymentStatus","isArchived" FROM "Member" WHERE "id"=${id} FOR UPDATE`;
        if (!locked || locked.isArchived || locked.paymentStatus !== current.paymentStatus || locked.paymentStatus === "recorded") throw new Error("MEMBER_PAYMENT_STATE_CHANGED");
      }
      const record = await tx.member.update({
        where: { id }, data: updates,
        select: { id: true, memberNo: true, fullName: true, email: true, phone: true, status: true, photoUrl: true, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true, createdAt: true }
      });
      if (family.data) {
        const details = { ...family.data, ...(children.data ? { childrenCount: String(children.data.length) } : {}) };
        await tx.familyInfo.upsert({ where: { memberId: id }, update: details, create: { memberId: id, ...details } });
      }
      if (children.data) {
        const previous = await tx.memberChild.findMany({ where: { memberId: id }, select: { id: true } });
        const remaining = new Set(previous.map(row => row.id));
        for (const { id: childId, ...child } of children.data) {
          if (!childId) await tx.memberChild.create({ data: { memberId: id, ...child } });
          else {
            if (!remaining.delete(childId)) throw new Error("CHILD_REMOVAL_REQUIRES_REVIEW");
            await tx.memberChild.update({ where: { id: childId, memberId: id }, data: child });
          }
        }
        if (remaining.size) throw new Error("CHILD_REMOVAL_REQUIRES_REVIEW");
      }
      if (who) await appendMemberAudit(id, "admin_correction", who, undefined, tx);
      return record;
    });
    // GOV-01: historical submissions and audit snapshots may still reference replaced files.
    if (paymentProofChangedByApplicant) {
      try {
        await sendEmail(
          MASTER_EMAIL,
          `ACTION REQUIRED · Membership payment proof submitted: ${updated.memberNo || updated.fullName}`,
          emailFrame("Membership payment proof submitted", `<p><strong>${updated.fullName}</strong> has uploaded or replaced a membership payment proof.</p><p>Member No: <strong>${updated.memberNo || "Pending"}</strong><br>Email: ${updated.email}<br>Status: ${updated.status}</p><p>Please review the payment in Finance Verification before approving or renewing membership.</p>`),
        );
      } catch (emailError) {
        console.error("[MEMBERSHIP_PAYMENT_ADMIN_EMAIL_FAILED]", emailError);
      }
    }
    res.json({ ...updated, additionalPhotos: parsePhotos(updated.additionalPhotos) });
  } catch (err: any) {
    if (err.message === "MEMBER_PAYMENT_STATE_CHANGED") return void res.status(409).json({ error: "Payment status changed during editing. Refresh the member and use the appropriate payment review action; no changes were saved." });
    if (/Final payment verification requires Finance approval/.test(String(err?.message))) return void res.status(409).json({ error: "Finance approval is required for this payment status. For an old payment use the historical payment review workflow. No changes were saved." });
    if (/Use the authorized historical membership payment action/.test(String(err?.message))) return void res.status(409).json({ error: "Use the authorized historical payment action. No changes were saved." });
    if (err.message === "CHILD_REMOVAL_REQUIRES_REVIEW") return void res.status(409).json({ error: "Removing family records requires review." });
    if (err.code === "P2025") return void res.status(404).json({ error: "Member not found" });
    if (err.code === "P2002") return void res.status(409).json({ error: "A member identity value is already in use. Review the record." });
    if (err.code === "P2003") return void res.status(400).json({ error: "A linked record is invalid. Review the member references." });
    return memberWriteFailure(res, err, "MEMBER_UPDATE_FAILED");
  }
});

router.post("/:id/change-password", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id); const user = (req as any).user;
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived member accounts are locked." });
    if (user.role === "member" && user.id !== id) return void res.status(403).json({ error: "Access denied" });
    if (!["admin", "super_admin", "member"].includes(user.role)) return void res.status(403).json({ error: "Use email or Google sign-in for this account" });
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 8) return void res.status(400).json({ error: "Current password and a new password of at least 8 characters are required" });
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return void res.status(404).json({ error: "Member not found" });
    const matches = member.password ? await bcrypt.compare(currentPassword, member.password) : false;
    if (!matches) return void res.status(401).json({ error: "Current password is incorrect" });
    await prisma.member.update({ where: { id }, data: { password: await bcrypt.hash(newPassword, 12) } });
    res.json({ success: true });
  } catch (err) { next(err); }
});

// DELETE is deliberately implemented as a reversible archive. Physical deletion
// is also blocked by a database trigger as a second line of protection.
router.delete("/:id", requireSuperAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = String(req.body?.reason || req.query.reason || "Archived by Super Admin").trim();
    if (reason.length < 3) return void res.status(400).json({ error: "An archive reason is required." });
    const state = await archiveState(id);
    if (!state) return void res.status(404).json({ error: "Member not found" });
    if (state.isArchived) return void res.json({ success: true, message: "Member is already archived." });
    const who = await adminActor(req);
    await prisma.$executeRaw`UPDATE "Member" SET "isArchived" = true, "archivedAt" = CURRENT_TIMESTAMP, "archivedByAdminId" = ${who.id}, "archivedByName" = ${who.name}, "archiveReason" = ${reason}, "showOnWeb" = false, "showOnPortal" = false WHERE "id" = ${id}`;
    await appendMemberAudit(id, "archived_by_super_admin", who, reason);
    res.json({ success: true, message: "Member archived. The record, files and audit history remain preserved and can be restored by Super Admin." });
  } catch (err) { next(err); }
});

router.get("/me", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return void res.status(401).json({ error: "No token provided" });
    const decoded = jwt.verify(authHeader.split(" ")[1], getJwtSecret()) as any;
    const where = decoded.role === "applicant" ? { OR: [{ authUserId: decoded.id }, { email: { equals: decoded.email, mode: "insensitive" as const } }] } : { id: decoded.id };
    const member = await prisma.member.findFirst({ where, include: { familyInfo: true, children: { orderBy: { createdAt: "asc" } }, referrerMember: { select: { id: true, memberNo: true, fullName: true, city: true } } } });
    if (!member) return void res.status(404).json({ error: "No submitted membership profile yet" });
    if ((await archiveState(member.id))?.isArchived) return void res.status(404).json({ error: "This membership record is archived." });
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ ...stripPassword(member), missingMembershipFields: missingMembershipFields(member), family: member.familyInfo, additionalPhotos: parsePhotos(member.additionalPhotos) });
  } catch (err: any) {
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") return void res.status(401).json({ error: "Invalid or expired token" });
    next(err);
  }
});

export default router;
, '') OR (length(trim(m.cnic))>0 AND d.cnic=m.cnic) OR (length(trim(m.phone))>0 AND d.phone=m.phone AND lower(trim(d."fullName"))=lower(trim(m."fullName"))))) AS duplicate FROM "Member" m WHERE m.id=${id}`;
      if (conflict?.duplicate) return {code:409,error:"A possible duplicate member is still active. Review and archive the test/duplicate record through the authorized workflow before restoring the original."};
      if (conflict?.payment) return {code:409,error:"An active, approved or financially linked submission exists. Finance reconciliation is required; no changes saved."};
      await tx.$executeRaw`INSERT INTO "MemberAuditLog" ("memberId",action,"actorAdminId","actorName","actorRole",reason,"beforeData","afterData") VALUES (${id},'historical_membership_reactivated',${who.id},${who.name},${who.role},${input.reason},${JSON.stringify({status:current.status,paymentStatus:current.paymentStatus})}::jsonb,${JSON.stringify({historicalAuditId:history.id,historicalReference:input.historicalReference,status:"approved",paymentStatus:"recorded"})}::jsonb)`;
      const changed=await tx.$executeRaw`UPDATE "Member" m SET status='approved',"paymentStatus"='recorded',"approvedAt"=(a."beforeData"->>'approvedAt')::timestamp,"updatedAt"=CURRENT_TIMESTAMP FROM "MemberAuditLog" a WHERE m.id=${id} AND a.id::text=${history.id} AND a."memberId"=m.id`;
      if (changed!==1) throw new Error("HISTORICAL_REACTIVATION_STALE");
      await appendMemberAudit(id,"historical_payment_recorded",who,input.historicalReference,tx);
      await appendMemberAudit(id,"status_approved",who,"Historical membership reactivated; original approval date preserved. No new receipt or revenue.",tx);
      return {code:200,status:"approved",paymentStatus:"recorded",changed:true};
    }, {isolationLevel:"Serializable"});
    if (result.code!==200) return void res.status(result.code).json({error:result.error});
    res.json({status:result.status,paymentStatus:result.paymentStatus,changed:result.changed});
  } catch (err:any) {
    if (err.code==="P2034" || String(err.message).includes("HISTORICAL_REACTIVATION_STALE")) return void res.status(409).json({error:"Concurrent change detected. Refresh and review the current record; no changes saved."});
    if (/Final payment verification requires Finance approval|Use the authorized historical membership payment action/.test(String(err?.message))) return void res.status(409).json({error:"Historical reactivation did not pass the database evidence checks; no changes saved."});
    return memberWriteFailure(res,err,"HISTORICAL_REACTIVATION_FAILED");
  }
});

// DELETE is deliberately implemented as a reversible archive. Physical deletion
// is also blocked by a database trigger as a second line of protection.
router.delete("/:id", requireSuperAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = String(req.body?.reason || req.query.reason || "Archived by Super Admin").trim();
    if (reason.length < 3) return void res.status(400).json({ error: "An archive reason is required." });
    const state = await archiveState(id);
    if (!state) return void res.status(404).json({ error: "Member not found" });
    if (state.isArchived) return void res.json({ success: true, message: "Member is already archived." });
    const who = await adminActor(req);
    await prisma.$executeRaw`UPDATE "Member" SET "isArchived" = true, "archivedAt" = CURRENT_TIMESTAMP, "archivedByAdminId" = ${who.id}, "archivedByName" = ${who.name}, "archiveReason" = ${reason}, "showOnWeb" = false, "showOnPortal" = false WHERE "id" = ${id}`;
    await appendMemberAudit(id, "archived_by_super_admin", who, reason);
    res.json({ success: true, message: "Member archived. The record, files and audit history remain preserved and can be restored by Super Admin." });
  } catch (err) { next(err); }
});

router.get("/me", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return void res.status(401).json({ error: "No token provided" });
    const decoded = jwt.verify(authHeader.split(" ")[1], getJwtSecret()) as any;
    const where = decoded.role === "applicant" ? { OR: [{ authUserId: decoded.id }, { email: { equals: decoded.email, mode: "insensitive" as const } }] } : { id: decoded.id };
    const member = await prisma.member.findFirst({ where, include: { familyInfo: true, children: { orderBy: { createdAt: "asc" } }, referrerMember: { select: { id: true, memberNo: true, fullName: true, city: true } } } });
    if (!member) return void res.status(404).json({ error: "No submitted membership profile yet" });
    if ((await archiveState(member.id))?.isArchived) return void res.status(404).json({ error: "This membership record is archived." });
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ ...stripPassword(member), missingMembershipFields: missingMembershipFields(member), family: member.familyInfo, additionalPhotos: parsePhotos(member.additionalPhotos) });
  } catch (err: any) {
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") return void res.status(401).json({ error: "Invalid or expired token" });
    next(err);
  }
});

export default router;
