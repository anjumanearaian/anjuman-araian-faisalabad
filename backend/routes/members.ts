import { dollarRate, inRupees } from "../lib/dollarRate";
import { countryName, HOME_COUNTRY } from "../lib/countries";
import { heardAnswer, HEARD_HEADER, NO_ANSWER } from "../lib/heardAbout";
import { invitation } from "../serverless/registrationReminders";
import { missingMembershipFields } from "../lib/membershipCompleteness";
import { HISTORICAL_SOURCE_TYPES, historicalApprovalAllowed, normalizedCnic, formatCnic, validAdmissionDate } from "../lib/historicalMembershipPolicy";
import { planMembershipCategoryCorrection } from "../lib/membershipCategoryPolicy";
import { membershipPayment, membershipFeeReview, setPendingMembershipFee, receiptCategories, postedReceiptDecision, applyPostedReceiptCorrection, syncMembershipCategoryRecords } from "../lib/membershipReceiptReconciliation";
import { Router, Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MEMBERSHIP_CODES, canonicalMembershipType, membershipCodeInput, membershipLabel, isAddedCategory, isOverseasCategory } from "../lib/membershipCategory";
import { applicantFees, findFee } from "../lib/membershipFees";
import { currentMembershipFees } from "../lib/membershipFeeSchedule";
// GOV-03/14: a category is one of the fixed codes or one the office added and Finance approved.
const CategoryCode = z.preprocess(membershipCodeInput, z.string().refine((v) => (MEMBERSHIP_CODES as readonly string[]).includes(v) || isAddedCategory(v), "Unknown membership category"));
import { DOCUMENT_FIELDS, keepsExistingDocuments, recordIsOpen } from "../lib/memberChangePolicy";

import prisma from "../lib/prisma";
import { hasCurrentRole, requireAdmin, requireWelfareAdmin, requireMember, requireSuperAdmin } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { loginLimiter, registerLimiter } from "../middleware/rateLimiter";
import { MASTER_EMAIL, emailConfigured, emailFrame, sendEmail } from "../lib/email";
import { createReceiptPdf } from "../lib/receiptPdf";
import { createFinanceDocumentPdf } from "../lib/financeDocumentPdf";
import { createApplicationPacketPdf, rowsFromRecord } from "../lib/applicationPacketPdf";
import { historicalDocumentRows, type MemberDocumentEvidence } from "../lib/memberDocumentEvidence";

const router = Router();

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured");
  return secret;
}

import { RegisterSchema, ChildSchema } from "../lib/registrationSchema";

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

function frequency(fee: string) {
  const lower = String(fee || "").toLowerCase();
  if (lower.includes("month")) return "monthly";
  if (lower.includes("year") || lower.includes("annual")) return "yearly";
  return "one_time";
}

// GOV-03/04/09: exact member-linked receipts only. No inferred installment allocation.
router.get("/:id/fee-review",requireWelfareAdmin,async(req,res,next)=>{
 res.set("Cache-Control","private, no-store");
 try{
 const id=z.string().uuid().parse(req.params.id);
 const member=await prisma.member.findUnique({where:{id},select:{id:true,membershipType:true,status:true,paymentStatus:true,membershipBasis:true,updatedAt:true}});
 if(!member||(await archiveState(id))?.isArchived)return void res.sendStatus(404);
 const type=CategoryCode.parse(req.query.type||member.membershipType);
 const {rows,acceptedFee:_accepted,receiptHeads:_heads,...review}=await membershipFeeReview(prisma,id,type);
 const candidate=review.matching;
 const correction=candidate?await postedReceiptDecision(prisma,member,type,candidate.id):null;
 res.json({...review,member,postedCorrection:correction?.ok?{receiptId:candidate.id,receiptNo:candidate.receiptNo,updatedAt:candidate.updatedAt}:null,postedCorrectionError:correction&&!correction.ok?correction.error:null});
 }catch(e){next(e);}
});
// GOV-03/04/05/09/11/14/15. Explicit mode, current Super Admin,
// serialized reconciliation and immutable financial history.
router.patch("/:id/membership-category",requireSuperAdmin,async(req,res,next)=>{
 res.set("Cache-Control","private, no-store");
 try{
 const id=z.string().uuid().parse(req.params.id);
 const input=z.object({type:CategoryCode,reason:z.string().trim().min(5).max(500),expectedUpdatedAt:z.string().datetime(),mode:z.enum(["new_review","historical_correction","posted_receipt_correction"]).optional(),receiptId:z.string().uuid().optional(),expectedReceiptUpdatedAt:z.string().datetime().optional(),confirmedPostedReceipt:z.literal(true).optional(),confirmedHistoricalCategory:z.literal(true).optional(),historicalReference:z.string().trim().min(5).max(250).optional()}).strict().parse(req.body);
 const who=await adminActor(req);
 if(!who.id||who.role!=="super_admin")return void res.status(403).json({error:"Super Admin access required."});
 const saved=await prisma.$transaction(async tx=>{
 const [locked]=await tx.$queryRaw<Array<{isArchived:boolean}>>`SELECT "isArchived" FROM "Member" WHERE id=${id} FOR UPDATE`;
 const current=await tx.member.findUnique({where:{id}});
 if(!locked||locked.isArchived||!current||current.updatedAt.getTime()!==new Date(input.expectedUpdatedAt).getTime()||(current.membershipType===input.type&&input.mode!=="posted_receipt_correction"))return {code:409,error:"Refresh the active member record before correction."};
 const actor=await tx.admin.findUnique({where:{id:who.id!},select:{role:true}});
 if(actor?.role!=="super_admin")return {code:403,error:"Super Admin access required."};
 if(input.mode==="posted_receipt_correction"){
   if(!input.receiptId||!input.expectedReceiptUpdatedAt||input.confirmedPostedReceipt!==true)return {code:409,error:"Select and explicitly confirm the exact posted receipt."};
   const changed=await applyPostedReceiptCorrection(tx,current,input.type,input.receiptId,who,input.reason,input.expectedReceiptUpdatedAt);
   return {code:200,preservedHistorical:false,postedReceiptCorrected:changed};
 }
 const tiers=await currentMembershipFees(tx);
 const chosen=findFee(tiers,input.type);
 // An archived category takes no new members, but its existing payments and records can still be corrected.
 if(!chosen||(!chosen.active&&!["historical_correction","posted_receipt_correction"].includes(input.mode||"")))return {code:409,error:"This category is not open. Choose an active membership category."};
 let conflict=false;
 if(input.mode==="historical_correction"){
   const [check]=await tx.$queryRaw<Array<{blocked:boolean}>>`SELECT
     EXISTS(SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType"='membership' AND p."sourceRecordId"=${id} AND (p.status IS DISTINCT FROM 'rejected' OR p."financeTransactionId" IS NOT NULL))
     OR EXISTS(SELECT 1 FROM "FinanceTransaction" f WHERE f."memberId"=${id} AND f.category=ANY(${Object.keys(receiptCategories(tiers))}::text[])) AS blocked`;
   conflict=check?.blocked!==false;
 }
 const plan=planMembershipCategoryCorrection(current,input,conflict);
 if(!plan.ok)return {code:409,error:plan.error};
 const result=await tx.member.updateMany({where:{id,updatedAt:current.updatedAt,membershipType:current.membershipType},data:plan.data});
 if(result.count!==1)return {code:409,error:"Record changed. Refresh before correction."};
 await syncMembershipCategoryRecords(tx,id,current.authUserId,input.type);
 await appendMemberAudit(id,plan.preservedHistorical?"historical_membership_category_corrected":"membership_category_corrected",who,current.membershipType+" to "+input.type+"; prior status "+current.status+" / "+current.paymentStatus+"; "+input.reason+(plan.preservedHistorical?"; verified original category reference: "+input.historicalReference:""),tx);
 return {code:200,preservedHistorical:plan.preservedHistorical};
 },{isolationLevel:"Serializable"});
 if(saved.code!==200)return void res.status(saved.code).json({error:saved.error});
 res.json({saved:true,preservedHistorical:saved.preservedHistorical,postedReceiptCorrected:"postedReceiptCorrected" in saved?saved.postedReceiptCorrected:false});
 }catch(e:any){if(e?.status===409)return void res.status(409).json({error:e.message});if(e?.code==="P2034")return void res.status(409).json({error:"Concurrent change detected. Refresh and review; no changes saved."});next(e);}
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
 await currentMembershipFees(prisma); // names of added categories
 const pdf=createApplicationPacketPdf({title:"MEMBERSHIP SUMMARY - NOT A RECEIPT",reference:member.memberNo,status:member.status,rows:[["Name",member.fullName],["Category",membershipLabel(member.membershipType)],["Payment status",member.paymentStatus],...historicalDocumentRows(evidence),["Notice","Administrative summary only. Refer to Finance for actual receipts."]]});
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
      where: { status: "approved", ...(excluded.length ? { id: { notIn: excluded } } : {}), AND: q.split(/\s+/).filter(Boolean).slice(0, 6).map((word) => ({ OR: [{ fullName: { contains: word, mode: "insensitive" as const } }, { memberNo: { contains: word, mode: "insensitive" as const } }, { city: { contains: word, mode: "insensitive" as const } }] })) },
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
    // GOV-03: a person abroad joins under an overseas category and shows in the list of that country.
    memberData.country = countryName(memberData.country || HOME_COUNTRY);
    const usd = memberData.country && memberData.country !== HOME_COUNTRY ? await dollarRate().catch(() => null) : null;
    if (!memberData.country) return void res.status(400).json({ error: "Choose your country from the list." });
    if (memberData.country === HOME_COUNTRY ? String(memberData.province).trim().length < 2 : false) return void res.status(400).json({ error: "Choose your province." });
    // GOV-03/14: store only canonical category codes, whatever spelling the saved tier list carries.
    { const open = applicantFees(await currentMembershipFees(prisma)), tier = findFee(open, memberData.membershipType); if (!tier) return void res.status(400).json({ error: "This membership category is not open for applications. Choose one of: " + open.map((t) => t.name).join(", ") + "." }); if (open.some((t) => isOverseasCategory(t.type)) && isOverseasCategory(tier.type) !== (memberData.country !== HOME_COUNTRY)) return void res.status(400).json({ error: memberData.country === HOME_COUNTRY ? "Overseas membership is for people who live outside Pakistan. Choose another category or change your country." : "You live outside Pakistan. Please choose an overseas membership category." }); memberData.membershipType = tier.type; }

    const existing = await prisma.member.findFirst({ where: { OR: [{ email: memberData.email }, { cnic: memberData.cnic }] }, select: { email: true, cnic: true } });
    if (existing) return void res.status(409).json({ error: "An existing membership uses this identity or email. Sign in to the original verified account and use Resubmit for Review if the application was rejected. Contact the office if you cannot access that account." });

    const excluded = await archivedIds();
    const referrer = referrerMemberId ? await prisma.member.findFirst({ where: { id: referrerMemberId, status: "approved", ...(excluded.length ? { id: { notIn: excluded } } : {}) }, select: { id: true, fullName: true, memberNo: true, email: true } }) : null;
    if (referrerMemberId && !referrer) return void res.status(400).json({ error: "Selected referrer is not an active approved member" });

    const additionalPhotosJson = additionalPhotos ? JSON.stringify(additionalPhotos) : null;
    const cleanChildren = (children as any[]).map((child) => ({ fullName: String(child.fullName || "").trim(), dob: String(child.dob || ""), education: String(child.education || ""), gender: child.gender || null })).filter((child) => child.fullName);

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

      const heard = heardAnswer(req.headers[HEARD_HEADER]);
      if (heard !== NO_ANSWER) await tx.$executeRaw`UPDATE "Member" SET "customFields" = COALESCE("customFields", '{}'::jsonb) || jsonb_build_object('heardAbout', ${heard}::text) WHERE id = ${created.id}`;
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
        const payment = membershipPayment(created.membershipType, await currentMembershipFees(tx));
        const senderName = paymentSenderName || created.fullName;
        const documents = created.additionalPhotos || "[]";
        const sourceKey = `membership-registration:${created.id}`;
        await tx.$executeRaw`
            INSERT INTO "PaymentSubmission" (
              "sourceType", "sourceRecordId", "sourceKey", "memberId", "payerName", "senderName", "category", "amount", "currency",
              "paymentMethod", "transactionReference", "proofUrl", "supportingDocuments", "description", "status"
            ) VALUES (
              'membership', ${created.id}, ${sourceKey}, ${created.id}, ${created.fullName}, ${senderName}, ${payment.category}, ${payment.amount}, ${payment.currency},
              ${paymentMethod || null}, ${paymentReference || null}, ${created.paymentProofUrl}, ${documents}, ${'Submitted with membership registration; finance verification required before ledger posting.' + (payment.currency === "USD" && usd ? ` $${payment.amount} at Rs. ${usd.rate} for one dollar (${usd.day}) = Rs. ${inRupees(payment.amount, usd.rate).toLocaleString("en-US")}.` : "")}, 'pending'
            )
            ON CONFLICT ("sourceKey") DO UPDATE SET
              "category" = EXCLUDED."category",
              "amount" = EXCLUDED."amount",
              "currency" = EXCLUDED."currency",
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
        membershipType: membershipLabel(memberData.membershipType),
        familyInfo: req.body.familyInfo ? JSON.stringify(req.body.familyInfo) : "",
        children: Array.isArray(req.body.children) ? req.body.children.map((x: any) => x.fullName).join(", ") : "",
      }, ["photoUrl", "cnicFrontUrl", "cnicBackUrl", "paymentProofUrl", "additionalPhotos"]),
    });
    const membershipSubmissionAttachment = [{ filename: `Membership-${newMember.memberNo}.pdf`, content: membershipSubmissionPdf, contentType: "application/pdf" }];

    const notificationJobs = [
      sendEmail(MASTER_EMAIL, `ACTION REQUIRED · New membership + payment: ${memberData.fullName}`, emailFrame("New membership & payment submission", `<p><strong>${memberData.fullName}</strong> has submitted a ${membershipLabel(memberData.membershipType)} form and payment proof for review.</p><p>Email: ${memberData.email}<br>Phone: ${memberData.phone}<br>Member No: <strong>${newMember.memberNo}</strong><br>Payment proof: <strong>${memberData.paymentProofUrl ? "Submitted" : "Not submitted"}</strong>${referrer ? `<br>Referrer: ${referrer.fullName} (${referrer.memberNo})` : ""}</p><p>The complete application packet is attached for the official record. Please review the member application and Finance Verification queue.</p>`), membershipSubmissionAttachment),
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
        familyInfo: true, children: { select: { fullName: true, education: true, dob: true, gender: true } },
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
    // GOV-03/14: a CSV row never becomes "Annual" by default. Unknown or missing categories stop the import.
    const badCategories: number[] = [];
    const importTiers = await currentMembershipFees(prisma);
    const importedCategory = (raw: string, index: number) => { const typed = canonicalMembershipType(raw); const code = (typed && isAddedCategory(typed) && !findFee(importTiers, typed) ? null : typed) ?? importTiers.find((t) => t.name.toLowerCase() === raw)?.type ?? (raw.includes("life") ? "life" : null); if (!code) badCategories.push(index + 2); return code ?? "life"; };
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
        memberCell: gender === "female" ? "women" : "male", membershipType: importedCategory(membershipRaw, index),
        password: null, status: validStatus, paymentStatus: validPayment, showOnPortal: true, approvedAt: validStatus === "approved" ? new Date() : null,
      };
    });
    if (badCategories.length) return void res.status(400).json({ error: "Membership category is missing or not recognised on row(s) "+badCategories.slice(0,20).join(", ")+". Use Lifetime or Annual.", rows: badCategories });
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
          city: true, district: true, province: true, country: true, localArea: true, occupation: true, education: true, designation: true, institutionName: true, businessName: true,
          memberCell: true, membershipType: true, photoUrl: true, status: true, paymentStatus: true, membershipBasis: true, createdAt: true, approvedAt: true, isFeatured: true, isFeaturedPortal: true,
          showOnPortal: true, showOnWeb: true, visibility: true,
          // GOV-03/09/11/14: protected print and audited edits require the same record version as document-evidence.
          ...(isAdmin ? { updatedAt: true, cnic: true, dob: true, bloodGroup: true, gender: true, address: true, adminNote: true, rejectionReason: true, familyInfo: true, children: true, referralStatus: true, referrerMemberId: true, referrerMember: { select: { id: true, memberNo: true, fullName: true, city: true } }, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true } : {})
        }
      }), prisma.member.count({ where }),
    ]);

    const archiveMeta = archiveView !== "active" && members.length
      ? await prisma.$queryRaw<Array<{ id: string; archivedAt: Date | null; archivedByName: string | null; archiveReason: string | null }>>`SELECT "id", "archivedAt", "archivedByName", "archiveReason" FROM "Member" WHERE "id" = ANY(${members.map((m: any) => m.id)}::text[])`
      : [];
    const metaById = new Map(archiveMeta.map((x) => [x.id, x]));

    const parsedMembers = members.map((m: any) => {
      if (isAdmin) return { ...m, missingMembershipFields: missingMembershipFields(m), additionalPhotos: parsePhotos(m.additionalPhotos), ...(metaById.get(m.id) || {}) };
      return { id: m.id, memberNo: m.memberNo, fullName: m.fullName, city: m.city, district: m.district, province: m.province, country: m.country, occupation: m.occupation, education: m.education, designation: m.designation, institutionName: m.institutionName, businessName: m.businessName, memberCell: m.memberCell, membershipType: m.membershipType, photoUrl: m.photoUrl, isFeatured: m.isFeatured, isFeaturedPortal: m.isFeaturedPortal, whatsappPublic: m.whatsappPublic, whatsapp: m.whatsappPublic ? m.whatsapp : "", createdAt: m.createdAt, approvedAt: m.approvedAt };
    });
    res.json({ members: parsedMembers, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } });
  } catch (err) { next(err); }
});

router.patch("/:id/status", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived members are locked. Super Admin must restore the record before changing status." });
    const { status, adminNote, rejectionReason } = req.body;
    const statusReason = String(req.body.statusReason || "").trim().slice(0, 500);
    const validStatuses = ["pending", "approved", "expired", "rejected", "inactive", "suspended", "deceased"];
    if (!validStatuses.includes(status)) return void res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` });

    const current = await prisma.member.findUnique({ where: { id }, select: { id: true, memberNo: true, fullName: true, email: true, membershipType: true, paymentStatus: true, membershipBasis: true, status: true, approvedAt: true } });
    if (!current) return void res.status(404).json({ error: "Member not found" });
    // An already approved member needs no second decision, so no payment check and no new receipt or email.
    if (status === "approved" && current.status === "approved") return void res.json(current);
    // GOV-14/AEA-068: the reviewed historical basis is the membership authority, so restoring it is a Super Admin
    // decision with a written reason and never a payment. An expired membership still needs its own renewal.
    const historicalRestore = status === "approved" && current.membershipBasis === "historical" && current.status !== "expired";
    if (historicalRestore) {
      if ((req as any).user?.role !== "super_admin") return void res.status(403).json({ error: "Only a Super Admin can restore a historical membership.", code: "OUT_OF_SCOPE" });
      if (statusReason.length < 10) return void res.status(400).json({ error: "Write a reason of at least 10 characters for restoring this historical membership.", code: "STATUS_REASON_REQUIRED" });
    }
    if (status === "approved" && !historicalRestore && !["received", "verified", "recorded"].includes(String(current.paymentStatus || ""))) return void res.status(400).json({ error: "Verify or record the membership fee before approving this member." });

    const tier = findFee(await currentMembershipFees(prisma), current.membershipType);
    const amount = tier?.amount || 0;
    const isRenewal = status === "approved" && current.status === "expired";
    const historicalPayment = current.paymentStatus === "recorded";
    if(status==="approved"&&!historicalPayment&&!historicalRestore&&!isOverseasCategory(current.membershipType)){
      const review=await membershipFeeReview(prisma,id,current.membershipType);
      if(!review.exactFull)return void res.status(409).json({error:"A matching posted receipt for this category's configured fee is required. Review Fee & category; installments require separate reconciliation."});
    }
    if (historicalPayment && isRenewal) return void res.status(409).json({ error: "A historical payment cannot renew an expired membership. Verify the renewal separately." });
    const renewalStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const reference = isRenewal ? `membership:${current.id}:renewal:${renewalStamp}` : `membership:${current.id}`;
    const receiptNo = isRenewal ? `AAF-RCP-${current.memberNo}-R${renewalStamp}` : `AAF-RCP-${current.memberNo}`;

    const who = await adminActor(req);
    const result = await prisma.$transaction(async (tx) => {
      let postedReceipt:any=null;
      if(historicalRestore){
        const [locked]=await tx.$queryRaw<Array<{status:string;membershipBasis:string;isArchived:boolean}>>`SELECT status,"membershipBasis","isArchived" FROM "Member" WHERE id=${id} FOR UPDATE`;
        if(!locked||locked.isArchived||locked.status!==current.status||locked.membershipBasis!=="historical")
          throw Object.assign(new Error("Membership changed. Refresh before approval."),{status:409});
      }
      if(status==="approved"&&!historicalPayment&&!historicalRestore&&!isOverseasCategory(current.membershipType)){
        const [locked]=await tx.$queryRaw<Array<{status:string;paymentStatus:string;membershipType:string;isArchived:boolean}>>`SELECT status,"paymentStatus","membershipType","isArchived" FROM "Member" WHERE id=${id} FOR UPDATE`;
        if(!locked||locked.isArchived||locked.status!==current.status||locked.paymentStatus!==current.paymentStatus||locked.membershipType!==current.membershipType)
          throw Object.assign(new Error("Membership changed. Refresh before approval."),{status:409});
        const review=await membershipFeeReview(tx,id,current.membershipType);
        if(!review.exactFull||!review.matching?.receiptNo)throw Object.assign(new Error("A matching posted receipt is required; refresh Finance and category review."),{status:409});
        postedReceipt=await tx.financeTransaction.findUnique({where:{id:review.matching.id}});
        if(!postedReceipt||postedReceipt.status!=="posted"||postedReceipt.memberId!==id)throw Object.assign(new Error("Receipt changed. Refresh before approval."),{status:409});
      }
      const member = await tx.member.update({
        where: { id }, data: { status, adminNote, rejectionReason, approvedAt: current.membershipBasis === "historical" && !isRenewal ? (current.approvedAt || (status === "approved" ? new Date() : null)) : status === "approved" ? new Date() : null },
        select: { id: true, memberNo: true, fullName: true, email: true, phone: true, status: true, membershipType: true, paymentStatus: true, createdAt: true, approvedAt: true }
      });
      let receipt: any = null;
      if (status === "approved" && !historicalRestore && !historicalPayment && !postedReceipt) {
        receipt = await tx.revenueRecord.upsert({
          where: { reference },
          update: { customerName: current.fullName, itemName: tier?.name || "Membership", amount, paymentFrequency: frequency(tier?.fee || ""), receiptNo },
          create: { customerName: current.fullName, itemType: "membership", itemName: tier?.name || "Membership", amount, paymentFrequency: frequency(tier?.fee || ""), reference, receiptNo },
        });
      }
      await appendMemberAudit(id, "status_" + status, who, historicalRestore ? statusReason : status === "approved" && historicalPayment ? "Existing member approved on recorded historical membership payment; no new revenue or receipt." : undefined, tx);
      return { member, receipt, postedReceipt };
    },{isolationLevel:"Serializable"});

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
                membershipType: tier?.name || membershipLabel(approvedRecord.membershipType),
                familyInfo: approvedRecord.familyInfo ? JSON.stringify(approvedRecord.familyInfo) : "",
                children: approvedRecord.children?.map((x: any) => x.fullName).join(", ") || "",
              }, ["id", "password", "authUserId", "photoUrl", "cnicFrontUrl", "cnicBackUrl", "paymentProofUrl", "additionalPhotos", "adminNote"])],
            }),
            contentType: "application/pdf",
          },
          ...(result.postedReceipt ? [{filename:`Receipt-${result.postedReceipt.receiptNo}.pdf`,content:createFinanceDocumentPdf(result.postedReceipt),contentType:"application/pdf"}] : result.receipt ? [{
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
            ? historicalRestore ? `<p>Dear ${result.member.fullName},</p><p>Your Anjuman-e-Araian Faisalabad membership is active again.</p><p>Member No: <strong>${result.member.memberNo}</strong></p>` : historicalPayment ? `<p>Your membership is approved. Historical payment recorded; no new payment or receipt was issued.</p>` : `<p>Dear ${result.member.fullName},</p><p>Your Anjuman-e-Araian Faisalabad membership has been ${isRenewal ? "renewed and reactivated" : "approved"}.</p><p>Member No: <strong>${result.member.memberNo}</strong><br>Receipt No: <strong>${result.postedReceipt?.receiptNo||receiptNo}</strong><br>Recorded Fee: <strong>${tier?.fee || amount}</strong>${["ordinary","annual","overseas"].includes(String(result.member.membershipType || "").toLowerCase()) && result.member.approvedAt ? `<br>Annual membership valid until: <strong>${new Date(new Date(result.member.approvedAt).setFullYear(new Date(result.member.approvedAt).getFullYear() + 1)).toLocaleDateString("en-GB")}</strong>` : ""}</p><p>${approvalAttachments.length ? "Your approved membership form and official receipt are attached to this email." : "Request the current official membership form and receipt from the administration."}</p>`
            : `<p>Dear ${result.member.fullName},</p><p>Your membership/application status is now <strong>${status}</strong>. ${rejectionReason || "Please contact the office for details."}</p>`),
          approvalAttachments,
        );
        if (status === "approved") {
          await sendEmail(
            MASTER_EMAIL,
            `Membership approved · ${result.member.memberNo} · ${result.member.fullName}`,
            emailFrame("Membership approval recorded", `<p><strong>${result.member.fullName}</strong> has been approved.</p><p>Member No: <strong>${result.member.memberNo}</strong><br>Payment status: <strong>${result.member.paymentStatus}</strong><br>Approval date: <strong>${new Date(result.member.approvedAt || new Date()).toLocaleString("en-GB")}</strong></p><p>${historicalPayment || historicalRestore ? "The approved form is attached. No new payment receipt was issued." : "The approved form and receipt are attached for the official record."}</p>`),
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
    res.json({ ...result.member, receipt: result.postedReceipt ? {receiptNo:result.postedReceipt.receiptNo,reference:result.postedReceipt.transactionNo,amount:result.postedReceipt.amount} : result.receipt ? { receiptNo: result.receipt.receiptNo, reference: result.receipt.reference, amount: result.receipt.amount } : null });
  } catch (err: any) {
    if(err?.status===409)return void res.status(409).json({error:err.message});
    if(err?.code==="P2034")return void res.status(409).json({error:"Concurrent change. Refresh before approval."});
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
      id: string; memberNo: string; fullName: string; status: string; paymentStatus: string; membershipType: string;
      emailPresent: boolean; hasProof: boolean; hasOnlinePayment: boolean;
      historicalNote: string | null; recordedAt: Date | null; recordedBy: string | null;
      originalReceiptNo: string | null; acknowledgementState: string | null; notificationState: string | null;
    }>>`
      SELECT m.id,m."memberNo",m."fullName",m.status,m."paymentStatus",m."membershipType",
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
      WHERE NOT m."isArchived" AND (m.status='approved' OR m."paymentStatus"='recorded' OR EXISTS (
         SELECT 1 FROM "MemberAuditLog" prior WHERE prior."memberId"=m.id AND (
           (prior."beforeData"->>'status'='approved' AND prior."beforeData"->>'paymentStatus'='recorded') OR
           (prior."afterData"->>'status'='approved' AND prior."afterData"->>'paymentStatus'='recorded'))))
       ORDER BY m."memberNo",m.id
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
function memberWriteFailure(res: Response, err: any, action: "HISTORICAL_RECORD_FAILED" | "MEMBER_UPDATE_FAILED" | "HISTORICAL_REACTIVATION_FAILED") {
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

// GOV-03/09/14: birthday announcement is opt-in only. Stored in the member's own record (customFields).
// Only the member (or an admin) can switch it; the year and age are never published.
function plausibleBirthDate(value: string) {
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && date.getUTCFullYear() >= 1900 && date.getTime() < Date.now();
}
async function birthdayAccess(req: Request, id: string) {
  const user: any = (req as any).user || {};
  if (["admin", "super_admin", "welfare_manager"].includes(String(user.role))) return true;
  if (user.role === "member") return user.id === id;
  if (user.role === "applicant") { const m = await prisma.member.findUnique({ where: { id }, select: { authUserId: true } }); return !!m && m.authUserId === user.id; }
  return false;
}
router.get("/:id/birthday-announcement", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const id = z.string().uuid().parse(req.params.id);
    if (!(await birthdayAccess(req, id))) return void res.status(403).json({ error: "Access denied" });
    const [row]: Array<{ announce: boolean; hasDob: boolean }> = await prisma.$queryRaw`SELECT COALESCE(("customFields"->>'announceBirthday')::boolean, false) AS announce, (COALESCE(dob,'') <> '') AS "hasDob" FROM "Member" WHERE id = ${id}`;
    if (!row) return void res.sendStatus(404);
    res.json(row);
  } catch (e) { next(e); }
});
router.put("/:id/birthday-announcement", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const id = z.string().uuid().parse(req.params.id);
    const { announce, dob } = z.object({ announce: z.boolean(), dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(plausibleBirthDate).optional() }).strict().parse(req.body);
    if (!(await birthdayAccess(req, id))) return void res.status(403).json({ error: "Access denied" });
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived record." });
    const changed = await prisma.$executeRaw`UPDATE "Member" SET "customFields" = COALESCE("customFields", '{}'::jsonb) || jsonb_build_object('announceBirthday', ${announce}::boolean), "updatedAt" = now() WHERE id = ${id}`;
    if (!changed) return void res.sendStatus(404);
    // Fills a blank date only. A recorded date of birth stays an identity field that the office corrects.
    if (dob) await prisma.$executeRaw`UPDATE "Member" SET dob = ${dob}, "updatedAt" = now() WHERE id = ${id} AND COALESCE(dob, '') = ''`;
    const [row]: Array<{ hasDob: boolean }> = await prisma.$queryRaw`SELECT (COALESCE(dob,'') <> '') AS "hasDob" FROM "Member" WHERE id = ${id}`;
    res.json({ announce, hasDob: !!row?.hasDob });
  } catch (e) {
    if (e instanceof z.ZodError) return void res.status(400).json({ error: "Enter a valid date of birth and choose yes or no." });
    next(e);
  }
});

router.patch("/:id", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    if ((await archiveState(id))?.isArchived) return void res.status(409).json({ error: "Archived members are locked. Super Admin must restore the record before editing." });
    const user = (req as any).user;
    if (user.role === "member" && user.id !== id) return void res.status(403).json({ error: "Access denied. You can only update your own profile." });
    if (!["admin", "super_admin", "welfare_manager", "member", "applicant"].includes(user.role)) return void res.status(403).json({ error: "Access denied" });

    const current = await prisma.member.findUnique({ where: { id }, select: { authUserId: true, status: true, paymentStatus: true, membershipBasis: true, membershipType:true, photoUrl: true, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true } });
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
    // GOV-01/09: once the office has decided, documents change only through an approved change request
    // and supporting documents can be added but not dropped or swapped.
    if (!adminLike && !recordIsOpen(current.status)) {
      if (DOCUMENT_FIELDS.some((key) => key in rawUpdates && String(rawUpdates[key] || "") !== String(current[key] || ""))) return void res.status(409).json({ error: "Your record is approved. Send a change request from Documents; the office will review it." });
      for (const key of DOCUMENT_FIELDS) memberEditableFields.delete(key);
      if ("additionalPhotos" in rawUpdates && !keepsExistingDocuments(parsePhotos(current.additionalPhotos), rawUpdates.additionalPhotos)) return void res.status(409).json({ error: "You can add documents, but the ones already on your record stay. Contact the office to remove one." });
    }
    const adminEditableFields = new Set([...memberEditableFields, ...identityFields, "email", "country", "adminNote", "membershipType", "memberCell", "memberNo",
      "formNo", "paymentStatus", "referrerMemberId", "referralStatus", "showOnWeb", "showOnPortal",
      "visibility", "isFeatured", "isFeaturedPortal"]);
    const updates: Record<string, any> = Object.fromEntries(Object.entries(rawUpdates)
      .filter(([key]) => (adminLike ? adminEditableFields : memberEditableFields).has(key)));
    // AEA-068 HM-02: a historical member's profile has no financial fields; edits never touch payment state
    // and an uploaded file can never start a Finance submission for them.
    if (current.membershipBasis === "historical") { delete updates.paymentStatus; delete updates.paymentProofUrl; }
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
    if ("country" in updates) { updates.country = countryName(updates.country); if (!updates.country) return void res.status(400).json({ error: "Choose a country from the list." }); }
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
        if(updates.paymentStatus==="submitted" && !updates.paymentProofUrl) {
          const [queue]=await tx.$queryRaw<Array<{exists:boolean}>>`SELECT EXISTS(SELECT 1 FROM "PaymentSubmission" WHERE "sourceType"='membership' AND "sourceRecordId"=${id} AND status='pending') AS "exists"`;
          if(!queue?.exists){
            const review=await membershipFeeReview(tx,id,current.membershipType);
            if(review.exactFull&&review.matching?.receiptNo&&(await postedReceiptDecision(tx,{...current,id},current.membershipType,review.matching.id)).ok)
              throw new Error("MEMBER_PAYMENT_ALREADY_POSTED");
            throw new Error("MEMBER_PAYMENT_NOT_IN_QUEUE");
          }
        }
      }
      if(Object.prototype.hasOwnProperty.call(updates,"paymentProofUrl")) {
        const [locked]=await tx.$queryRaw<Array<{status:string;paymentStatus:string;isArchived:boolean}>>`SELECT status,"paymentStatus","isArchived" FROM "Member" WHERE id=${id} FOR UPDATE`;
        if(!locked || locked.isArchived || locked.paymentStatus!==current.paymentStatus) throw new Error("MEMBER_PAYMENT_STATE_CHANGED");
        if(locked.paymentStatus==="recorded") throw new Error("MEMBER_HISTORICAL_PROOF_LOCKED");
        if(["pending","rejected","deceased"].includes(locked.status)) {
          const [prior]=await tx.$queryRaw<Array<{exists:boolean}>>`SELECT EXISTS(SELECT 1 FROM "MemberAuditLog" a WHERE a."memberId"=${id} AND ((a."beforeData"->>'status'='approved' AND a."beforeData"->>'paymentStatus'='recorded') OR (a."afterData"->>'status'='approved' AND a."afterData"->>'paymentStatus'='recorded'))) AS "exists"`;
          if(prior?.exists)throw new Error("MEMBER_HISTORICAL_PROOF_LOCKED");
        }
      }
      const record = await tx.member.update({
        where: { id }, data: updates,
        select: { id: true, memberNo: true, fullName: true, email: true, phone: true, status: true, photoUrl: true, cnicFrontUrl: true, cnicBackUrl: true, paymentProofUrl: true, additionalPhotos: true, createdAt: true }
      });
      if (Object.prototype.hasOwnProperty.call(updates, "paymentProofUrl")) await setPendingMembershipFee(tx, id, current.membershipType);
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
    if (err.message === "MEMBER_HISTORICAL_PROOF_LOCKED") return void res.status(409).json({error:"Historical payment proof is preserved. Use Historical Reactivation or the authorized office review; no changes saved."});
    if (err.message === "MEMBER_PAYMENT_ALREADY_POSTED") return void res.status(409).json({error:"Finance already approved this linked posted receipt. Super Admin: open Fee & category review and choose Apply verified receipt & correct category, even if the category is already correct. No new payment is required or changes saved."});
    if (err.message === "MEMBER_PAYMENT_NOT_IN_QUEUE") return void res.status(409).json({error:"There is no Pending Finance submission. Use Resubmit for Review for a corrected application, or Historical Reactivation for a previously paid membership. No changes saved."});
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
// ===== AEA-068 Historical Members (Master Policy PR #117) =====
// GOV-01/03/05/09/12/14/15/16(proposed). Administrative membership recognition only:
// no payment field is read, required, written or inferred (HM-02). Super Admin only;
// regional delegation (HM-08) is a separate reviewed release.
const HistoricalEvidenceSchema = z.object({
  sourceType: z.enum(HISTORICAL_SOURCE_TYPES),
  sourceReference: z.string().trim().min(3).max(250),
  originalAdmissionDate: z.string().trim().max(10).optional().refine(validAdmissionDate, "Use YYYY, YYYY-MM or YYYY-MM-DD; leave blank if unknown."),
  reason: z.string().trim().min(10).max(500),
});

async function historicalSchemaReady(db: Pick<typeof prisma, "$queryRaw"> = prisma) {
  const [row] = await db.$queryRaw<Array<{ ready: boolean }>>`SELECT to_regclass('public."HistoricalMembership"') IS NOT NULL
    AND EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='Member' AND column_name='membershipBasis')
    AND EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='trg_member_historical_basis_guard' AND NOT tgisinternal) AS ready`;
  return Boolean(row?.ready);
}
const HISTORICAL_NOT_READY = "Historical Members database update (AEA-068 historical membership basis) is not active yet. No changes saved.";

// Records the approved decision and recognizes the canonical member inside the caller's transaction.
async function approveHistoricalInTx(tx: any, id: string, who: { id: string | null; name: string; role: string }, input: z.infer<typeof HistoricalEvidenceSchema>, before: { status: string; membershipBasis: string }) {
  await tx.$executeRaw`INSERT INTO "HistoricalMembership" ("memberId","sourceType","sourceReference","originalAdmissionDate","reviewState","decisionReason","reviewedByAdminId","reviewedByName","reviewedAt","createdByAdminId","updatedAt")
    VALUES (${id},${input.sourceType},${input.sourceReference},${input.originalAdmissionDate || null},'approved',${input.reason},${who.id},${who.name},CURRENT_TIMESTAMP,${who.id},CURRENT_TIMESTAMP)
    ON CONFLICT ("memberId") DO UPDATE SET "sourceType"=EXCLUDED."sourceType","sourceReference"=EXCLUDED."sourceReference",
      "originalAdmissionDate"=coalesce(EXCLUDED."originalAdmissionDate","HistoricalMembership"."originalAdmissionDate"),"reviewState"='approved',
      "decisionReason"=EXCLUDED."decisionReason","reviewedByAdminId"=EXCLUDED."reviewedByAdminId","reviewedByName"=EXCLUDED."reviewedByName",
      "reviewedAt"=CURRENT_TIMESTAMP,"version"="HistoricalMembership"."version"+1,"updatedAt"=CURRENT_TIMESTAMP`;
  await tx.$executeRaw`INSERT INTO "MemberAuditLog" ("memberId",action,"actorAdminId","actorName","actorRole",reason,"beforeData","afterData")
    VALUES (${id},'historical_membership_approved',${who.id},${who.name},${who.role},${input.reason},${JSON.stringify(before)}::jsonb,
      ${JSON.stringify({ status: "approved", membershipBasis: "historical", sourceType: input.sourceType, sourceReference: input.sourceReference, originalAdmissionDate: input.originalAdmissionDate || null, finance: "not_applicable" })}::jsonb)`;
  const changed = await tx.$executeRaw`UPDATE "Member" SET "membershipBasis"='historical', status='approved', "approvedAt"=coalesce("approvedAt",CURRENT_TIMESTAMP), "rejectionReason"=NULL, "updatedAt"=CURRENT_TIMESTAMP WHERE id=${id} AND NOT "isArchived"`;
  if (changed !== 1) throw new Error("HISTORICAL_STALE");
}

function historicalFailure(res: Response, err: any) {
  if (err?.code === "P2034" || (err?.code === "P2010" && err?.meta?.code === "40001") || String(err?.message).includes("HISTORICAL_STALE")) return void res.status(409).json({ error: "The record changed at the same time. Refresh and try again; no changes saved.", code: "STALE_RECORD" });
  if (String(err?.message).includes("AEA-068-HISTORICAL-BASIS")) return void res.status(409).json({ error: "Database protection did not accept this historical decision; no changes saved.", code: "HISTORICAL_GUARD" });
  if (err?.code === "P2002") return void res.status(409).json({ error: "A member with the same Member No, Form No or email already exists. Open that record instead.", code: "DUPLICATE_MEMBER" });
  return memberWriteFailure(res, err, "HISTORICAL_REACTIVATION_FAILED");
}

// Registry: approved historical members plus pending/returned reviews. Evidence is staff-only.
router.get("/historical", requireSuperAdmin, async (_req, res) => {
  res.set("Cache-Control", "private, no-store");
  try {
    if (!(await historicalSchemaReady())) return void res.status(503).json({ error: HISTORICAL_NOT_READY });
    const rows = await prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT m.id, m."memberNo", m."fullName", m."fatherName", m.city, m."membershipType", m.status, m."membershipBasis", m."isArchived",
        h."sourceType", h."sourceReference", h."originalAdmissionDate", h."reviewState", h."decisionReason", h."reviewedByName", h."reviewedAt"
      FROM "Member" m LEFT JOIN "HistoricalMembership" h ON h."memberId"=m.id
      WHERE m."membershipBasis"='historical' OR h.id IS NOT NULL
      ORDER BY m."memberNo" ASC LIMIT 2000`;
    const counts = await prisma.$queryRaw<Array<{ historical: number; pending: number; returned: number }>>`SELECT
      count(*) FILTER (WHERE m."membershipBasis"='historical' AND NOT m."isArchived")::int AS historical,
      count(*) FILTER (WHERE h."reviewState"='pending_review')::int AS pending,
      count(*) FILTER (WHERE h."reviewState"='returned')::int AS returned
      FROM "Member" m LEFT JOIN "HistoricalMembership" h ON h."memberId"=m.id`;
    res.json({ rows, counts: counts[0] });
  } catch (err) { return historicalFailure(res, err); }
});

// AEA-068 bulk historical recognition (owner request 21 Dec 2026). Super Admin only.
// One evidence reference and decision note for a Super Admin–selected group, e.g. the
// original imported register. Each member is decided in its OWN audited transaction with the
// same database guard as the single review; ineligible members are skipped and reported.
// No payment field is read or written; finance records are untouched (HM-02).
router.get("/historical/candidates", requireSuperAdmin, async (_req, res) => {
  res.set("Cache-Control", "private, no-store");
  try {
    if (!(await historicalSchemaReady())) return void res.status(503).json({ error: HISTORICAL_NOT_READY });
    const rows = await prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT m.id, m."memberNo", m."fullName", m."fatherName", m.status, m."membershipType",
        (m."memberNo" ~ '^(AAF|ARA-IMP-)') AS imported,
        EXISTS(SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType"='membership' AND p."sourceRecordId"=m.id AND (p.status IN ('pending','approved') OR p."financeTransactionId" IS NOT NULL)) AS "onlinePayment"
      FROM "Member" m
      WHERE NOT m."isArchived" AND m."membershipBasis"='standard' AND m.status IN ('pending','rejected','approved')
      ORDER BY m."memberNo" ASC LIMIT 3000`;
    res.json({ rows });
  } catch (err) { return historicalFailure(res, err); }
});

router.post("/historical/bulk", requireSuperAdmin, async (req: Request, res: Response) => {
  res.set("Cache-Control", "private, no-store");
  const parsed = HistoricalEvidenceSchema.extend({
    ids: z.array(z.string().min(1).max(64)).min(1).max(50),
    confirmedBulk: z.literal(true),
  }).strict().safeParse(req.body);
  if (!parsed.success || new Set(parsed.data.ids).size !== parsed.data.ids.length)
    return void res.status(400).json({ error: "Select up to 50 unique members, choose the evidence source, give the reference and a decision note of at least 10 characters.", code: "HISTORICAL_EVIDENCE_REQUIRED" });
  const { ids, confirmedBulk: _c, ...evidence } = parsed.data;
  try {
    const who = await adminActor(req);
    if (!who.id || who.role !== "super_admin") return void res.status(403).json({ error: "Super Admin access required.", code: "OUT_OF_SCOPE" });
    if (!(await historicalSchemaReady())) return void res.status(503).json({ error: HISTORICAL_NOT_READY });
    const approved: string[] = []; const skipped: Array<{ memberNo: string; reason: string }> = [];
    for (const id of ids) {
      try {
        const outcome = await prisma.$transaction(async (tx: any) => {
          const [m] = await tx.$queryRaw<Array<{ status: string; isArchived: boolean; membershipBasis: string; memberNo: string; cnic: string }>>`SELECT status,"isArchived","membershipBasis","memberNo",cnic FROM "Member" WHERE id=${id} FOR UPDATE`;
          if (!m) return { ok: false, memberNo: id, reason: "not found" };
          const allowed = historicalApprovalAllowed(m);
          if (!allowed.ok) return { ok: allowed.code === "ALREADY_HISTORICAL", memberNo: m.memberNo, reason: allowed.message };
          const [online] = await tx.$queryRaw<Array<{ exists: boolean }>>`SELECT EXISTS(SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType"='membership' AND p."sourceRecordId"=${id} AND (p.status IN ('pending','approved') OR p."financeTransactionId" IS NOT NULL)) AS "exists"`;
          if (online?.exists) return { ok: false, memberNo: m.memberNo, reason: "has an online Finance payment — review individually" };
          const cnic = normalizedCnic(m.cnic);
          const [dup] = await tx.$queryRaw<Array<{ memberNo: string }>>`SELECT "memberNo" FROM "Member" WHERE id<>${id} AND NOT "isArchived"
            AND (rtrim(btrim("memberNo"),'.')=rtrim(btrim(${m.memberNo}),'.') OR (${cnic} <> '' AND regexp_replace(cnic,'[^0-9]','','g')=${cnic})) LIMIT 1`;
          if (dup) return { ok: false, memberNo: m.memberNo, reason: `possible duplicate of ${dup.memberNo}` };
          await approveHistoricalInTx(tx, id, who, { ...evidence, reason: evidence.reason + " [bulk]" }, { status: m.status, membershipBasis: m.membershipBasis });
          return { ok: true, memberNo: m.memberNo, reason: "" };
        }, { isolationLevel: "Serializable", timeout: 15000 });
        if (outcome.ok) approved.push(outcome.memberNo); else skipped.push({ memberNo: outcome.memberNo, reason: outcome.reason });
      } catch (e: any) {
        skipped.push({ memberNo: id, reason: String(e?.message || "").includes("AEA-068-HISTORICAL-BASIS") ? "database protection refused" : "could not be saved — retry individually" });
      }
    }
    res.json({ approved: approved.length, skipped });
  } catch (err) { return historicalFailure(res, err); }
});

// Add a genuine pre-system member who is absent from the database (HM-01). Duplicate-safe:
// an existing or archived match is returned so the office opens the original record.
router.post("/historical", requireSuperAdmin, async (req: Request, res: Response) => {
  res.set("Cache-Control", "private, no-store");
  const parsed = HistoricalEvidenceSchema.extend({
    approveNow: z.boolean(),
    fullName: z.string().trim().min(2).max(120),
    fatherName: z.string().trim().min(2).max(120),
    cnic: z.string().trim().max(20).optional().default(""),
    phone: z.string().trim().min(10).max(20),
    email: z.string().trim().email().max(160).optional().or(z.literal("")),
    address: z.string().trim().max(300).optional().default(""),
    city: z.string().trim().max(80).optional().default("Faisalabad"),
    gender: z.enum(["male", "female", "other"]).default("male"),
    dob: z.string().trim().max(10).optional().default(""),
    membershipType: CategoryCode,
    memberNo: z.string().trim().max(56).regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/).optional().or(z.literal("")),
  }).strict().safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Check the required fields: name, father name, phone, true original category, evidence source and reference, and a decision note of at least 10 characters.", code: "HISTORICAL_EVIDENCE_REQUIRED", fields: parsed.error.issues.map(i => i.path.join(".")) });
  const input = parsed.data;
  const cnic = normalizedCnic(input.cnic);
  if (input.cnic && !cnic) return void res.status(400).json({ error: "CNIC must have 13 digits, or leave it blank and add it later.", code: "IDENTITY_REVIEW_REQUIRED" });
  try {
    const who = await adminActor(req);
    if (!who.id || who.role !== "super_admin") return void res.status(403).json({ error: "Super Admin access required.", code: "OUT_OF_SCOPE" });
    if (!(await historicalSchemaReady())) return void res.status(503).json({ error: HISTORICAL_NOT_READY });
    if (isAddedCategory(input.membershipType) && !findFee(await currentMembershipFees(prisma), input.membershipType)) return void res.status(400).json({ error: "Choose a membership category from the list.", code: "HISTORICAL_EVIDENCE_REQUIRED", fields: ["membershipType"] });
    const result = await prisma.$transaction(async (tx: any) => {
      const memberNo = (input.memberNo || "").trim();
      const [dup] = await tx.$queryRaw<Array<{ id: string; memberNo: string; isArchived: boolean }>>`SELECT id,"memberNo","isArchived" FROM "Member"
        WHERE (${memberNo} <> '' AND rtrim(btrim("memberNo"),'.')=rtrim(${memberNo},'.'))
           OR (${cnic} <> '' AND regexp_replace(cnic,'[^0-9]','','g')=${cnic})
           OR (${input.email || ""} <> '' AND lower(email)=lower(${input.email || ""}))
           OR (lower(btrim("fullName"))=lower(${input.fullName}) AND lower(btrim("fatherName"))=lower(${input.fatherName}) AND regexp_replace(phone,'[^0-9]','','g')=${input.phone.replace(/\D/g, "")})
        LIMIT 1`;
      if (dup) return { code: 409, body: { error: `This person may already be in the system (Member No ${dup.memberNo}${dup.isArchived ? ", archived" : ""}). Open that original record and use Review Historical Membership; no new record was created.`, code: "DUPLICATE_MEMBER", memberId: dup.id, memberNo: dup.memberNo } };
      let finalNo = memberNo;
      if (!finalNo) {
        const year = new Date().getFullYear(); const prefix = `ARA-${year}-`;
        const [latest] = await tx.$queryRaw<Array<{ memberNo: string }>>`SELECT "memberNo" FROM "Member" WHERE "memberNo" LIKE ${prefix + "%"} ORDER BY "memberNo" DESC LIMIT 1 FOR UPDATE`;
        finalNo = prefix + String(Number(String(latest?.memberNo || "0").split("-").pop() || 0) + 1).padStart(5, "0");
      }
      const created = await tx.member.create({ data: {
        memberNo: finalNo, fullName: input.fullName, fatherName: input.fatherName, cnic: cnic ? formatCnic(cnic) : `HIST-PENDING-${finalNo}`,
        dob: input.dob || "", gender: input.gender, bloodGroup: "", email: input.email || `historical-${finalNo.toLowerCase()}@anjuman.local`,
        phone: input.phone, whatsapp: input.phone, address: input.address || "", city: canonicalLocation(input.city || "Faisalabad"), district: canonicalLocation(input.city || "Faisalabad"),
        province: "Punjab", occupation: "Not provided", education: "Not provided", membershipType: input.membershipType,
        memberCell: input.gender === "female" ? "women" : "male", status: "pending", visibility: "private", showOnWeb: false, showOnPortal: true,
        adminNote: "Historical member added by Super Admin (AEA-068).",
      }, select: { id: true, memberNo: true } });
      await appendMemberAudit(created.id, "historical_member_added", who, input.reason, tx);
      if (input.approveNow) await approveHistoricalInTx(tx, created.id, who, input, { status: "pending", membershipBasis: "standard" });
      else await tx.$executeRaw`INSERT INTO "HistoricalMembership" ("memberId","sourceType","sourceReference","originalAdmissionDate","reviewState","decisionReason","createdByAdminId")
        VALUES (${created.id},${input.sourceType},${input.sourceReference},${input.originalAdmissionDate || null},'pending_review',${input.reason},${who.id})`;
      return { code: 201, body: { id: created.id, memberNo: created.memberNo, membershipBasis: input.approveNow ? "historical" : "standard", status: input.approveNow ? "approved" : "pending", reviewState: input.approveNow ? "approved" : "pending_review" } };
    }, { isolationLevel: "Serializable", timeout: 20000 });
    res.status(result.code).json(result.body);
  } catch (err) { return historicalFailure(res, err); }
});

// Review an existing (imported or returned) member: approve or return for correction (HM-05).
router.post("/:id/historical-review", requireSuperAdmin, async (req: Request, res: Response) => {
  res.set("Cache-Control", "private, no-store");
  const parsed = HistoricalEvidenceSchema.extend({ decision: z.enum(["approve", "return"]) }).strict().safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Choose the evidence source, give its reference and a decision note of at least 10 characters.", code: "HISTORICAL_EVIDENCE_REQUIRED" });
  const id = String(req.params.id); const input = parsed.data;
  try {
    const who = await adminActor(req);
    if (!who.id || who.role !== "super_admin") return void res.status(403).json({ error: "Super Admin access required.", code: "OUT_OF_SCOPE" });
    if (!(await historicalSchemaReady())) return void res.status(503).json({ error: HISTORICAL_NOT_READY });
    const result = await prisma.$transaction(async (tx: any) => {
      const [m] = await tx.$queryRaw<Array<{ status: string; isArchived: boolean; membershipBasis: string; memberNo: string; cnic: string }>>`SELECT status,"isArchived","membershipBasis","memberNo",cnic FROM "Member" WHERE id=${id} FOR UPDATE`;
      if (!m) return { code: 404, body: { error: "Member not found." } };
      if (input.decision === "return") {
        if (m.membershipBasis === "historical") return { code: 409, body: { error: "Already an approved historical member. Withdrawal needs a separate reviewed action.", code: "ALREADY_HISTORICAL" } };
        await tx.$executeRaw`INSERT INTO "HistoricalMembership" ("memberId","sourceType","sourceReference","originalAdmissionDate","reviewState","decisionReason","reviewedByAdminId","reviewedByName","reviewedAt","createdByAdminId")
          VALUES (${id},${input.sourceType},${input.sourceReference},${input.originalAdmissionDate || null},'returned',${input.reason},${who.id},${who.name},CURRENT_TIMESTAMP,${who.id})
          ON CONFLICT ("memberId") DO UPDATE SET "reviewState"='returned',"decisionReason"=EXCLUDED."decisionReason","reviewedByAdminId"=EXCLUDED."reviewedByAdminId","reviewedByName"=EXCLUDED."reviewedByName","reviewedAt"=CURRENT_TIMESTAMP,"version"="HistoricalMembership"."version"+1,"updatedAt"=CURRENT_TIMESTAMP`;
        await appendMemberAudit(id, "historical_membership_returned", who, input.reason, tx);
        return { code: 200, body: { reviewState: "returned", status: m.status, membershipBasis: m.membershipBasis } };
      }
      const allowed = historicalApprovalAllowed(m);
      if (!allowed.ok) return { code: allowed.code === "ALREADY_HISTORICAL" ? 200 : 409, body: allowed.code === "ALREADY_HISTORICAL" ? { reviewState: "approved", status: "approved", membershipBasis: "historical", changed: false } : { error: allowed.message, code: allowed.code } };
      const cnic = normalizedCnic(m.cnic);
      const [dup] = await tx.$queryRaw<Array<{ memberNo: string }>>`SELECT "memberNo" FROM "Member" WHERE id<>${id} AND NOT "isArchived"
        AND (rtrim(btrim("memberNo"),'.')=rtrim(btrim(${m.memberNo}),'.') OR (${cnic} <> '' AND regexp_replace(cnic,'[^0-9]','','g')=${cnic})) LIMIT 1`;
      if (dup) return { code: 409, body: { error: `Another active record (${dup.memberNo}) has the same Member No or CNIC. Review/archive the duplicate first; no changes saved.`, code: "DUPLICATE_MEMBER" } };
      await approveHistoricalInTx(tx, id, who, input, { status: m.status, membershipBasis: m.membershipBasis });
      return { code: 200, body: { reviewState: "approved", status: "approved", membershipBasis: "historical", changed: true } };
    }, { isolationLevel: "Serializable" });
    res.status(result.code).json(result.body);
  } catch (err) { return historicalFailure(res, err); }
});

router.post("/:id/historical-reactivation", requireSuperAdmin, async (req: Request, res: Response) => {
  res.set("Cache-Control","private, no-store");
  const parsed = z.object({
    confirmedHistorical: z.literal(true),
    confirmedStatusCorrection: z.literal(true),
    confirmedLegacyIdentity: z.literal(true).optional(),
    identityReviewReference: z.string().trim().min(5).max(250).optional(),
    historicalReference: z.string().trim().min(5).max(250),
    reason: z.string().trim().min(10).max(500),
    expectedUpdatedAt: z.string().datetime()
  }).strict().safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({error:"Confirm historical receipt/register evidence and the erroneous membership status, provide the reason, and refresh the member revision."});
  const id = String(req.params.id);
  const input = parsed.data;
  if (Boolean(input.confirmedLegacyIdentity) !== Boolean(input.identityReviewReference)) return void res.status(400).json({error:"Confirm the original incomplete identity was corrected using both saved CNIC documents and provide the office identity-review reference."});
  try {
    const who = await adminActor(req);
    if (!who.id || who.role !== "super_admin") return void res.status(403).json({error:"Super Admin access required."});
    const result = await prisma.$transaction(async tx => {
      const [current] = await tx.$queryRaw<Array<{status:string;paymentStatus:string;isArchived:boolean;updatedAt:Date}>>`SELECT status,"paymentStatus","isArchived","updatedAt" FROM "Member" WHERE id=${id} FOR UPDATE`;
      if (!current) return {code:404,error:"Member not found."};
      if (!current.isArchived && current.status==="approved" && current.paymentStatus==="recorded") return {code:200,status:"approved",paymentStatus:"recorded",changed:false};
      if (current.isArchived || !["pending","rejected","deceased"].includes(current.status) || !["pending","submitted"].includes(current.paymentStatus)) return {code:409,error:"This membership or payment status requires a different review action."};
      if (current.updatedAt.getTime()!==new Date(input.expectedUpdatedAt).getTime()) return {code:409,error:"The record changed. Refresh it before confirming recovery."};
      const [ready] = await tx.$queryRaw<Array<{ready:boolean}>>`SELECT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='require_approved_payment_submission' AND p.pronargs=0 AND pg_get_functiondef(p.oid) LIKE '%AEA-068-HISTORICAL-RECOVERY-04%') AS ready`;
      if (!ready?.ready) return {code:503,error:"Historical reactivation database migration is not active. No changes saved."};
      // GOV-03/04/14/15: same canonical member and category; a malformed prior
      // identifier is not a different valid identity. Never relax a conflicting
      // valid CNIC, and require explicit human review of both saved documents.
      const [history] = await tx.$queryRaw<Array<{id:string;legacyIdentity:boolean}>>`SELECT a.id::text AS id, (a."beforeData"->>'cnic' IS DISTINCT FROM m.cnic) AS "legacyIdentity"
        FROM "MemberAuditLog" a JOIN "Member" m ON m.id=a."memberId"
        WHERE m.id=${id} AND a.action='updated' AND a."beforeData"->>'status'='approved' AND a."beforeData"->>'paymentStatus'='recorded'
        AND a."beforeData"->>'memberNo'=m."memberNo" AND a."beforeData"->>'membershipType'=m."membershipType" AND nullif(a."beforeData"->>'approvedAt','') IS NOT NULL
        AND (a."beforeData"->>'cnic'=m.cnic OR (
          ${input.confirmedLegacyIdentity===true} AND length(regexp_replace(coalesce(a."beforeData"->>'cnic',''),'[^0-9]','','g'))<>13
          AND m.cnic ~ '^[0-9]{5}-?[0-9]{7}-?[0-9]$'
          AND length(trim(m."fullName"))>0 AND lower(trim(a."beforeData"->>'fullName'))=lower(trim(m."fullName"))
          AND length(trim(coalesce(m."cnicFrontUrl",'')))>0 AND length(trim(coalesce(m."cnicBackUrl",'')))>0))
        ORDER BY (a."beforeData"->>'cnic'=m.cnic) DESC NULLS LAST,a."createdAt" DESC,a.id DESC LIMIT 1`;
      if (!history) return {code:409,error:"No matching prior Approved/Recorded identity. If the original CNIC was incomplete, verify both saved identity documents and the same original membership/register, then confirm legacy identity correction. A different valid CNIC cannot be overridden."};
      if (history.legacyIdentity) {
        const [finance] = await tx.$queryRaw<Array<{exists:boolean}>>`SELECT EXISTS(SELECT 1 FROM "FinanceTransaction" f WHERE f."memberId"=${id} AND f.category=ANY(${Object.keys(receiptCategories(await currentMembershipFees(tx)))}::text[])) AS "exists"`;
        if (finance?.exists!==false) return {code:409,error:"Linked membership finance evidence requires Finance reconciliation before correcting a legacy identity; no changes saved."};
      }
      const [conflict] = await tx.$queryRaw<Array<{payment:boolean;duplicate:boolean}>>`SELECT EXISTS(SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType"='membership' AND p."sourceRecordId"=m.id AND (p.status IS DISTINCT FROM 'rejected' OR p."financeTransactionId" IS NOT NULL)) AS payment, EXISTS(SELECT 1 FROM "Member" d WHERE d.id<>m.id AND NOT d."isArchived" AND (rtrim(trim(d."memberNo"), '.')=rtrim(trim(m."memberNo"), '.') OR (length(trim(m.cnic))>0 AND d.cnic=m.cnic) OR (length(trim(m.phone))>0 AND d.phone=m.phone AND lower(trim(d."fullName"))=lower(trim(m."fullName"))))) AS duplicate FROM "Member" m WHERE m.id=${id}`;
      if (conflict?.duplicate) return {code:409,error:"A possible duplicate member is still active. Review and archive the test/duplicate record through the authorized workflow before restoring the original."};
      if (conflict?.payment) return {code:409,error:"An active, approved or financially linked submission exists. Finance reconciliation is required; no changes saved."};
      await tx.$executeRaw`INSERT INTO "MemberAuditLog" ("memberId",action,"actorAdminId","actorName","actorRole",reason,"beforeData","afterData") VALUES (${id},'historical_membership_reactivated',${who.id},${who.name},${who.role},${input.reason},${JSON.stringify({status:current.status,paymentStatus:current.paymentStatus})}::jsonb,${JSON.stringify({historicalAuditId:history.id,historicalReference:input.historicalReference,confirmedLegacyIdentity:history.legacyIdentity&&input.confirmedLegacyIdentity===true,identityReviewReference:history.legacyIdentity?input.identityReviewReference:undefined,status:"approved",paymentStatus:"recorded"})}::jsonb)`;
      const changed=await tx.$executeRaw`UPDATE "Member" m SET status='approved',"paymentStatus"='recorded',"approvedAt"=(a."beforeData"->>'approvedAt')::timestamp,"updatedAt"=CURRENT_TIMESTAMP FROM "MemberAuditLog" a WHERE m.id=${id} AND a.id::text=${history.id} AND a."memberId"=m.id`;
      if (changed!==1) throw new Error("HISTORICAL_REACTIVATION_STALE");
      await appendMemberAudit(id,"historical_payment_recorded",who,input.historicalReference,tx);
      await appendMemberAudit(id,"status_approved",who,"Historical membership reactivated; original approval date preserved. No new receipt or revenue.",tx);
      return {code:200,status:"approved",paymentStatus:"recorded",changed:true};
    }, {isolationLevel:"Serializable"});
    if (result.code!==200) return void res.status(result.code).json({error:result.error});
    res.json({status:result.status,paymentStatus:result.paymentStatus,changed:result.changed});
  } catch (err:any) {
    if (err.code==="P2034" || (err.code==="P2010" && err.meta?.code==="40001") || String(err.message).includes("HISTORICAL_REACTIVATION_STALE")) return void res.status(409).json({error:"Concurrent change detected. Refresh and review the current record; no changes saved."});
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

// GOV-03/04/09/14: explicit ordinary application resubmission; never approve a fee.
router.post("/:id/resubmit", requireMember, async (req: Request, res: Response) => {
  res.set("Cache-Control","private, no-store");
  const input = z.object({reason:z.string().trim().min(10).max(500),expectedUpdatedAt:z.string().datetime()}).strict().safeParse(req.body);
  if (!input.success) return void res.status(400).json({error:"Enter what was corrected and refresh the original application before resubmitting."});
  const id=String(req.params.id);
  const user=(req as any).user;
  if (!["applicant","member","super_admin"].includes(user.role)) return void res.status(403).json({error:"Access denied."});
  try {
    const admin=user.role==="super_admin" ? await adminActor(req) : null;
    const result=await prisma.$transaction(async tx=>{
      const [member]=await tx.$queryRaw<Array<{id:string;authUserId:string|null;email:string;fullName:string;memberNo:string;status:string;paymentStatus:string;paymentProofUrl:string|null;isArchived:boolean;updatedAt:Date}>>`SELECT id,"authUserId",email,"fullName","memberNo",status,"paymentStatus","paymentProofUrl","isArchived","updatedAt" FROM "Member" WHERE id=${id} FOR UPDATE`;
      if(!member || member.isArchived || (user.role==="applicant" && member.authUserId!==user.id) || (user.role==="member" && member.id!==user.id) || (user.role==="super_admin" && (!admin?.id || admin.role!=="super_admin"))) return {code:404,error:"Application not available for resubmission."};
      if(!["pending","rejected"].includes(member.status)) return {code:409,error:"Only Pending or Rejected applications can be resubmitted. Contact the office for other membership states."};
      const [historical]=await tx.$queryRaw<Array<{exists:boolean}>>`SELECT EXISTS(SELECT 1 FROM "MemberAuditLog" a WHERE a."memberId"=${id} AND ((a."beforeData"->>'status'='approved' AND a."beforeData"->>'paymentStatus'='recorded') OR (a."afterData"->>'status'='approved' AND a."afterData"->>'paymentStatus'='recorded') OR a.action='historical_payment_recorded')) AS "exists"`;
      if(historical?.exists || member.paymentStatus==="recorded") return {code:409,error:"This is a historical paid membership. Ask Super Admin to use Historical Reactivation; no new payment or resubmission is needed."};
      if(member.updatedAt.getTime()!==new Date(input.data.expectedUpdatedAt).getTime()) return {code:409,error:"The application changed. Refresh before resubmitting."};
      const payments=await tx.$queryRaw<Array<{id:string;status:string;financeTransactionId:string|null;cashBookNo:string|null;proofUrl:string|null}>>`SELECT id,status,"financeTransactionId","cashBookNo","proofUrl" FROM "PaymentSubmission" WHERE "sourceType"='membership' AND "sourceRecordId"=${id} ORDER BY id FOR UPDATE`;
      if(payments.length===0 && member.paymentStatus==="pending" && !member.paymentProofUrl) {
        if(member.status==="pending") return {code:200,changed:false,memberNo:member.memberNo,email:member.email};
        const who=admin || {id:null,name:member.fullName,role:String(user.role)};
        await tx.member.update({where:{id},data:{status:"pending",rejectionReason:null}});
        if(member.authUserId) await tx.formDraft.updateMany({where:{authUserId:member.authUserId,formType:"membership"},data:{status:"submitted",paymentStatus:"pending",submittedAt:new Date()}});
        await appendMemberAudit(id,"application_resubmitted_for_review",who,input.data.reason,tx);
        return {code:200,changed:true,memberNo:member.memberNo,email:member.email};
      }
      if(payments.length!==1) return {code:409,error:"The payment history requires office review. No payment or duplicate submission was created."};
      const payment=payments[0];
      const cleared=["received","verified"].includes(member.paymentStatus) && payment.status==="approved";
      if(!cleared && (!["pending","submitted","rejected"].includes(member.paymentStatus) || !["pending","rejected"].includes(payment.status) || payment.financeTransactionId || payment.cashBookNo || !payment.proofUrl || payment.proofUrl!==member.paymentProofUrl)) return {code:409,error:"Finance must reconcile the existing payment evidence before resubmission. No financial record was changed."};
      if(member.status==="pending" && (cleared || (payment.status==="pending" && ["pending","submitted"].includes(member.paymentStatus)))) return {code:200,changed:false,memberNo:member.memberNo,email:member.email};
      const who=admin || {id:null,name:member.fullName,role:String(user.role)};
      if(!cleared && payment.status==="rejected") {
        await tx.$executeRaw`INSERT INTO "PaymentSubmissionAuditLog" ("submissionId",action,"actorAdminId","actorName","actorRole","beforeData","afterData") SELECT id,'resubmitted_for_review',${who.id},${who.name},${who.role},to_jsonb(p),${JSON.stringify({status:"pending",reason:input.data.reason})}::jsonb FROM "PaymentSubmission" p WHERE id=${payment.id}`;
        const count=await tx.$executeRaw`UPDATE "PaymentSubmission" SET status='pending',"reviewedByAdminId"=NULL,"reviewedByName"=NULL,"reviewedByRole"=NULL,"reviewedAt"=NULL,"reviewNote"=NULL,"updatedAt"=CURRENT_TIMESTAMP WHERE id=${payment.id} AND status='rejected' AND "financeTransactionId" IS NULL AND "cashBookNo" IS NULL`;
        if(count!==1)throw new Error("RESUBMISSION_STALE");
      }
      const resultingPayment=cleared ? member.paymentStatus : "submitted";
      await tx.member.update({where:{id},data:{status:"pending",paymentStatus:resultingPayment,rejectionReason:null}});
      if(member.authUserId) await tx.formDraft.updateMany({where:{authUserId:member.authUserId,formType:"membership"},data:{status:"submitted",paymentStatus:resultingPayment,submittedAt:new Date()}});
      await appendMemberAudit(id,"application_resubmitted_for_review",who,input.data.reason,tx);
      return {code:200,changed:true,memberNo:member.memberNo,email:member.email};
    },{isolationLevel:"Serializable"});
    if(result.code!==200) return void res.status(result.code).json({error:result.error});
    let notification:"not_sent"|"smtp_accepted"|"already_pending"=result.changed?"not_sent":"already_pending";
    if(result.changed&&result.email) {
      const sent=await Promise.allSettled([
        sendEmail(result.email,"Membership application resubmitted",emailFrame("Application received for review","<p>Your corrected application has been received for fresh administrative review. This is not membership or payment approval. Your existing membership number and documents are retained.</p>")),
        sendEmail(MASTER_EMAIL,"ACTION REQUIRED · Membership application resubmitted",emailFrame("Application received for review","<p>A corrected membership application has been returned to the administrative review queue. Review the original member record and payment evidence.</p>"))
      ]);
      if(sent[0].status==="fulfilled"&&sent[0].value.sent) notification="smtp_accepted";
    }
    res.json({status:"pending",memberNo:result.memberNo,changed:result.changed,notification,message:"Application received for review. This is not approval or a new payment."});
  } catch(err:any) {
    if(err.code==="P2034" || err.message==="RESUBMISSION_STALE") return void res.status(409).json({error:"Concurrent change detected. Refresh before retrying; no changes saved."});
    return memberWriteFailure(res,err,"MEMBER_UPDATE_FAILED");
  }
});


export default router;
