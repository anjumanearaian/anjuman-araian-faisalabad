import {feeStatementPdf} from "../lib/matrimonialPdf";
import {account,closureAllowed,validAmount,validFee,caseFeeChangeError} from "../lib/matrimonialAccount";
import {outcomes,steps,validReview,requirements} from "../lib/caseReview";
import {legalReviewStates,legalReviewAllowed} from "../lib/legalServiceReview";
import {isAdultCandidateAge,matrimonialQuote} from "../lib/matrimonialBaselinePolicy";
import {financeReviewRecipient} from "../lib/financeReviewRecipient";
import {recordedAdultSelfConsent,openForMatching,openPair,adultMatchReviewAllowed,adultPairReviewAllowed,fieldReleaseAllowed} from "../lib/matrimonialConsentGate";
import {readMatrimonialRates} from "../lib/matrimonialFeePolicy";
import {advanceFeeBlocksReview,mandatoryFeeOutstanding,MANDATORY_FEE_MESSAGE,feeBlocksApproval,contactHeldForFee,CONTACT_FEE_MESSAGE} from "../lib/advanceFeeControl";
import {AFFIDAVIT_VERSION,AFFIDAVIT_RELATIONS} from "../lib/matrimonialAffidavit";
import {CLOSING_NOTICE_VERSION,CandidateConsentSchema,GuardianSchema,OutcomeReportSchema,SERVER_OWNED_PROFILE_KEYS,isGuardianRelation,relationName} from "../lib/matrimonialGuardian";
import {LISTING_NOTICE_VERSIONS,basicCard,publicCardUrl,publicListAllowed,publicShareAllowed} from "../lib/matrimonialCard";
import {APPROVAL_ACTION,noApprovalFor,openedWithoutApproval,readApprovalRule,sameIdentity} from "../lib/matrimonialApproval";
import {stampImage,stampKindFor} from "../lib/watermark";
import {alertLegalRequest,alertNewProfile,alertShareReady,readAlertRecipients,writeAlertRecipients,shareText,waTo} from "../lib/matrimonialAlerts";
import {countMarriages} from "../lib/matrimonialMarriages";
import {whatIsCommon,requirementsMet} from "../lib/matrimonialCommon";
import {biodataDetails} from "../lib/matrimonialBiodata";
import {PHOTO_URL,FocusSchema,readFocus,GallerySchema,mergeGallery,readGallery,releasableGallery,releasablePhotos} from "../lib/matrimonialGallery";
import {LegalRequestSchema,type LegalTopic} from "../lib/matrimonialLegalRequest";
import {VISIBILITY_ACTIONS,CONCERN_CATEGORIES,CONCERN_STATES,REFERENCE_OUTCOMES,concernTransitionAllowed} from "../lib/matrimonialSafeguards";
import {verificationRegistry,saveVerificationLabel,assignVerificationLabel} from "../lib/verificationRegistry";
import {legalDirectory,updateLegalDirectory} from "../lib/legalDirectory";
import {buildOfficePacketRows} from "../lib/officePacketRows";
import {officeSheet,officePdfHtml} from "../lib/officePdfHtml";
import {renderOfficeUnicodePdf,pdfRendererReady} from "../lib/officeUnicodePdf";
import {renderOfficeUnicodeDocx} from "../lib/officeUnicodeDocx";
import {buildCaseMinutesRows,cleanMinuteText,minuteChannels} from "../lib/caseReviewMinutes";
import {verificationChangeError,sameCandidateRevision,storedApprovalBlockers} from "../lib/matrimonialReleaseGuards";
import type {Prisma} from "@prisma/client";
import {randomUUID,createHash} from "node:crypto";
import {binding,ready,summarize,validChange,EventRow} from "../lib/familyIntro";
import { Router, Request, Response, NextFunction } from "express";
import multer from "multer";
import { z } from "zod";

import prisma from "../lib/prisma";
import { requireMatrimonialAdmin, requireMember, hasCurrentRole, requireFinanceAdmin } from "../middleware/auth";
import {officeExportSessionValid,officeExportSnapshotValid} from "../lib/officeExportGuard";
import { validate } from "../middleware/validate";
import { MASTER_EMAIL, emailFrame, sendEmail } from "../lib/email";
import { matrimonialCompatibility, matrimonialProfileCompleteness } from "../lib/matrimonialCompatibility";

const router = Router();
// GOV-09: confidential route responses and authorization failures are not cacheable.
router.use((_req,res,next)=>{res.set({"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"});next();});
const PRIVATE_FILE_PREFIX = "/api/matrimonial/private-file/";
const MATRIMONIAL_ADMIN_ROLES = new Set(["admin", "super_admin", "welfare_manager", "matrimonial_manager"]);
const FINANCE_ROLES = new Set(["admin", "super_admin", "finance_secretary", "assistant_finance_secretary"]);

const privateUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.mimetype);
    if (!allowed) { cb(new Error("Only JPG, PNG, WebP and PDF files are allowed.")); return; }
    cb(null, true);
  },
});

function validSignature(file: Express.Multer.File) {
  const b = file.buffer;
  if (!b?.length) return false;
  if (file.mimetype === "image/jpeg") return b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (file.mimetype === "image/png") return b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  if (file.mimetype === "image/webp") return b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";
  if (file.mimetype === "application/pdf") return b.length >= 5 && b.toString("ascii", 0, 5) === "%PDF-";
  return false;
}

const urlOrPrivate = z.string().refine(
  (val) => !val || val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/uploads/") || val.startsWith("/api/files/") || val.startsWith(PRIVATE_FILE_PREFIX),
  { message: "Must be a valid stored file URL" },
).nullable().optional();

const JsonObject = z.record(z.string(), z.unknown()).optional().default({});
// GOV-03/09: reject a bare Other on new submissions or changed office fields.
function unspecifiedOther(body:any,existing?:any){
 return ["country","education","profession","employmentType","residenceStatus"].find(k=>typeof body[k]==="string"&&/^(other|others|other\s*\/\s*add new)$/i.test(body[k].trim())&&body[k]!==existing?.[k]);
}
const MatrimonialSchema = z.object({
  profileId: z.string().uuid().optional(), name: z.string().trim().min(2).max(100), gender: z.enum(["male", "female"]), age: z.string().trim().refine(isAdultCandidateAge, "Candidate must be an adult aged 18 or above"), city: z.string().trim().min(1).max(100),
  country: z.string().trim().min(2).max(100).optional().default("Pakistan"), province: z.string().max(100).optional(), dateOfBirth: z.string().max(30).optional(), heightCm: z.number().int().min(120).max(230).nullable().optional(),
  maritalStatus: z.string().max(80).optional(), nationality: z.string().max(100).optional(), residenceStatus: z.string().max(120).optional(), employmentType: z.string().max(120).optional(), employerType: z.string().max(120).optional(), incomeBand: z.string().max(120).optional(), currency: z.string().max(12).optional().default("PKR"),
  education: z.string().trim().min(2).max(150), profession: z.string().trim().min(2).max(150), familyBackground: z.string().max(3000).optional(), requirements: z.string().max(3000).optional(), contact: z.string().regex(/^\+?[0-9\s\-]{10,20}$/, "Invalid contact number"),
  photoUrl: urlOrPrivate, additionalPhotos: z.array(z.string()).max(12).optional(), paymentProofUrl: urlOrPrivate, packageId: z.string().optional(), relationToCandidate: z.string().max(100).optional().transform(v => relationName(v) ?? v),
  profileData: JsonObject, preferenceData: JsonObject, privacyData: JsonObject, candidateConsent: z.boolean().optional().default(false), applicationSource: z.enum(["self_service", "guardian_service", "admin_manual"]).optional(),
  legalAssistanceRequested: z.boolean().optional(), gallery: GallerySchema.optional(),
  paymentSenderName: z.string().max(180).optional(), paymentMethod: z.string().max(80).optional(), paymentReference: z.string().max(180).optional(),
});
const AdminCreateSchema = MatrimonialSchema.omit({ profileId: true }).extend({
  approvedMemberNo: z.string().trim().max(100).optional(),
  /** Who told the office that the adult candidate agrees. The server writes the record. */ officeConsent: z.object({ told: z.enum(["candidate", "family"]) }).strict().optional(),
  status: z.enum(["pending", "approved", "rejected"]).optional().default("pending"), paymentStatus: z.enum(["pending", "submitted", "received", "verified", "rejected", "partial"]).optional().default("pending"), showOnPortal: z.boolean().optional().default(false), isFeatured: z.boolean().optional().default(false), adminNote: z.string().max(1500).optional(), verificationStatus: z.string().max(80).optional(),
});
const MatchRequestSchema = z.object({ requesterProfileId: z.string().uuid(), targetProfileId: z.string().uuid().optional(), targetProfileCode: z.string().regex(/^AAF-MAT-[0-9A-F]{8}$/).optional(), requesterMessage: z.string().max(1000).optional() }).refine(v => Boolean(v.targetProfileId) !== Boolean(v.targetProfileCode), { message: "Choose one profile." });
const INTEREST_LIMIT_PER_DAY = 10;

const profileCode = (id: string) => `AAF-MAT-${String(id).replace(/-/g, "").slice(0, 8).toUpperCase()}`;
const paymentCleared = (status?: string | null) => ["received", "verified"].includes(String(status || "").toLowerCase());
const cleanText = (v: unknown) => String(v ?? "").trim();
const parsePhotos = (value: any): string[] => { if (Array.isArray(value)) return value.filter(Boolean); if (!value) return []; try { const x = JSON.parse(String(value)); return Array.isArray(x) ? x.filter(Boolean) : []; } catch { return []; } };
const jsonValue = (value: any) => value && typeof value === "object" && !Array.isArray(value) ? value : {};

function fullProfile(p: any) { return { ...p, profileCode: profileCode(p.id), additionalPhotos: parsePhotos(p.additionalPhotos), profileData: jsonValue(p.profileData), preferenceData: jsonValue(p.preferenceData), privacyData: jsonValue(p.privacyData) }; }
const weightOf=(d:any)=>{const n=Number(d?.weightKg);return Number.isInteger(n)&&n>=30&&n<=250?n:undefined;};
function anonymizedProfile(p: any) {
  const privacy = jsonValue(p.privacyData), profile = jsonValue(p.profileData);
  return { id:p.id, profileCode:profileCode(p.id), gender:p.gender, age:p.age, country:p.country||"Pakistan", province:p.province||undefined, city:privacy.broadLocation===false?undefined:p.city, education:p.education, profession:p.profession, maritalStatus:p.maritalStatus||profile.maritalStatus||undefined, heightCm:privacy.showHeight===false?undefined:(p.heightCm||profile.heightCm||undefined), weightKg:privacy.showHeight===false?undefined:weightOf(profile), residenceStatus:p.residenceStatus||profile.residenceStatus||undefined, isFeatured:Boolean(p.isFeatured), verificationStatus:p.status==="approved"?p.verificationStatus||"unverified":"unverified", profileCompleteness:Number(p.profileCompleteness||0), createdAt:p.createdAt };
}
function expandedProfile(p: any, opts: { photo?: boolean; contact?: boolean; references?: boolean; details?: boolean } = {}) {
  const privacy = jsonValue(p.privacyData);
  return { ...anonymizedProfile(p), name:p.name, familyBackground:p.familyBackground, profileData:{familySetup:jsonValue(p.profileData).familySetup}, relationToCandidate:p.relationToCandidate, references:opts.references&&privacy.shareReferences===true?(Array.isArray(jsonValue(p.profileData).references)?jsonValue(p.profileData).references:[]).slice(0,8).map((r:any)=>({name:cleanText(r?.name),phone:cleanText(r?.phone),profession:cleanText(r?.profession),city:cleanText(r?.city)})).filter((r:any)=>r.name&&r.phone):undefined, photoUrl:opts.photo&&PHOTO_CHOICES.includes(privacy.photoVisibility)?p.photoUrl:undefined, additionalPhotos:undefined, gallery:opts.photo&&PHOTO_CHOICES.includes(privacy.photoVisibility)?releasableGallery(p):undefined,details:opts.details?biodataDetails(p):undefined,photoFocus:opts.photo?readFocus(p.profileData):undefined, contact:opts.contact&&privacy.contactVisibility==="mutual_interest"?p.contact:undefined };
}
function clientIp(req: Request) { const x=req.headers["x-forwarded-for"]; if(Array.isArray(x)) return x[0]?.split(",")[0]?.trim()||req.ip||null; if(typeof x==="string") return x.split(",")[0]?.trim()||req.ip||null; return req.ip||null; }
function appOrigin(req: Request) { const configured=cleanText(process.env.PUBLIC_SITE_URL||process.env.SITE_URL).replace(/\/$/,""); if(configured)return configured; const proto=cleanText(req.headers["x-forwarded-proto"]||req.protocol||"https").split(",")[0]; const host=cleanText(req.headers["x-forwarded-host"]||req.get("host")); return host?`${proto}://${host}`:""; }
async function audit(req: Request, action: string, profileId?: string|null, requestId?: string|null, details?: any, tx:Prisma.TransactionClient=prisma) { const user=(req as any).user||{}, payload=details===undefined?null:JSON.stringify(details); await tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" ("profileId","requestId","action","actorId","actorName","actorRole","ipAddress","userAgent","details") VALUES (${profileId||null},${requestId||null},${action},${user.id||null},${user.email||user.username||null},${user.role||"public"},${clientIp(req)},${req.get("user-agent")||null},${payload}::jsonb)`; }
async function rawProfile(id: string, tx:Prisma.TransactionClient=prisma, lock=false) { const rows=lock?await tx.$queryRaw<any[]>`SELECT * FROM "Matrimonial" WHERE "id"=${id} FOR UPDATE`:await tx.$queryRaw<any[]>`SELECT * FROM "Matrimonial" WHERE "id"=${id} LIMIT 1`; return rows[0]?fullProfile(rows[0]):null; }
async function rawProfilesByUser(id: string) { const rows=await prisma.$queryRaw<any[]>`SELECT * FROM "Matrimonial" WHERE "authUserId"=${id} AND "isActive"=true ORDER BY "createdAt" DESC`; return rows.map(fullProfile); }
async function authEmail(authUserId?: string|null) { if(!authUserId)return ""; const user=await prisma.authUser.findUnique({where:{id:authUserId},select:{email:true}}).catch(()=>null); return cleanText(user?.email); }

async function writeExtendedProfile(id: string, body: any, req: Request, admin=false, tx:Prisma.TransactionClient=prisma, existingOfficeEdit=false,familyConsent:Record<string,unknown>|null=null) {
  const profileJson=JSON.stringify(jsonValue(body.profileData)), preferenceJson=JSON.stringify(jsonValue(body.preferenceData));
  const legalRequest=typeof body.legalAssistanceRequested==="boolean"?body.legalAssistanceRequested:null;
  const privacyJson=JSON.stringify({profileVisibility:"matches_only",photoVisibility:"admin_only",contactVisibility:"admin_only",broadLocation:false,showHeight:false,...jsonValue(body.privacyData)});
  const user=(req as any).user||{};
  await tx.$executeRaw`UPDATE "Matrimonial" SET "country"=${body.country||"Pakistan"},"province"=${body.province||null},"dateOfBirth"=${body.dateOfBirth||null},"heightCm"=${body.heightCm??null},"maritalStatus"=${body.maritalStatus||null},"nationality"=${body.nationality||null},"residenceStatus"=${body.residenceStatus||null},"employmentType"=${body.employmentType||null},"employerType"=${body.employerType||null},"incomeBand"=${body.incomeBand||null},"currency"=${body.currency||"PKR"},"profileData"=(${profileJson}::jsonb - 'references' - 'referenceHistory' - 'legalAssistanceRequested' - 'familyConsent' - 'officeConsent' - 'outcomeReport' - 'closure' - 'gallery' - 'noApproval') || jsonb_strip_nulls(jsonb_build_object('references', "profileData"->'references', 'referenceHistory', "profileData"->'referenceHistory', 'outcomeReport', "profileData"->'outcomeReport', 'closure', "profileData"->'closure', 'gallery', "profileData"->'gallery', 'noApproval', "profileData"->'noApproval', 'familyConsent', CASE WHEN ${existingOfficeEdit} THEN "profileData"->'familyConsent' ELSE ${JSON.stringify(familyConsent)}::jsonb END, 'officeConsent', CASE WHEN ${existingOfficeEdit} THEN "profileData"->'officeConsent' END)) || CASE WHEN ${legalRequest}::boolean IS NULL THEN jsonb_strip_nulls(jsonb_build_object('legalAssistanceRequested', "profileData"->'legalAssistanceRequested')) ELSE jsonb_build_object('legalAssistanceRequested', ${legalRequest}::boolean) END,"preferenceData"=${preferenceJson}::jsonb,"privacyData"=${privacyJson}::jsonb,"candidateConsent"=CASE WHEN ${existingOfficeEdit} AND "applicationSource"='guardian_service' THEN "candidateConsent" WHEN ${existingOfficeEdit} AND "applicationSource"='self_service' THEN false ELSE ${Boolean(body.candidateConsent)} END,"candidateConsentAt"=CASE WHEN ${existingOfficeEdit} AND "applicationSource"='guardian_service' THEN "candidateConsentAt" WHEN ${existingOfficeEdit} AND "applicationSource"='self_service' THEN NULL WHEN ${Boolean(body.candidateConsent)} THEN COALESCE("candidateConsentAt",CURRENT_TIMESTAMP) ELSE NULL END,"applicationSource"=CASE WHEN ${existingOfficeEdit} THEN "applicationSource" ELSE ${admin?"admin_manual":body.applicationSource||(body.relationToCandidate&&body.relationToCandidate!=="Self"?"guardian_service":"self_service")} END,"sourceAdminId"=CASE WHEN ${existingOfficeEdit} THEN "sourceAdminId" ELSE ${admin?user.id||null:null} END,"sourceAdminName"=CASE WHEN ${existingOfficeEdit} THEN "sourceAdminName" ELSE ${admin?user.username||user.email||null:null} END,"profileCompleteness"=${matrimonialProfileCompleteness(body)},"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=${id}`;
  if(legalRequest!==null)await audit(req,"legal_assistance_intake_preference",id,null,{requested:legalRequest,noticeVersion:"2026-12-14-v1",disclosureAuthorized:false},tx);
}
async function linkedMemberForUser(user:any){if(!user?.id)return null;return prisma.member.findFirst({where:{OR:[{authUserId:user.id},...(user.email?[{email:{equals:user.email,mode:"insensitive" as const}}]:[])],status:"approved"}});}

// A member who signs in with the member password is stored under the linked account, the same one that owns the file.
const accountOf=async(user:any):Promise<string>=>user?.role==="member"?(await prisma.member.findUnique({where:{id:user.id},select:{authUserId:true}}))?.authUserId||user.id:user?.id;
router.post("/private-upload", requireMember, privateUpload.single("file"), async(req:Request,res:Response,next:NextFunction)=>{try{if(!req.file)return void res.status(400).json({error:"No file uploaded"});if(!validSignature(req.file))return void res.status(400).json({error:"Uploaded file content does not match its declared type."});const category=String(req.body?.category||"matrimonial-document").slice(0,40);if(!category.startsWith("matrimonial-"))return void res.status(400).json({error:"Invalid private matrimonial file category."});const stored=await prisma.storedFile.create({data:{originalName:req.file.originalname,mimeType:req.file.mimetype,size:req.file.size,category,data:req.file.buffer}});(req as any).user={...(req as any).user,id:await accountOf((req as any).user)};await audit(req,"private_file_uploaded",null,null,{fileId:stored.id,category,size:stored.size});res.status(201).json({url:`${PRIVATE_FILE_PREFIX}${stored.id}`});}catch(err){next(err);}});
// The person who uploaded a photo can look at it, also before the form is sent.
const uploadedBy=async(userId:string,fileId:string)=>(await prisma.$queryRaw<any[]>`SELECT 1 AS ok FROM "MatrimonialAuditLog" WHERE action='private_file_uploaded' AND "actorId"=${userId} AND details->>'fileId'=${fileId} LIMIT 1`).length>0;
// Photos open together, when both families allow it. A family allows it for every family it approves ("mutual_interest"),
// or decides for each family ("ask_each"). Either side can close the photos for one family again. The decision is a dated event.
export const PHOTO_CHOICES=["mutual_interest","ask_each"];
async function photoEvents(requestId:string,db:Prisma.TransactionClient=prisma){
  const rows=await db.$queryRaw<{actorId:string;action:string}[]>`SELECT DISTINCT ON ("actorId") "actorId",action FROM "FamilyIntroEvent" WHERE "requestId"=${requestId} AND action IN ('photoOn','photoOff') ORDER BY "actorId",id DESC`;
  return new Map(rows.map(r=>[r.actorId,r.action]));
}
const photoYes=(p:any,events:Map<string,string>)=>{const said=events.get(p.authUserId),rule=p.privacyData?.photoVisibility;return said!=="photoOff"&&(rule==="mutual_interest"||(rule==="ask_each"&&said==="photoOn"));};
async function photosAgreed(requestId:string,a:any,b:any,db:Prisma.TransactionClient=prisma){
  if(!adultPairReviewAllowed(a,b)||a.privacyData?.privateIntro||b.privacyData?.privateIntro)return false;
  const events=await photoEvents(requestId,db);return photoYes(a,events)&&photoYes(b,events);
}
// One rule for every introduction photo: accepted request, photo access released, and the same pair consent used elsewhere.
async function photoReleasedTo(userId:string,url:string):Promise<boolean>{
  const rows=await prisma.$queryRaw<any[]>`SELECT mr.id,mr."requesterProfileId",mr."targetProfileId",mine.id AS "mineId",other.id AS "otherId" FROM "Matrimonial" other JOIN "MatrimonialMatchRequest" mr ON other.id IN (mr."requesterProfileId",mr."targetProfileId") JOIN "Matrimonial" mine ON mine.id IN (mr."requesterProfileId",mr."targetProfileId") AND mine.id<>other.id WHERE (other."photoUrl"=${url} OR other."profileData"->'gallery' @> ${JSON.stringify([{url}])}::jsonb) AND mine."authUserId"=${userId} AND mr.status='accepted' AND mr."photoAccessStatus"='released' LIMIT 20`;
  for(const r of rows){
    const mine=await rawProfile(r.mineId),other=await rawProfile(r.otherId);
    if(mine&&other&&releasablePhotos(other).includes(url)&&await photosAgreed(r.id,mine,other))return true;
  }
  return false;
}
router.get("/private-file/:id", requireMember, async(req:Request,res:Response,next:NextFunction)=>{try{const user=(req as any).user||{},id=String(req.params.id),file=await prisma.storedFile.findUnique({where:{id}});if(!file||!String(file.category).startsWith("matrimonial-"))return void res.status(404).json({error:"Private file not found"});const url=`${PRIVATE_FILE_PREFIX}${id}`,role=String(user.role||"");let allowed=MATRIMONIAL_ADMIN_ROLES.has(role)||(file.category==="matrimonial-payment-proof"&&FINANCE_ROLES.has(role));if(!allowed&&user.id){const owned=await prisma.$queryRaw<any[]>`SELECT "id" FROM "Matrimonial" WHERE "authUserId"=${user.id} AND ("photoUrl"=${url} OR "paymentProofUrl"=${url} OR COALESCE("additionalPhotos",'') LIKE ${`%${url}%`} OR "profileData"->'gallery' @> ${JSON.stringify([{url}])}::jsonb OR "profileData"->>'cnicFrontUrl'=${url} OR "profileData"->>'cnicBackUrl'=${url} OR "profileData"->>'cvUrl'=${url}) LIMIT 1`;allowed=owned.length>0;}if(!allowed&&user.id&&["matrimonial-photo","matrimonial-cv"].includes(file.category)){const who=await accountOf(user);allowed=await uploadedBy(who,id)||(file.category==="matrimonial-photo"&&await photoReleasedTo(who,url));}if(!allowed)return void res.status(403).json({error:"This private matrimonial file is not available to your account."});const served=await stampImage(Buffer.from(file.data),file.mimeType,stampKindFor(file.category)||"document");res.setHeader("Content-Type",served.mimeType);res.setHeader("Content-Length",String(served.data.length));res.setHeader("Cache-Control","private, no-store");res.setHeader("X-Robots-Tag","noindex, noarchive, nosnippet");res.setHeader("Content-Disposition",`inline; filename="${file.originalName.replace(/[\"\r\n]/g,"")}"`);res.send(served.data);}catch(err){next(err);}});
function normalized(value: any) {
  return String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function preferenceHit(requirements: any, value: any) {
  const req = normalized(requirements);
  const target = normalized(value);
  if (!req || !target) return false;
  if (req.includes(target)) return true;
  const tokens = target.split(" ").filter((v) => v.length >= 2);
  return tokens.some((v) => req.includes(v));
}

function compatibilityScore(own: any, target: any) {
  if (!own || !target) return null;
  if (normalized(own.gender) === normalized(target.gender)) return 0;
  let score = 25;
  if (normalized(own.city) && normalized(own.city) === normalized(target.city)) score += 5;
  if (preferenceHit(own.requirements, target.city)) score += 10;
  if (preferenceHit(own.requirements, target.education)) score += 10;
  if (preferenceHit(own.requirements, target.profession)) score += 15;
  if (preferenceHit(target.requirements, own.city)) score += 10;
  if (preferenceHit(target.requirements, own.education)) score += 10;
  if (preferenceHit(target.requirements, own.profession)) score += 15;
  return Math.max(0, Math.min(100, score));
}

// Member-password JWTs contain a Member ID. Candidate ownership uses AuthUser IDs.
async function candidateAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    if (user.role === "applicant") return next();
    if (user.role === "member") {
      const [member] = await prisma.$queryRaw<{ authUserId: string | null }[]>`
        SELECT "authUserId" FROM "Member"
        WHERE id = ${user.id} AND status = 'approved' AND NOT "isArchived"
      `;
      if (member?.authUserId) {
        (req as any).user = { ...user, id: member.authUserId };
        return next();
      }
    }
    res.status(403).json({ error: "A linked candidate account is required." });
  } catch (error) { next(error); }
}

// GOV-03/06/09. Use the same authenticated handler for Vercel and Express.
// Never infer an account link from a matching name or email.
router.get("/published", requireMember, async (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const user = (req as any).user;
    if (!["member", "applicant"].includes(user.role)) return void res.status(403).json({ error: "Approved membership required." });
    const member = await prisma.member.findFirst({
      where: { status: "approved", ...(user.role === "member" ? { id: user.id } : { authUserId: user.id }) },
      select: { id: true, memberNo: true, authUserId: true },
    });
    if (!member) return void res.status(403).json({ error: "Approved membership required." });
    const [active] = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Member" WHERE id = ${member.id} AND NOT "isArchived"
    `;
    if (!active) return void res.status(403).json({ error: "Approved membership required." });

    const page = Math.max(1, parseInt(String(req.query.page), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit), 10) || 20));
    const account = member.authUserId;
    type Candidate = Pick<import("@prisma/client").Matrimonial,
      "id" | "gender" | "city" | "requirements" | "education" | "profession">;
    const own = account ? await prisma.$queryRaw<Candidate[]>`
      SELECT id, gender, city, requirements, education, profession FROM "Matrimonial"
      WHERE "authUserId" = ${account} AND status IN ('approved','pending') AND "isActive" AND "showOnPortal"
        AND "candidateConsent" AND "candidateConsentAt" IS NOT NULL AND (("relationToCandidate"='Self' AND "applicationSource"='self_service') OR ("relationToCandidate"<>'Self' AND "applicationSource"='guardian_service' AND COALESCE("profileData"#>>'{officeConsent,agreed}','')<>'false' AND ("profileData"#>>'{familyConsent,agreed}'='true' OR "profileData"#>>'{officeConsent,agreed}'='true')) OR ("applicationSource"='admin_manual' AND "profileData"#>>'{officeConsent,agreed}'='true')) AND "age" ~ '^(1[89]|[2-9][0-9]|10[0-9]|110)$' AND COALESCE("verificationStatus",'unverified') NOT IN ('rejected','unable_to_verify')
      LIMIT 2
    ` : [];
    const requester = own.length === 1 ? own[0] : null;
    const rows = requester ? await prisma.$queryRaw<(Candidate & {
      age: string; isFeatured: boolean; createdAt: Date; total: number
    })[]>`
      SELECT id, gender, age, education, profession, requirements, "isFeatured", "createdAt",
        CASE WHEN "privacyData"->>'broadLocation' = 'false' THEN '' ELSE city END AS city,
        count(*) OVER ()::int AS total
      FROM "Matrimonial"
      WHERE "authUserId" IS DISTINCT FROM ${account} AND gender <> ${requester.gender}
        AND status IN ('approved','pending') AND "isActive" AND "showOnPortal" AND "candidateConsent"
        AND "candidateConsentAt" IS NOT NULL AND (("relationToCandidate"='Self' AND "applicationSource"='self_service') OR ("relationToCandidate"<>'Self' AND "applicationSource"='guardian_service' AND COALESCE("profileData"#>>'{officeConsent,agreed}','')<>'false' AND ("profileData"#>>'{familyConsent,agreed}'='true' OR "profileData"#>>'{officeConsent,agreed}'='true')) OR ("applicationSource"='admin_manual' AND "profileData"#>>'{officeConsent,agreed}'='true')) AND "age" ~ '^(1[89]|[2-9][0-9]|10[0-9]|110)$' AND COALESCE("verificationStatus",'unverified') NOT IN ('rejected','unable_to_verify') AND "authUserId" IS NOT NULL
      ORDER BY "isFeatured" DESC, "createdAt" DESC, id
      LIMIT ${limit} OFFSET ${(page - 1) * limit}
    ` : [];
    const total = rows[0]?.total ?? 0;
    res.json({
      profiles: rows.map(row => ({
        id: row.id, profileCode: profileCode(row.id), age: row.age, gender: row.gender,
        city: row.city, education: row.education, profession: row.profession, isFeatured: row.isFeatured,
        createdAt: row.createdAt, matchScore: compatibilityScore(requester, row),
      })),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
      viewer: { memberNo: member.memberNo, hasApprovedMatrimonialProfile: !!own.length,
        requesterProfileId: requester?.id ?? null, multipleProfiles: own.length > 1 },
    });
  } catch (error) { next(error); }
});

router.get("/case-report",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    if(["office_pdf","office_docx","closure_pdf","closure_docx"].includes(String(req.query.view))){
      const parsed=z.string().uuid().safeParse(req.query.profileId);if(!parsed.success)return void res.sendStatus(400);
      const packet=await prisma.$transaction(async tx=>{
        const [p]=await tx.$queryRaw<any[]>`SELECT * FROM "Matrimonial" WHERE id=${parsed.data}`;if(!p)return null;
        const files=await tx.$queryRaw<{kind:string}[]>`SELECT kind FROM "MatrimonialOfficeEvidence" WHERE "profileId"=${parsed.data}`;
        const reviews=await tx.$queryRaw<any[]>`SELECT rv.id::text AS version,rv."actorId",rv."nextDate",rv."nextStep",rv.outcome,rv.evidence,rv."createdAt",
          (SELECT a.details FROM "MatrimonialAuditLog" a WHERE a."profileId"=rv."profileId" AND a.action='case_review_minutes_v1' AND a.details->>'reviewVersion'=rv.id::text ORDER BY a."createdAt" DESC,a.id DESC LIMIT 1) AS minutes
          FROM "MatrimonialCaseReview" rv WHERE rv."profileId"=${parsed.data} ORDER BY rv.id DESC`;
        return {p:fullProfile(p),files,reviews};
      },{isolationLevel:"RepeatableRead"});
      if(!packet)return void res.sendStatus(404);const {p,files,reviews}=packet;
      const concise=String(req.query.view).startsWith("closure_"),word=String(req.query.view).endsWith("_docx");
      const rows=concise?buildCaseMinutesRows(p,reviews):buildOfficePacketRows(p,files,reviews);
      const sheet=officeSheet("Anjuman-e-Araian Faisalabad",(concise?"Case review and closure / کیس کا جائزہ":"Confidential office file")+" / "+profileCode(p.id),rows,"Authorized office use only / صرف مجاز دفتری استعمال۔ Do not share externally. Identity documents and images are excluded. Editable copies are not certified originals.");
      const html=officePdfHtml(sheet.title,sheet.subtitle,sheet.rows,sheet.notice);
      const document=word?await renderOfficeUnicodeDocx(html):pdfRendererReady()?await renderOfficeUnicodePdf(html):null;
      const filename=(concise?"case-closure":"office-file")+(word?".docx":".pdf");
      const actor=(req as any).user;
      if(!officeExportSessionValid(actor)||!await hasCurrentRole(actor))return void res.sendStatus(403);
      const [current]=await prisma.$queryRaw<any[]>`SELECT m."updatedAt",(SELECT rv.id::text FROM "MatrimonialCaseReview" rv WHERE rv."profileId"=m.id ORDER BY rv.id DESC LIMIT 1) AS version FROM "Matrimonial" m WHERE m.id=${p.id}`;
      if(!current||!officeExportSnapshotValid(p.updatedAt,current.updatedAt,reviews[0]?.version,current.version))return void res.status(409).json({error:"Office record changed. Generate a fresh copy."});
      await audit(req,word?"office_unicode_docx_exported":"office_unicode_pdf_exported",p.id,null,{view:concise?"closure":"detailed"});
      if(!document)return void res.set("Cache-Control","private, no-store").json({filename,sheet});
      return void res.set({"Cache-Control":"private, no-store","Content-Type":word?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/pdf","Content-Disposition":'attachment; filename="'+filename+'"',"X-Content-Type-Options":"nosniff"}).send(document);
    }
    if(req.query.view==="committee_pdf"){
      // No individual profile codes, names, contacts, reference records, or case details in shareable document.
      const [totals]=await prisma.$queryRaw<{total:number;active:number;inactive:number}[]>`SELECT count(*)::int total,count(*) FILTER (WHERE "isActive")::int active,count(*) FILTER (WHERE NOT "isActive")::int inactive FROM "Matrimonial"`;
      const sheet=officeSheet("Anjuman-e-Araian Faisalabad","Administrative aggregate report / "+new Date(Date.now()+18000000).toISOString().slice(0,10)+" PKT",[
        {kind:"section",value:"Office totals / دفتری مجموعہ"},
        {kind:"row",label:"Total records / کل ریکارڈ",value:String(totals?.total??0)},
        {kind:"row",label:"Active records / فعال ریکارڈ",value:String(totals?.active??0)},
        {kind:"row",label:"Inactive records / غیر فعال ریکارڈ",value:String(totals?.inactive??0)}
      ],"Authorized committee use only. Counts may include synthetic or historical records. No individual data. Share only with authorized recipients.");
      const pdf=pdfRendererReady()?await renderOfficeUnicodePdf(officePdfHtml(sheet.title,sheet.subtitle,sheet.rows,sheet.notice)):null;
      const actor=(req as any).user;if(!officeExportSessionValid(actor)||!await hasCurrentRole(actor))return void res.sendStatus(403);
      await audit(req,"committee_unicode_pdf_exported");
      if(!pdf)return void res.set("Cache-Control","private, no-store").json({filename:"committee-report.pdf",sheet});
      return void res.set({"Cache-Control":"private, no-store","Content-Type":"application/pdf","Content-Disposition":'attachment; filename="committee-report.pdf"',"X-Content-Type-Options":"nosniff"}).send(pdf);
    }
    if(req.query.view==="lawyer_directory"){if(!["admin","super_admin"].includes((req as any).user.role))return void res.sendStatus(403);return void res.set("Cache-Control","private, no-store").json(await legalDirectory(prisma));}
    if(req.query.view==="verification_registry"){const registry=await verificationRegistry(prisma);return void res.set("Cache-Control","private, no-store").json({...registry,canEdit:["admin","super_admin"].includes((req as any).user.role)});}
    const report=await prisma.$transaction(async tx=>{
      const profiles=await tx.$queryRaw<any[]>`SELECT id,age,name,gender,education,profession,contact,"maritalStatus",city,"candidateConsent","candidateConsentAt","relationToCandidate",email,"authUserId","verificationStatus","profileData","paymentStatus",status,"isActive","showOnPortal","profileCompleteness","feeAmount","applicationSource" FROM "Matrimonial" ORDER BY "createdAt" DESC`;
      const reviews=await tx.$queryRaw<any[]>`SELECT DISTINCT ON ("profileId") "profileId",outcome,"nextStep",to_char("nextDate",'YYYY-MM-DD') due,"createdAt",id::text AS version FROM "MatrimonialCaseReview" ORDER BY "profileId","MatrimonialCaseReview".id DESC`;
      const latest=new Map(reviews.map(r=>[r.profileId,r]));
      const legalReviews=await tx.$queryRaw<any[]>`SELECT DISTINCT ON ("profileId") "profileId",id AS version,details FROM "MatrimonialAuditLog" WHERE action='legal_service_review_v1' AND "profileId" IS NOT NULL ORDER BY "profileId","createdAt" DESC,id DESC`;
      const legalLatest=new Map(legalReviews.map(r=>[r.profileId,r]));
      const labelRows=await tx.$queryRaw<any[]>`SELECT DISTINCT ON ("profileId") "profileId",id AS version,details FROM "MatrimonialAuditLog" WHERE action='verification_label_assigned_v1' AND "profileId" IS NOT NULL ORDER BY "profileId","createdAt" DESC,id DESC`;
      const labelLatest=new Map(labelRows.map(r=>[r.profileId,r]));
      const paymentRows=await tx.$queryRaw<{id:string;paid:number}[]>`SELECT s."sourceRecordId" AS id,sum(f.amount)::float8 AS paid FROM "PaymentSubmission" s JOIN "FinanceTransaction" f ON s."financeTransactionId"=f.id WHERE s."sourceType"='matrimonial' AND s.status='approved' AND f.status='posted' AND f.direction='credit' GROUP BY s."sourceRecordId"`;
      const posted=new Map(paymentRows.map(x=>[x.id,x.paid]));
      const choices=await tx.$queryRaw<any[]>`SELECT DISTINCT ON ("profileId") "profileId",details FROM "MatrimonialAuditLog" WHERE action='legal_choice' ORDER BY "profileId","createdAt" DESC,id DESC`;
      const directory=choices.length?(await legalDirectory(tx)).entries:[];
      const cases=profiles.map(p=>{
        const permission=choices.find(row=>row.profileId===p.id)?.details;
        const lawyer=permission?.state==="allowed"&&p.isActive&&recordedAdultSelfConsent(p)&&jsonValue(p.profileData).legalAssistanceRequested===true?
          directory.find(e=>e.current&&e.id===permission.entry&&e.version===permission.version)?.name:null;
        const missing=requirements(p),last=latest.get(p.id),legal=legalLatest.get(p.id),label=labelLatest.get(p.id);
        return {id:p.id,code:profileCode(p.id),source:p.applicationSource,active:p.isActive,approved:p.status==="approved",enabled:p.showOnPortal,
          lawyer,pct:p.profileCompleteness,fee:p.feeAmount,paid:posted.get(p.id)??(paymentCleared(p.paymentStatus)?p.feeAmount:0),payment:p.paymentStatus,verificationStatus:p.verificationStatus,verificationLabel:label?{version:label.version,label:label.details?.label}:null,legalAssistanceRequested:jsonValue(p.profileData).legalAssistanceRequested===true,legalReview:legal?{version:legal.version,state:legal.details?.state}:null,missing,ready:p.isActive&&p.showOnPortal&&!missing.length,last};
      });
      const pairs=await tx.$queryRaw<any[]>`SELECT r.id,r."requesterProfileId" a,r."targetProfileId" b,r.status,r."mutualScore" score,c.status AS connection,
        (SELECT action FROM "FamilyIntroEvent" e WHERE e."requestId"=r.id AND action IN ('propose','cancel','confirm','withdraw','close','finish') ORDER BY e.id DESC LIMIT 1) AS event,
        (SELECT payload FROM "FamilyIntroEvent" e WHERE e."requestId"=r.id AND action IN ('close','finish') ORDER BY e.id DESC LIMIT 1) AS reason
        FROM "MatrimonialMatchRequest" r LEFT JOIN "MatrimonialConnection" c ON c."requestId"=r.id ORDER BY r."createdAt" DESC`;
      const drafts=await tx.formDraft.count({where:{OR:[{formType:"matrimonial"},{formType:{startsWith:"matrimonial:"}}],status:"incomplete"}});
      const feePolicy=await readMatrimonialRates(tx);
      return {cases,pairs:pairs.map(p=>({...p,a:profileCode(p.a),b:profileCode(p.b)})),drafts,advanceFee:{mandatory:feePolicy.mandatoryAdvance,stage:feePolicy.advanceStage}};
    },{isolationLevel:"RepeatableRead"});
    await audit(req,"case_report_viewed");
    res.set("Cache-Control","private, no-store").json(report);
  }catch(e){next(e);}
});
const minuteText=z.string().trim().max(600).refine(cleanMinuteText,"Do not enter phone, identity or email details in minutes.");
const reviewSchema=z.object({outcome:z.enum(outcomes),nextStep:z.enum(steps),nextDate:z.string().max(10),evidence:z.string().trim().max(60).regex(/^[a-zA-Z0-9 _/-]*$/),marriageSource:z.enum(["anjuman","other"]).optional(),debtOverride:z.boolean().optional(),overrideReason:z.string().trim().max(200).optional(),version:z.string().max(25),authorised:z.literal(true),minutes:z.object({channel:z.enum(minuteChannels),summary:minuteText,decision:minuteText,followUp:minuteText}).strict().optional()}).strict();
router.post("/:id/reviews",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    if(["lawyer_propose","lawyer_approve","lawyer_suspend"].includes(req.body?.action)){
      if(req.params.id!=="lawyer-directory")return void res.sendStatus(400);
      const schema=z.union([
        z.object({action:z.literal("lawyer_propose"),version:z.string().max(100),name:z.string().trim().min(3).max(150),authority:z.string().trim().min(3).max(150),registration:z.string().trim().min(2).max(80),phone:z.string().trim().regex(/^(\+?[0-9\s-]{10,20})?$/).optional(),city:z.string().trim().max(80).optional(),evidenceRef:z.string().trim().min(3).max(100).regex(/^[A-Za-z0-9 _/-]+$/),credentialChecked:z.literal(true),checkedOn:z.string().length(10),reviewBy:z.string().length(10)}).strict(),
        z.object({action:z.enum(["lawyer_approve","lawyer_suspend"]),version:z.string().max(100),entryId:z.string().uuid(),entryVersion:z.string().max(100),reason:z.string().trim().min(5).max(500)}).strict()
      ]);
      const input=schema.safeParse(req.body);if(!input.success)return void res.status(400).json({error:"Invalid credential record."});
      const directory=await prisma.$transaction(tx=>updateLegalDirectory(tx,(req as any).user,input.data));
      return void res.set("Cache-Control","private, no-store").json(directory);
    }
    if(req.body?.action==="verification_registry_save"){
      if(req.params.id!=="verification-registry")return void res.status(400).json({error:"Invalid registry scope."});
      const schema=z.object({action:z.literal("verification_registry_save"),version:z.string().max(100),labelId:z.string().max(100).optional(),canonical:z.string().max(80),en:z.string().trim().min(2).max(80),ur:z.string().trim().min(2).max(80),order:z.number().int().min(0).max(9999),active:z.boolean(),reason:z.string().trim().min(5).max(500)}).strict();
      const input=schema.safeParse(req.body);if(!input.success)return void res.status(400).json({error:"Invalid registry label."});
      const who=(req as any).user;const registry=await prisma.$transaction(tx=>saveVerificationLabel(tx,who,input.data));
      return void res.set("Cache-Control","private, no-store").json({...registry,canEdit:true});
    }
    if(req.body?.action==="verification_label_assign"){
      const schema=z.object({action:z.literal("verification_label_assign"),labelId:z.string().max(100),registryVersion:z.string().max(100),caseVersion:z.string().max(100),reason:z.string().trim().min(5).max(500)}).strict();
      const input=schema.safeParse(req.body);if(!input.success)return void res.status(400).json({error:"Invalid office label assignment."});
      const saved=await prisma.$transaction(tx=>assignVerificationLabel(tx,(req as any).user,String(req.params.id),input.data));
      return void res.set("Cache-Control","private, no-store").json(saved);
    }
    if(req.body?.action==="legal_service_review"){
      const schema=z.object({action:z.literal("legal_service_review"),state:z.enum(legalReviewStates),version:z.string().max(100),officeReference:z.string().trim().min(3).max(60).regex(/^[A-Za-z0-9 _/-]+$/),independentlyConfirmed:z.boolean()}).strict();
      const input=schema.safeParse(req.body);if(!input.success)return void res.status(400).json({error:"Invalid legal-service review."});
      const id=String(req.params.id),who=(req as any).user;
      const saved=await prisma.$transaction(async tx=>{
        const [p]=await tx.$queryRaw<any[]>`SELECT id,age,"isActive","candidateConsent","profileData" FROM "Matrimonial" WHERE id=${id} FOR UPDATE`;
        if(!p)return false;
        const [last]=await tx.$queryRaw<any[]>`SELECT id,details FROM "MatrimonialAuditLog" WHERE "profileId"=${id} AND action='legal_service_review_v1' ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
        const requested=jsonValue(p.profileData).legalAssistanceRequested===true;
        if(!requested&&!last)return false;
        const previous=String(last?.details?.state||"requested");
        if((last?.id||"")!==input.data.version||!legalReviewAllowed(previous,input.data.state,requested,p.isActive===true&&p.candidateConsent===true&&isAdultCandidateAge(p.age),input.data.independentlyConfirmed))return false;
        const details={previous,state:input.data.state,officeReference:input.data.officeReference,independentlyConfirmed:input.data.independentlyConfirmed,disclosureAuthorized:false};
        await tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" ("profileId",action,"actorId","actorRole",details,"createdAt") VALUES (${id},'legal_service_review_v1',${who.id},${who.role},${JSON.stringify(details)}::jsonb,clock_timestamp())`;
        return true;
      });
      if(!saved)return void res.status(409).json({error:"Legal-service status changed or the requested transition is not authorized."});
      return void res.set("Cache-Control","private, no-store").json({saved:true});
    }
    const parsed=reviewSchema.safeParse(req.body),id=String(req.params.id),actor=(req as any).user.id;
    if(!parsed.success||!validReview(parsed.data,new Date(Date.now()+18000000).toISOString().slice(0,10)))return void res.sendStatus(400);
    const {outcome,nextStep,nextDate,evidence,version,minutes}=parsed.data;
    const saved=await prisma.$transaction(async tx=>{
      const [p]=await tx.$queryRaw<any[]>`SELECT id,"isActive","paymentStatus","feeAmount" FROM "Matrimonial" WHERE id=${id} FOR UPDATE`;
      const [last]=await tx.$queryRaw<any[]>`SELECT id::text AS version FROM "MatrimonialCaseReview" WHERE "profileId"=${id} ORDER BY id DESC LIMIT 1`;
      if(!p?.isActive||(last?.version||"")!==version)return false;
      const feePolicy=await readMatrimonialRates(tx);
      if(nextStep==="closed"){
        const balance=await account(tx,p);
        const {debtOverride,overrideReason}=parsed.data;
        if(!closureAllowed(balance.due,(req as any).user.role,debtOverride===true,overrideReason||""))
          throw caseConflict("Outstanding fee. Only Super Admin may close with a recorded reason. The balance remains due.");
        if(balance.due)await audit(req,"closed_with_receivable",id,null,{...balance,reason:overrideReason},tx);
      }
      if(advanceFeeBlocksReview(feePolicy.mandatoryAdvance,feePolicy.advanceStage,p.paymentStatus,outcome,nextStep))throw Object.assign(new Error("Approved advance collection policy requires finance clearance before this office review. Document submission, payment review, consent and closure remain available."),{status:409});
      if(outcome==="married_confirmed")throw Object.assign(new Error("Independent candidate confirmation and reviewed evidence are not yet integrated. Record the outcome as reported, not confirmed."),{status:409});
      const [savedReview]=await tx.$queryRaw<{version:string}[]>`INSERT INTO "MatrimonialCaseReview" ("profileId","actorId","nextDate","nextStep",outcome,evidence) VALUES (${id},${actor},${nextDate||null}::date,${nextStep},${outcome},${evidence}) RETURNING id::text AS version`;
      const details={reviewVersion:savedReview.version,officerRole:String((req as any).user.role),...(minutes||{}),outcome,nextStep};
      await tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" ("profileId",action,"actorId","actorRole",details) VALUES (${id},'case_review_minutes_v1',${actor},${(req as any).user.role},${JSON.stringify(details)}::jsonb)`;
      if(outcome!=="follow_up"){
        const closure={outcome,source:outcome==="married_reported"?parsed.data.marriageSource||null:null,at:new Date().toISOString()};
        await tx.$executeRaw`UPDATE "Matrimonial" SET "profileData"=COALESCE("profileData",'{}'::jsonb)||jsonb_build_object('closure',${JSON.stringify(closure)}::jsonb) WHERE id=${id}`;
        await audit(req,"case_closed_v1",id,null,closure,tx);
        await tx.$executeRaw`UPDATE "Matrimonial" SET "isActive"=false,"showOnPortal"=false,"updatedAt"=now() WHERE id=${id}`;
        await tx.$executeRaw`UPDATE "MatrimonialMatchRequest" SET status='closed',"photoAccessStatus"='locked',"contactAccessStatus"='locked',"updatedAt"=now() WHERE ("requesterProfileId"=${id} OR "targetProfileId"=${id}) AND status IN ('pending_admin','awaiting_target','accepted')`;
      }
      return true;
    });
    if(!saved)return void res.status(409).json({error:"Refresh the case and verify the evidence reference."});
    res.json({saved:true});
  }catch(e){next(e);}
});
router.get("/public-stats",async(_req,res,next)=>{try{const rows=await prisma.$queryRaw<any[]>`SELECT COUNT(*)::int total,COUNT(*) FILTER(WHERE lower(COALESCE("country",'Pakistan'))='pakistan')::int pakistan,COUNT(*) FILTER(WHERE lower(COALESCE("country",'Pakistan'))<>'pakistan')::int overseas,COUNT(*) FILTER(WHERE "status"='approved' AND "verificationStatus" IN('verified','committee_verified','identity_checked'))::int verified FROM "Matrimonial" WHERE "isActive"=true AND "status" IN ('approved','pending') AND "showOnPortal"=true`;const r=rows[0]||{};res.json({total:Number(r.total||0),pakistan:Number(r.pakistan||0),overseas:Number(r.overseas||0),verified:Number(r.verified||0),privacy:"Individual profiles, names, photos and contacts are never public.",fees:await readMatrimonialRates(prisma).then(r=>({member:matrimonialQuote(r,true).fee,nonMember:matrimonialQuote(r,false).fee})).catch(()=>null)});}catch(e){next(e);}});
// Office alert recipients (up to 5): who receives new-profile and ready-to-share emails.
router.get("/alert-recipients",requireMatrimonialAdmin,async(_req,res,next)=>{res.set("Cache-Control","private, no-store");try{res.json({recipients:await readAlertRecipients()});}catch(e){next(e);}});
router.put("/alert-recipients",requireMatrimonialAdmin,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{
    if(String((req as any).user?.role||"")!=="super_admin")return void res.status(403).json({error:"Only the Super Admin can change alert recipients."});
    const body=z.object({recipients:z.array(z.object({name:z.string().trim().min(2).max(120),email:z.string().trim().email().max(200).nullable().optional().or(z.literal("")),phone:z.string().trim().max(30).nullable().optional()}).strict()).max(5)}).strict().parse(req.body);
    const saved=await writeAlertRecipients(body.recipients.map(r=>({name:r.name,email:r.email||null,phone:r.phone||null})));
    await audit(req,"alert_recipients_updated",null,null,{count:saved.length}).catch(()=>{});
    res.json({recipients:saved});
  }catch(e){if(e instanceof z.ZodError)return void res.status(400).json({error:"Enter a name for each person and a valid email (or leave it empty)."});next(e);}
});
// Who needs an approval. The Super Admin decides; every answer stays in the audit list with name and time.
router.get("/approval-rule",requireMatrimonialAdmin,async(_req,res,next)=>{res.set("Cache-Control","private, no-store");try{res.json(await readApprovalRule(prisma));}catch(e){next(e);}});
router.put("/approval-rule",requireMatrimonialAdmin,async(req,res,next)=>{try{
  if(String((req as any).user?.role||"")!=="super_admin")return void res.status(403).json({error:"Only the Super Admin can change this."});
  const input=z.object({member:z.boolean(),nonMember:z.boolean()}).strict().safeParse(req.body);
  if(!input.success)return void res.status(400).json({error:"Choose yes or no for both."});
  await audit(req,APPROVAL_ACTION,null,null,input.data);res.json(await readApprovalRule(prisma));
}catch(e){next(e);}});
// WhatsApp text + per-recipient WhatsApp links for one share-ready profile (staff only).
router.get("/:id/team-share",requireMatrimonialAdmin,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{
    const rows:any[]=await prisma.$queryRaw`SELECT * FROM "Matrimonial" WHERE "id"=${String(req.params.id)} LIMIT 1`;
    const p=rows[0]?fullProfile(rows[0]):null;
    if(!p||!publicShareAllowed(p))return void res.status(409).json({error:"Share is available after the file is open and the declaration is signed."});
    const c=basicCard(p),text=shareText(c,"ur"),list=await readAlertRecipients();
    res.json({text,textEn:shareText(c,"en"),url:c.url,team:list.map(r=>({name:r.name,whatsapp:r.phone?waTo(r.phone,text):null}))});
  }catch(e){next(e);}
});
router.get("/manager",requireMatrimonialAdmin,async(_req,res,next)=>{try{const r=await prisma.$queryRaw<any[]>`SELECT "id","name","phone","email","notificationMode","publicContact","isActive","updatedAt" FROM "MatrimonialManagerSetting" WHERE "id"='primary' LIMIT 1`;res.json(r[0]||null);}catch(e){next(e);}});
// GOV-03/09/11: internal office acceptance is not candidate approval.
// No profile, consent, payment, visibility, or account mutation.
async function officeProcessingState(tx:Prisma.TransactionClient,id:string,updatedAt:unknown){
  const [row]=await tx.$queryRaw<any[]>`SELECT "createdAt",details FROM "MatrimonialAuditLog" WHERE "profileId"=${id} AND action='office_processing_accepted_v1' ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
  return {accepted:Boolean(row&&sameCandidateRevision(row.details?.revision,updatedAt)),at:row?.createdAt||null};
}
router.get("/:id/office-processing",requireMatrimonialAdmin,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{const id=z.string().uuid().parse(req.params.id),p=await rawProfile(id);if(!p)return void res.sendStatus(404);res.json(await officeProcessingState(prisma,id,p.updatedAt));}catch(e){next(e)}
});
router.post("/:id/office-processing",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    if(!["admin","super_admin"].includes((req as any).user.role))return void res.sendStatus(403);
    const id=z.string().uuid().parse(req.params.id),input=z.object({expectedUpdatedAt:z.string().datetime(),reason:z.string().trim().min(5).max(500)}).strict().parse(req.body);
    const outcome=await prisma.$transaction(async tx=>{
      const p=await rawProfile(id,tx,true);
      if(!p||!p.isActive||p.status!=="pending"||!isAdultCandidateAge(p.age)||!sameCandidateRevision(input.expectedUpdatedAt,p.updatedAt))throw caseConflict("Current active adult pending case required. Refresh the record.");
      const state=await officeProcessingState(tx,id,p.updatedAt);
      if(state.accepted)return state;
      await audit(req,"office_processing_accepted_v1",id,null,{revision:new Date(p.updatedAt).toISOString(),reason:input.reason,approvalGranted:false,matchingGranted:false,financeCleared:false},tx);
      return await officeProcessingState(tx,id,p.updatedAt);
    });
    res.json(outcome);
  }catch(e:any){if(e?.status===409)return void res.status(409).json({error:e.message});next(e)}
});

// GOV-03/04/09/11: the read-only approval checklist and locked decision share the same rules.
async function currentApprovalBlockers(tx:Prisma.TransactionClient,id:string,current:any,role:string):Promise<string[]>{
  const issues=storedApprovalBlockers(current,recordedAdultSelfConsent(current));
  if(current.feeAmount!==0&&!paymentCleared(current.paymentStatus)&&!["admin","super_admin"].includes(role))
    issues.push("Admin review required for an outstanding fee.");
  if(!validFee(current.feeAmount))issues.push("Valid service fee required (0 for a free case).");
  const policy=await readMatrimonialRates(tx);
  if(mandatoryFeeOutstanding(feeBlocksApproval(policy),current.feeAmount,current.paymentStatus))issues.push(MANDATORY_FEE_MESSAGE);
  const [change]=await tx.$queryRaw<any[]>`SELECT 1 FROM "MatrimonialAuditLog" a WHERE a."profileId"=${id} AND a.action='service_fee_adjusted'
    AND NOT EXISTS(SELECT 1 FROM "MatrimonialAuditLog" d WHERE d."profileId"=a."profileId" AND d.action='candidate_declaration'
      AND d."createdAt">a."createdAt" AND d.details->>'fee'=${String(current.feeAmount)}) LIMIT 1`;
  if(change)issues.push("Candidate must acknowledge the revised fee before approval.");
  // Owner decision 24 Dec 2026: the photo and the CNIC are asked for at this step, not when the form is sent.
  if(current.status!=="approved"){
    if(!current.photoUrl)issues.push("Add the candidate's photo first.");
    const own=jsonValue(current.profileData);
    // The office does not check references. The other family gets them after both sides agree, to check for itself.
    if(!Array.isArray(own.references)||own.references.filter((r:any)=>r?.name&&r?.phone).length<2)issues.push("Add two references (name and mobile number) first.");
    if(!own.cnicFrontUrl||!own.cnicBackUrl){
      const kinds=(await tx.$queryRaw<any[]>`SELECT DISTINCT kind FROM "MatrimonialOfficeEvidence" WHERE "profileId"=${id}`).map(x=>x.kind);
      if((!own.cnicFrontUrl&&!kinds.includes("cnic-front"))||(!own.cnicBackUrl&&!kinds.includes("cnic-back")))issues.push("Add the front and back of the CNIC first.");
    }
  }
  return issues;
}
router.get("/",requireMatrimonialAdmin,async(req,res,next)=>{try{if(req.query.id!==undefined){const id=req.query.id;if(typeof id!=="string"||!id.trim()||id.length>128)return void res.status(400).json({error:"Invalid candidate reference."});const profile=await rawProfile(id);if(!profile)return void res.status(404).json({error:"Candidate profile not found."});return void res.json({profiles:[{...profile,approvalBlockers:await currentApprovalBlockers(prisma,id,profile,(req as any).user.role)}],pagination:{total:1,page:1,limit:1,totalPages:1}});}const page=Math.max(1,parseInt(String(req.query.page||"1"))||1),limit=Math.min(100,Math.max(1,parseInt(String(req.query.limit||"20"))||20)),offset=(page-1)*limit;const rows=await prisma.$queryRaw<any[]>`SELECT * FROM "Matrimonial" ORDER BY "createdAt" DESC LIMIT ${limit} OFFSET ${offset}`;const c=await prisma.$queryRaw<any[]>`SELECT COUNT(*)::int total FROM "Matrimonial"`;const total=Number(c[0]?.total||0);res.json({profiles:rows.map(fullProfile),pagination:{total,page,limit,totalPages:Math.ceil(total/limit)}});}catch(e){next(e);}});
// GOV-03/09/11: private limited application summary; actual historical declaration only.
async function submissionDocument(req:Request,res:Response,next:NextFunction,office:boolean){
 res.set("Cache-Control","private, no-store");
 try{
  const id=z.string().uuid().parse(req.params.id),actor=(req as any).user,p=await rawProfile(id);
  if(!p?.isActive||!isAdultCandidateAge(p.age)||(!office&&p.authUserId!==actor.id))return void res.sendStatus(404);
  const [signed]=await prisma.$queryRaw<any[]>`SELECT "createdAt",details,"actorId" FROM "MatrimonialAuditLog" WHERE "profileId"=${id} AND action='candidate_declaration' ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
  const actual=Boolean(signed&&signed.actorId===p.authUserId&&signed.details?.truth===true&&signed.details?.obligation===true);
  const rows:[string,string][]=[["Case reference",profileCode(id)],["Application status",String(p.status)],["Finance status",String(p.paymentStatus)],["Current service fee",Number.isFinite(Number(p.feeAmount))?"PKR "+p.feeAmount:"Not recorded"],["Candidate",String(p.name||"")],["City / country",[p.city,p.country].filter(Boolean).join(", ")],["Education",String(p.education||"")],["Profession",String(p.profession||"")],["Employment",String(p.employmentType||"")],["Declaration record",actual?"Historical signed declaration recorded":"No matching signed declaration found"],["Declaration date",actual?new Date(signed.createdAt).toISOString():"Not recorded"],["Fee acknowledged",actual?"PKR "+String(signed.details.fee):"Not recorded"],["Payment timing declared",actual?String(signed.details.timing):"Not recorded"],["Declaration text",actual?"Candidate declared information accurate and agreed to settle the balance before closure.":"Not recorded. No declaration is inferred."],["Notice","Historical declaration evidence is not certification of current details, identity, consent, payment or approval."]];
  const sheet=officeSheet("Anjuman-e-Araian Faisalabad","Private application summary / درخواست کا خلاصہ",rows.map(([label,value])=>({kind:"row" as const,label,value})), "Private copy. No identity documents, contact number, photo or exact address included. Not a receipt.");
  const pdf=pdfRendererReady()?await renderOfficeUnicodePdf(officePdfHtml(sheet.title,sheet.subtitle,sheet.rows,sheet.notice)):null;
  const current=await rawProfile(id);
  if(!current?.isActive||!sameCandidateRevision(new Date(p.updatedAt).toISOString(),current.updatedAt)||(!office&&current.authUserId!==actor.id))return void res.status(409).json({error:"Record changed. Reopen and prepare a fresh document."});
  if(office&&!await hasCurrentRole(actor))return void res.sendStatus(403);
  await audit(req,"submission_summary_exported",id,null,{office,limited:true,document:"application_summary"});
  res.json(pdf?{filename:"Application-summary.pdf",pdfBase64:pdf.toString("base64")}:{filename:"Application-summary.pdf",sheet});
 }catch(e:any){if(e?.status===503)return void res.status(503).json({error:"Unicode PDF renderer unavailable. Use browser Print / Save PDF."});next(e)}
}
router.get("/mine/:id/submission-summary",requireMember,candidateAccount,(req,res,next)=>submissionDocument(req,res,next,false));
router.get("/:id/submission-summary",requireMatrimonialAdmin,(req,res,next)=>submissionDocument(req,res,next,true));

router.get("/mine",requireMember,candidateAccount,async(req,res,next)=>{try{const userId=(req as any).user.id,profiles=await rawProfilesByUser(userId);
  const done=await prisma.$queryRaw<any[]>`SELECT id,name,"profileData","updatedAt" FROM "Matrimonial" WHERE "authUserId"=${userId} AND "isActive"=false AND "profileData" ? 'closure' ORDER BY "updatedAt" DESC LIMIT 20`;
  res.json({profiles:profiles.map(p=>({...p,details:biodataDetails(p)})),profile:profiles[0]||null,closed:done.map(p=>({id:p.id,profileCode:profileCode(p.id),name:p.name,closure:jsonValue(p.profileData).closure,outcomeReport:jsonValue(p.profileData).outcomeReport||null}))});}catch(e){next(e);}});

// AEA-MAT-02 (owner decision): show every compatible candidate at 50% or above, with no fixed count.
const MATCH_DISPLAY_THRESHOLD=50;
const withRequirements=(c:any)=>({...c,yourRequirements:requirementsMet(c.breakdown.requesterToTarget),theirRequirements:requirementsMet(c.breakdown.targetToRequester)});
router.get("/matches",requireMember,candidateAccount,async(req,res,next)=>{try{const user=(req as any).user,id=cleanText(req.query.profileId);if(!id)return void res.status(400).json({error:"Select a candidate profile before viewing matches."});const own=await rawProfile(id);if(!own||own.authUserId!==user.id)return void res.status(403).json({error:"This candidate profile does not belong to your account."});
  if (!openForMatching(own)) return void res.status(409).json({error:"This profile is hidden now, so matches are not shown. Open it again on your Matrimonial page, or contact the office."});
  const rows=await prisma.$queryRaw<any[]>`SELECT * FROM "Matrimonial" WHERE "id"<>${own.id} AND "gender"<>${own.gender} AND "authUserId" IS DISTINCT FROM ${user.id} AND "candidateConsent" AND "isActive"=true AND "status" IN ('approved','pending') AND "showOnPortal"=true ORDER BY "isFeatured" DESC,"updatedAt" DESC LIMIT 2000`;const scored=rows.filter(r=>openPair(own,r)).map(r=>{const t=fullProfile(r);return {...anonymizedProfile(t),inCommon:whatIsCommon(own,t),...withRequirements(matrimonialCompatibility(own,t))}}).filter(m=>Number(m.mutualScore)>=MATCH_DISPLAY_THRESHOLD).sort((a,b)=>b.mutualScore-a.mutualScore||b.scoreConfidence-a.scoreConfidence);await prisma.$executeRaw`UPDATE "Matrimonial" SET "lastMatchedAt"=CURRENT_TIMESTAMP WHERE "id"=${own.id}`;await audit(req,"matches_viewed",own.id,null,{returned:scored.length});res.json({profile:anonymizedProfile(own),matches:scored});}catch(e){next(e);}});

// GOV-03/04/09. Quote before signature, never trust a browser-supplied rate.
// GOV-03/09. One-time draft handoff. No permission to submit or read a candidate's account.
// GOV-03/09. The Anjuman only shows the list of its lawyers. Everything after that is between the lawyer and the family; no applicant record is released.
router.get("/referral-options",requireMember,candidateAccount,async(req,res,next)=>{
  try{
    const data=await legalDirectory(prisma);
    res.set("Cache-Control","private, no-store").json(data.entries.filter(e=>e.current).map(({name,id,version,phone,city,authority,registration})=>({name,id,version,phone,city,authority,registration})));
  }catch(e){next(e)}
});
router.post("/referral-choice",requireMember,candidateAccount,async(req,res,next)=>{
  const parsed=z.discriminatedUnion("action",[
    z.object({action:z.literal("allow"),id:z.string().uuid(),entry:z.string().min(1).max(100),version:z.string().min(1).max(100),contactOnly:z.literal(true),separateFees:z.literal(true)}).strict(),
    z.object({action:z.literal("revoke"),id:z.string().uuid()}).strict()
  ]).safeParse(req.body);
  if(!parsed.success)return void res.sendStatus(400);
  const b=parsed.data;
  try {
    await prisma.$transaction(async tx=>{
      const p=await rawProfile(b.id,tx,true);
      if(!p||p.authUserId!==(req as any).user.id)throw caseConflict("Unavailable",404);
      if(b.action==="revoke"){
        await audit(req,"legal_choice",b.id,null,{state:"revoked"},tx);
        return;
      }
      const entry=(await legalDirectory(tx)).entries.find(e=>e.current&&e.id===b.entry&&e.version===b.version);
      if(!entry||!recordedAdultSelfConsent(p)||!p.isActive||p.profileData?.legalAssistanceRequested!==true)
        throw caseConflict("Recheck the lawyer directory and your legal assistance request.");
      await audit(req,"legal_choice",b.id,null,{state:"allowed",entry:entry.id,version:entry.version,scope:"contact_only",separateFees:true},tx);
    });
    res.json({saved:true});
  }catch(e){next(e)}
});
const handoff=z.discriminatedUnion("action",[
  z.object({action:z.literal("offer"),email:z.string().trim().email().max(254),authorized:z.literal(true)}).strict(),
  z.object({action:z.literal("accept"),code:z.string().uuid()}).strict(),
  z.object({action:z.literal("revoke"),code:z.string().uuid()}).strict()
]);
const digest=(v:string)=>createHash("sha256").update(v).digest("hex");

// GOV-03/05/09/11: one-time, verified-account consent evidence for an existing
// office case. This is NOT identity linkage, approval or publication permission.
const legacyEvidenceAction=z.discriminatedUnion("action",[
  z.object({action:z.literal("issue"),email:z.string().trim().email().max(254),identityReviewed:z.literal(true),evidenceReference:z.string().trim().min(5).max(200),expectedUpdatedAt:z.string().datetime()}).strict(),
  z.object({action:z.literal("revoke"),reason:z.string().trim().min(5).max(300)}).strict()
]);
async function latestLegacyEvidence(tx:Prisma.TransactionClient,id:string){
  const [row]=await tx.$queryRaw<any[]>`SELECT id,action,details,"actorId","createdAt" FROM "MatrimonialAuditLog" WHERE "profileId"=${id} AND action IN ('legacy_consent_requested_v1','legacy_consent_acknowledged_v1','legacy_consent_revoked_v1') ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
  return row||null;
}
function legacyEvidenceView(row:any,p:any){
  if(!row)return {state:"not_requested"};
  const state=row.action==="legacy_consent_revoked_v1"?"revoked":!sameCandidateRevision(row.details?.revision,p.updatedAt)?"stale":row.action==="legacy_consent_acknowledged_v1"?"acknowledged":Date.now()-new Date(row.createdAt).getTime()>=86400000?"expired":"awaiting_candidate";
  return {state,at:row.createdAt,reference:row.details?.evidenceReference||null};
}
router.get("/:id/legacy-consent",requireMatrimonialAdmin,async(req,res,next)=>{
  try{const id=z.string().uuid().parse(req.params.id),p=await rawProfile(id);if(!p)return void res.sendStatus(404);res.json(legacyEvidenceView(await latestLegacyEvidence(prisma,id),p));}catch(e){next(e);}
});
router.post("/:id/legacy-consent",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    if((req as any).user.role!=="super_admin")return void res.sendStatus(403);
    const id=z.string().uuid().parse(req.params.id),input=legacyEvidenceAction.parse(req.body);
    const result=await prisma.$transaction(async tx=>{
      const p=await rawProfile(id,tx,true);
      if(!p?.isActive||p.applicationSource==="self_service"||!isAdultCandidateAge(p.age))throw caseConflict("Only an active legacy adult case is eligible.");
      if(input.action==="revoke"){await audit(req,"legacy_consent_revoked_v1",id,null,{reason:input.reason,revision:new Date(p.updatedAt).toISOString()},tx);return {state:"revoked"};}
      if(!sameCandidateRevision(input.expectedUpdatedAt,p.updatedAt)||!["identity_checked","committee_verified"].includes(p.verificationStatus))throw caseConflict("Complete independent official identity review, save and refresh the case.");
      const latest=await latestLegacyEvidence(tx,id);
      const state=legacyEvidenceView(latest,p).state;
      if(state==="awaiting_candidate"||state==="acknowledged")throw caseConflict("Current consent evidence exists. Revoke it before creating a new request.");
      const code=randomUUID();
      await audit(req,"legacy_consent_requested_v1",id,null,{key:digest(code),recipient:digest(code+input.email.toLowerCase()),revision:new Date(p.updatedAt).toISOString(),evidenceReference:input.evidenceReference,identityReviewed:true},tx);
      return {state:"awaiting_candidate",code};
    });
    res.json(result);
  }catch(e:any){if(e?.status===409)return void res.status(409).json({error:e.message});next(e);}
});
router.post("/legacy-consent/acknowledge",requireMember,candidateAccount,async(req,res,next)=>{
  try{
    const input=z.object({code:z.string().uuid(),adult:z.literal(true),consent:z.literal(true)}).strict().parse(req.body);
    const actorId=String((req as any).user.id),key=digest(input.code);
    const result=await prisma.$transaction(async tx=>{
      const unavailable=()=>caseConflict("Request unavailable, expired, revoked or changed.");
      const person=await tx.authUser.findUnique({where:{id:actorId},select:{email:true,verifiedAt:true}});
      if(!person?.verifiedAt||!person.email)throw unavailable();
      const [offer]=await tx.$queryRaw<any[]>`SELECT id,"profileId",details,"actorId" FROM "MatrimonialAuditLog" WHERE action='legacy_consent_requested_v1' AND details->>'key'=${key} AND "createdAt">now()-interval '24 hours' LIMIT 1`;
      if(!offer||offer.actorId===actorId||offer.details.recipient!==digest(input.code+person.email.trim().toLowerCase()))throw unavailable();
      const p=await rawProfile(offer.profileId,tx,true);
      if(!p?.isActive||p.applicationSource==="self_service"||!isAdultCandidateAge(p.age)||!["identity_checked","committee_verified"].includes(p.verificationStatus)||!sameCandidateRevision(offer.details.revision,p.updatedAt))throw unavailable();
      const latest=await latestLegacyEvidence(tx,p.id);
      if(latest?.id!==offer.id||legacyEvidenceView(latest,p).state!=="awaiting_candidate")throw unavailable();
      if(p.authUserId&&p.authUserId!==actorId)throw unavailable();
      await audit(req,"legacy_consent_acknowledged_v1",p.id,null,{requestId:offer.id,revision:offer.details.revision,evidenceReference:offer.details.evidenceReference,adultAttested:true,consentAcknowledged:true,noticeVersion:"legacy-consent-v1",ownershipGranted:false,approvalGranted:false},tx);
      return {state:"acknowledged"};
    });
    res.json(result);
  }catch(e:any){if(e?.status===409)return void res.status(409).json({error:e.message});next(e);}
});

router.post("/family-draft",requireMember,candidateAccount,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{
    const parsed=handoff.safeParse(req.body);
    if(!parsed.success)return void res.sendStatus(400);
    const input=parsed.data,actor=String((req as any).user.id);
    const code=input.action==="offer"?randomUUID():input.code,key=digest(code);
    const result=await prisma.$transaction(async tx=>{
      const person=await tx.authUser.findUnique({where:{id:actor},select:{email:true,verifiedAt:true}});
      if(!person?.verifiedAt||!person.email)throw caseConflict("Verified account required.",403);
      const email=person.email.trim().toLowerCase();
      const unavailable=()=>caseConflict("Code unavailable, expired or draft changed. Request a fresh code.");
      if(input.action==="offer"){
        if(email===input.email.toLowerCase())throw unavailable();
        const draft=await tx.formDraft.findUnique({where:{authUserId_formType:{authUserId:actor,formType:"matrimonial:new"}}});
        const data=draft?.data as any;
        if(!draft||draft.status!=="incomplete"||data?.profileId||!isGuardianRelation(data?.relationToCandidate)||!isAdultCandidateAge(data.age))throw unavailable();
        await audit(req,"family_offer",null,null,{key,recipient:digest(code+input.email.toLowerCase()),revision:draft.updatedAt.toISOString(),relation:data.relationToCandidate},tx);
        return {code};
      }
      const [offer]=await tx.$queryRaw<any[]>`SELECT "actorId",details FROM "MatrimonialAuditLog" WHERE action='family_offer' AND details->>'key'=${key} AND "createdAt">now()-interval '24 hours' FOR UPDATE`;
      if(!offer)throw unavailable();
      const [closed]=await tx.$queryRaw<any[]>`SELECT id FROM "MatrimonialAuditLog" WHERE action IN ('family_accepted','family_revoked') AND details->>'key'=${key} LIMIT 1`;
      if(closed)throw unavailable();
      if(input.action==="revoke"){
        if(actor!==offer.actorId)throw unavailable();
        await audit(req,"family_revoked",null,null,{key},tx);
        return {revoked:true};
      }
      if(actor===offer.actorId||digest(code+email)!==offer.details.recipient)throw unavailable();
      const draft=await tx.formDraft.findUnique({where:{authUserId_formType:{authUserId:offer.actorId,formType:"matrimonial:new"}}});
      if(!draft||draft.status!=="incomplete"||draft.updatedAt.toISOString()!==offer.details.revision)throw unavailable();
      const source=draft.data as Record<string,unknown>,fields:Record<string,string>={};
      for(const name of ["name","age","gender","heightCm","maritalStatus","country","province","city","education","profession","familySetup","languages","hobbies","familyNotes","familyValues","personality","relocation","ageMin","ageMax","region","partnerNotes"]){
        const v=source[name];if(typeof v==="string"&&v.length<=500)fields[name]=v;
      }
      await audit(req,"family_accepted",null,null,{key,relation:offer.details.relation},tx);
      return {fields};
    });
    res.json(result);
  }catch(e){next(e)}
});
router.get("/service-quote",requireMember,candidateAccount,async(req,res,next)=>{
  try{
    const user=(req as any).user;
    res.set("Cache-Control","private, no-store");
    if(req.query.id){
      const p=await rawProfile(String(req.query.id));
      if(!p||p.authUserId!==user.id)return void res.sendStatus(404);
      return void res.json(await account(prisma,p));
    }
    const rates=await readMatrimonialRates(prisma);
    const isMember=Boolean(await linkedMemberForUser(user)),q=matrimonialQuote(rates,isMember);
    // GOV-03/04: the applicant sees both approved rates and which one applies before signing.
    res.json({fee:q.fee,paid:0,due:q.fee,basis:q.basis,freeUntil:q.freeUntil,isMember,
      schedule:{member:rates.member,nonMember:rates.nonMember,freeUntil:rates.freeNow?rates.freeUntil??null:null,freeOpen:rates.freeNow&&rates.freeOpen,freeScope:rates.freeScope??"all"}});
  }catch(e){next(e);}
});
router.patch("/:id/service-fee",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    const user=(req as any).user,id=String(req.params.id);
    if(!["admin","super_admin"].includes(user.role))return void res.sendStatus(403);
    const {fee,reason,expectedUpdatedAt}=z.object({fee:z.number().int().nonnegative().max(1000000000),reason:z.string().trim().min(5).max(300),expectedUpdatedAt:z.string()}).strict().parse(req.body);
    await prisma.$transaction(async tx=>{
      const p=await rawProfile(id,tx,true);
      if(!p?.isActive||!sameCandidateRevision(expectedUpdatedAt,p.updatedAt))throw caseConflict("Reload the active case.");
      const balance=await account(tx,p);
      const [pending]=await tx.$queryRaw<any[]>`SELECT id FROM "PaymentSubmission" WHERE "sourceType"='matrimonial' AND "sourceRecordId"=${id} AND status='pending' LIMIT 1`;
      const limit=Number(process.env.MATRIMONIAL_ADMIN_DISCOUNT_LIMIT_PKR||0);
      const [first]=await tx.$queryRaw<any[]>`SELECT details FROM "MatrimonialAuditLog" WHERE "profileId"=${id} AND action='service_fee_adjusted' ORDER BY "createdAt" LIMIT 1`;
      const original=first?.details?.original??p.feeAmount;
      const problem=caseFeeChangeError(fee,p.feeAmount,balance.paid,Boolean(pending)||["submitted","recorded"].includes(p.paymentStatus),user.role,original,limit);
      if(problem)throw caseConflict(problem);
      await tx.matrimonial.update({where:{id},data:{feeAmount:fee,status:"pending",showOnPortal:false}});
      await audit(req,"service_fee_adjusted",id,null,{original,previous:p.feeAmount,fee,reason},tx);
    });
    res.json({saved:true});
  }catch(e){next(e);}
});
// Owner decision 2026-12-22: a case fee can be waived only by two people — the Super Admin and a
// Finance officer — one proposes with a reason, the other approves. Amounts already received are kept
// (the remaining balance is waived). Every step is in the append-only matrimonial audit log.
const waiverSide=(role:string)=>role==="super_admin"?"super_admin":["finance_secretary","assistant_finance_secretary"].includes(role)?"finance":null;
async function waiverState(id:string,tx:Prisma.TransactionClient=prisma){
  const [row]=await tx.$queryRaw<any[]>`SELECT id,action,"actorId",details,"createdAt" FROM "MatrimonialAuditLog" WHERE "profileId"=${id} AND action IN ('fee_waiver_proposed','fee_waiver_approved','fee_waiver_declined') ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
  return row?.action==="fee_waiver_proposed"?{pending:{id:row.id,by:row.details?.byName||"",side:row.details?.side,proposerId:row.details?.proposerId,reason:row.details?.reason,at:row.createdAt}}:{pending:null,last:row?{action:row.action,at:row.createdAt}:null};
}
router.get("/fee-waivers/pending",requireFinanceAdmin,async(_req,res,next)=>{try{
  res.set("Cache-Control","private, no-store");
  const rows=await prisma.$queryRaw<any[]>`SELECT DISTINCT ON (l."profileId") l."profileId",l.action,l.details,l."createdAt",m.name,m."feeAmount" FROM "MatrimonialAuditLog" l JOIN "Matrimonial" m ON m.id=l."profileId"
    WHERE l.action IN ('fee_waiver_proposed','fee_waiver_approved','fee_waiver_declined') AND m."isActive" ORDER BY l."profileId",l."createdAt" DESC,l.id DESC`;
  res.json({pending:rows.filter((r:any)=>r.action==="fee_waiver_proposed").map((r:any)=>({profileId:r.profileId,code:profileCode(r.profileId),candidate:r.name,fee:r.feeAmount,due:r.details?.due,paid:r.details?.paid,reason:r.details?.reason,proposedBy:r.details?.byName,side:r.details?.side,at:r.createdAt}))});
}catch(e){next(e);}});
router.get("/:id/fee-waiver",requireFinanceAdmin,async(req,res,next)=>{try{res.set("Cache-Control","private, no-store");res.json(await waiverState(String(req.params.id)));}catch(e){next(e);}});
router.post("/:id/fee-waiver",requireFinanceAdmin,async(req,res,next)=>{
  try{
    const user=(req as any).user,id=String(req.params.id),side=waiverSide(String(user.role));
    if(!side||!user.id)return void res.status(403).json({error:"Only the Super Admin or a Finance officer can propose a fee waiver."});
    const {reason}=z.object({reason:z.string().trim().min(10).max(300)}).strict().parse(req.body);
    await prisma.$transaction(async (tx:Prisma.TransactionClient)=>{
      const p=await rawProfile(id,tx,true);
      if(!p?.isActive)throw caseConflict("Reload the active case.");
      if((await waiverState(id,tx)).pending)throw caseConflict("A waiver proposal is already waiting for approval.");
      const balance=await account(tx,p);
      if(balance.due===0)throw caseConflict("Nothing is due on this case.");
      await audit(req,"fee_waiver_proposed",id,null,{side,proposerId:user.id,byName:user.username||user.email||user.role,reason,feeBefore:p.feeAmount,paid:balance.paid,due:balance.due},tx);
    },{isolationLevel:"Serializable"});
    res.status(201).json({proposed:true});
  }catch(e){if(e instanceof z.ZodError)return void res.status(400).json({error:"Write a reason of at least 10 characters."});next(e);}
});
router.post("/:id/fee-waiver/decision",requireFinanceAdmin,async(req,res,next)=>{
  try{
    const user=(req as any).user,id=String(req.params.id),side=waiverSide(String(user.role));
    const {approve,note}=z.object({approve:z.boolean(),note:z.string().trim().max(300).optional()}).strict().parse(req.body);
    const result=await prisma.$transaction(async (tx:Prisma.TransactionClient)=>{
      const p=await rawProfile(id,tx,true);
      if(!p?.isActive)throw caseConflict("Reload the active case.");
      const {pending}=await waiverState(id,tx);
      if(!pending)throw caseConflict("There is no waiver waiting for a decision.");
      if(!side||!user.id||pending.proposerId===user.id||pending.side===side)throw caseConflict(pending.side==="super_admin"?"A Finance officer must decide this waiver.":"The Super Admin must decide this waiver.",403);
      if(!approve){await audit(req,"fee_waiver_declined",id,null,{proposalId:pending.id,side,note:note||null},tx);return {waived:false};}
      const [pendingReceipt]=await tx.$queryRaw<any[]>`SELECT id FROM "PaymentSubmission" WHERE "sourceType"='matrimonial' AND "sourceRecordId"=${id} AND status='pending' LIMIT 1`;
      if(pendingReceipt)throw caseConflict("Resolve the pending receipt before waiving.");
      const balance=await account(tx,p);
      const fee=balance.paid; // keep what was received; waive the remaining balance
      await tx.matrimonial.update({where:{id},data:{feeAmount:fee}});
      await audit(req,"fee_waiver_approved",id,null,{proposalId:pending.id,side,proposerSide:pending.side,previous:p.feeAmount,fee,waived:p.feeAmount-fee,note:note||null},tx);
      return {waived:true,fee};
    },{isolationLevel:"Serializable"});
    res.json(result);
  }catch(e){if(e instanceof z.ZodError)return void res.status(400).json({error:"Choose approve or decline."});next(e);}
});
const affidavit=z.object({version:z.literal(AFFIDAVIT_VERSION),signerName:z.string().trim().min(3).max(120),relation:z.enum(AFFIDAVIT_RELATIONS),accepted:z.literal(true)}).strict();
const declaration=z.object({timing:z.enum(["now","later"]),fee:z.number().int().nonnegative(),truth:z.literal(true),obligation:z.literal(true),affidavit}).strict();
async function submissionNotice(req:Request,id:string,timing:string){
  // One email to the office for a new file. Finance gets its own only when there is a fee and the family pays it now.
  const [row]=timing==="now"?await prisma.$queryRaw<any[]>`SELECT "feeAmount" FROM "Matrimonial" WHERE id=${id}`:[];
  const finance=timing==="now"&&row?.feeAmount!==0;
  let sent=false,configured=true,team=0;
  try{team=(await alertNewProfile(id)).sent;}catch{console.error("Team alert failed");}
  if(finance){
    const address=await financeReviewRecipient(prisma).catch(()=>undefined);
    configured=z.string().email().safeParse(address).success;
    try{if(configured)sent=(await sendEmail(address!,"Matrimonial review · "+profileCode(id),emailFrame("Matrimonial Help Desk","<p>Reference "+profileCode(id)+" requires finance review. Sign in to the authorized dashboard.</p>"))).sent;}catch{sent=false;}
  }else sent=team>0;
  await audit(req,"application_notification",id,null,{recipient:finance?"finance":"admin",sent,configured}).catch(()=>console.error("Notification audit failed"));
  await audit(req,"team_alert_new_profile",id,null,{sent:team}).catch(()=>{});
}
async function decisionNotice(req:Request,id:string,status:string,owner:string,balance:{fee:number;paid:number;due:number}|null|undefined,wasShared=false){
      const recipient=await authEmail(owner);

      const notice=balance&&balance.due>0?["Matrimonial Help Desk",profileCode(id),new Date().toISOString().slice(0,10),"Service fee PKR "+balance.fee,"Verified PKR "+balance.paid,"Outstanding PKR "+balance.due,
        "Pay the outstanding balance before normal case closure. Sign in for payment instructions. Do not duplicate a payment under review."].join("\n"):"";
      const delivery=recipient?await sendEmail(recipient,"Your matrimonial profile status",emailFrame("Matrimonial profile update",`<p>Your private record <strong>${profileCode(id)}</strong> has a recorded administrative decision. Sign in to view your status. Approval is not publication permission.</p><pre>${notice}</pre>`),balance&&balance.due>0?[{filename:"Fee-statement.pdf",content:feeStatementPdf(profileCode(id),balance),contentType:"application/pdf"}]:[]).catch(()=>({sent:false})):{sent:false};
      await audit(req,"profile_decision_notification",id,null,{status,sent:delivery?.sent===true}).catch(()=>console.error("Decision delivery audit failed"));
      // Approved + candidate allowed group sharing → the team receives the ready WhatsApp group text.
      // The team already has the text when the profile was open before the check.
      if(status==="approved"&&!wasShared){try{const r=await alertShareReady(id);if(r.shareable)await audit(req,"team_alert_share_ready",id,null,{sent:r.sent}).catch(()=>{});}catch{console.error("Share-ready alert failed");}}
}
type NotificationKind="application_notification"|"profile_decision_notification";
async function latestNotification(tx:Prisma.TransactionClient,id:string,kind:NotificationKind){
  const [row]=await tx.$queryRaw<any[]>`SELECT id,details,"createdAt" FROM "MatrimonialAuditLog" WHERE "profileId"=${id} AND action=${kind} ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
  if(!row)return null;
  return {kind,version:row.id,sent:row.details?.sent===true,recipient:row.details?.recipient||"candidate",
    status:row.details?.status,configured:row.details?.configured!==false,at:row.createdAt};
}
router.get("/:id/notices",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    const id=String(req.params.id);
    const rows=await Promise.all([latestNotification(prisma,id,"application_notification"),latestNotification(prisma,id,"profile_decision_notification")]);
    res.set("Cache-Control","private, no-store").json(rows.filter(Boolean));
  }catch(e){next(e)}
});
router.post("/:id/notices",requireMatrimonialAdmin,async(req,res,next)=>{
  const parsed=z.object({kind:z.enum(["application_notification","profile_decision_notification"]),version:z.string().min(1).max(100)}).strict().safeParse(req.body);
  if(!parsed.success)return void res.sendStatus(400);
  if(!["admin","super_admin"].includes((req as any).user.role))return void res.sendStatus(403);
  const {kind,version}=parsed.data,id=String(req.params.id);
  try{
    const job=await prisma.$transaction(async tx=>{
      const p=await rawProfile(id,tx,true);
      const last=await latestNotification(tx,id,kind);
      if(!p?.isActive||!last||last.sent||last.version!==version)throw caseConflict("Refresh the case before retrying.");
      const decision=kind==="profile_decision_notification";
      const timing=p.profileData?.declaration?.timing;
      if(decision?(!["approved","rejected"].includes(p.status)||p.status!==last.status):
         (p.status!=="pending"||last.recipient!==(timing==="now"?"finance":"admin")))
        throw caseConflict("This notification is no longer current.");
      const [recent]=await tx.$queryRaw<any[]>`SELECT id FROM "MatrimonialAuditLog" WHERE "profileId"=${id} AND action='notice_retry' AND "createdAt">now()-interval '5 minutes' LIMIT 1`;
      if(recent)throw caseConflict("Retry recorded. Wait five minutes before trying again.");
      await audit(req,"notice_retry",id,null,{kind,version},tx);
      return {decision,timing,p,balance:decision&&p.status==="approved"?await account(tx,p):null};
    });
    if(job.decision)await decisionNotice(req,id,job.p.status,job.p.authUserId,job.balance);
    else await submissionNotice(req,id,job.timing);
    res.json(await latestNotification(prisma,id,kind));
  }catch(e){next(e)}
});
// A photo can be added only by the account that uploaded it, so a file number alone never opens someone else's picture.
async function saveGallery(tx:Prisma.TransactionClient,id:string,userId:string,next:{url:string;show:"both"|"hold"}[]){
  const [row]=await tx.$queryRaw<any[]>`SELECT "profileData" FROM "Matrimonial" WHERE id=${id} FOR UPDATE`;
  const before=readGallery(row?.profileData);
  for(const x of next.filter(n=>!before.some(b=>b.url===n.url))){
    const fileId=x.url.slice(PRIVATE_FILE_PREFIX.length);
    const own=await tx.$queryRaw<any[]>`SELECT f.id FROM "StoredFile" f WHERE f.id=${fileId} AND f.category='matrimonial-photo' AND f."mimeType" LIKE 'image/%' AND EXISTS (SELECT 1 FROM "MatrimonialAuditLog" a WHERE a.action='private_file_uploaded' AND a."actorId"=${userId} AND a.details->>'fileId'=${fileId})`;
    if(!own.length)throw Object.assign(new Error("One photo could not be used. Please upload it again."),{status:400});
  }
  const gallery=mergeGallery(next,before);
  await tx.$executeRaw`UPDATE "Matrimonial" SET "profileData"=COALESCE("profileData",'{}'::jsonb)||jsonb_build_object('gallery',${JSON.stringify(gallery)}::jsonb) WHERE id=${id}`;
  return gallery;
}
const PhotosSchema=z.object({main:z.enum(["both","hold","ask"]),gallery:GallerySchema,focus:FocusSchema.optional()}).strict();
router.post("/mine/:id/photos",requireMember,candidateAccount,async(req,res,next)=>{
  try{
    const user=(req as any).user,id=String(req.params.id),input=PhotosSchema.safeParse(req.body);
    if(!input.success)return void res.status(400).json({error:input.error.issues[0]?.message||"Check the photos and try again."});
    const gallery=await prisma.$transaction(async tx=>{
      const p=await rawProfile(id,tx,true);
      if(!p||p.authUserId!==user.id||!p.isActive)throw Object.assign(new Error("Candidate profile not found for this account."),{status:404});
      const saved=await saveGallery(tx,id,user.id,input.data.gallery),photoVisibility={both:"mutual_interest",ask:"ask_each",hold:"admin_only"}[input.data.main];
      await tx.$executeRaw`UPDATE "Matrimonial" SET "privacyData"=COALESCE("privacyData",'{}'::jsonb)||jsonb_build_object('photoVisibility',${photoVisibility}::text),"updatedAt"=now() WHERE id=${id}`;
      if(input.data.focus)await tx.$executeRaw`UPDATE "Matrimonial" SET "profileData"=COALESCE("profileData",'{}'::jsonb)||jsonb_build_object('photoFocus',${JSON.stringify(input.data.focus)}::jsonb) WHERE id=${id}`;
      // "Later" becomes "now": open the photo in introductions both families already accepted, if the other side allows photos too.
      if(input.data.main==="both"){
        const me=await rawProfile(id,tx),open=await tx.$queryRaw<any[]>`SELECT id,"requesterProfileId","targetProfileId" FROM "MatrimonialMatchRequest" WHERE status='accepted' AND ("requesterProfileId"=${id} OR "targetProfileId"=${id}) AND "photoAccessStatus" IS DISTINCT FROM 'released'`;
        for(const r of open){
          const other=await rawProfile(r.requesterProfileId===id?r.targetProfileId:r.requesterProfileId,tx);
          if(me&&other&&await photosAgreed(r.id,me,other,tx))await tx.$executeRaw`UPDATE "MatrimonialMatchRequest" SET "photoAccessStatus"='released',"photoReleasedAt"=now(),"updatedAt"=now() WHERE id=${r.id}`;
        }
      }
      await audit(req,"candidate_photos_updated",id,null,{main:input.data.main,count:saved.length,shown:saved.filter(x=>x.show==="both").length},tx);
      return saved;
    });
    res.json({saved:true,main:input.data.main,gallery});
  }catch(e:any){if(e?.status)return void res.status(e.status).json({error:e.message});next(e);}
});
router.post("/:id/photo-check",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    const id=String(req.params.id),input=z.object({url:z.string().max(200),ok:z.boolean()}).strict().safeParse(req.body);
    if(!input.success)return void res.status(400).json({error:"Choose a photo."});
    const gallery=await prisma.$transaction(async tx=>{
      const p=await rawProfile(id,tx,true),list=readGallery(p?.profileData);
      if(!p||!list.some(x=>x.url===input.data.url))throw Object.assign(new Error("This photo is no longer in the file. Reload the page."),{status:409});
      const next=input.data.ok?list.map(x=>x.url===input.data.url?{...x,checked:true}:x):list.filter(x=>x.url!==input.data.url);
      await tx.$executeRaw`UPDATE "Matrimonial" SET "profileData"="profileData"||jsonb_build_object('gallery',${JSON.stringify(next)}::jsonb),"updatedAt"=now() WHERE id=${id}`;
      await audit(req,input.data.ok?"candidate_photo_checked":"candidate_photo_removed",id,null,{fileId:input.data.url.slice(PRIVATE_FILE_PREFIX.length)},tx);
      return next;
    });
    res.json({saved:true,gallery});
  }catch(e:any){if(e?.status)return void res.status(e.status).json({error:e.message});next(e);}
});
// Saved profiles belong to the signed-in account, so they appear on every phone. Nobody else is told or can read them.
const SAVED_TYPE="rishta_saved",SavedCodes=z.array(z.string().regex(/^AAF-MAT-[0-9A-F]{8}$/)).max(200);
const savedCodes=(data:any)=>{const r=SavedCodes.safeParse(data?.codes);return r.success?r.data:[];};
router.get("/saved",requireMember,async(req,res,next)=>{res.set("Cache-Control","private, no-store");try{
  const id=(req as any).user?.id;if(!id)return void res.json({codes:[]});
  const row=await prisma.formDraft.findUnique({where:{authUserId_formType:{authUserId:id,formType:SAVED_TYPE}}});res.json({codes:savedCodes(row?.data)});
}catch(e){next(e);}});
router.put("/saved",requireMember,async(req,res,next)=>{res.set("Cache-Control","private, no-store");try{
  const id=(req as any).user?.id,input=z.object({codes:SavedCodes}).strict().safeParse(req.body);
  if(!id)return void res.status(403).json({error:"Sign in with your own account to save profiles."});
  if(!input.success)return void res.status(400).json({error:"The profile could not be saved."});
  const codes=[...new Set(input.data.codes)],key={authUserId:id,formType:SAVED_TYPE},values={data:{codes},status:"submitted",completion:100};
  await prisma.formDraft.upsert({where:{authUserId_formType:key},create:{...key,...values},update:values});res.json({codes});
}catch(e){next(e);}});
// A member's file is approved and open when it is sent; every other file waits for the office (readApprovalRule).
// It also waits when the office holds it, the approved fee schedule asks for payment first, or one account already has many files (a brake on made-up profiles).
const OPEN_FILES_PER_ACCOUNT=5;
async function mayOpenAtOnce(existing:any,held:unknown,fee:number,account:string):Promise<boolean>{
  if(held||["rejected","unable_to_verify"].includes(existing?.verificationStatus))return false;
  if(mandatoryFeeOutstanding(feeBlocksApproval(await readMatrimonialRates(prisma)),fee,existing?.paymentStatus||"pending"))return false;
  if(existing)return true;
  const [row]=await prisma.$queryRaw<any[]>`SELECT count(*)::int AS n FROM "Matrimonial" WHERE "authUserId"=${account} AND "isActive"=true`;
  return Number(row?.n||0)<OPEN_FILES_PER_ACCOUNT;
}
async function openingOf(existing:any,held:unknown,privacy:any,fee:number,user:any){
  const member=await linkedMemberForUser(user);
  const [active]=member?await prisma.$queryRaw<any[]>`SELECT id FROM "Member" WHERE id=${member.id} AND status='approved' AND NOT "isArchived"`:[];
  const pass=await mayOpenAtOnce(existing,held,fee,user.id)?noApprovalFor(await readApprovalRule(prisma),active?.id):null;
  // A paused file is approved but stays hidden until the family shows it again.
  return {pass,status:held&&existing?.status==="rejected"?"pending":pass?"approved":"pending",open:Boolean(pass)&&!privacy?.pausedAt};
}
/** Records why the file needs no approval, or removes an old record; a changed CNIC, name, age or photo also ends the earlier check. */
async function recordOpening(tx:Prisma.TransactionClient,req:Request,id:string,pass:ReturnType<typeof noApprovalFor>,recheck:boolean){
  await tx.$executeRaw`UPDATE "Matrimonial" SET "profileData"=(COALESCE("profileData",'{}'::jsonb)-'noApproval')||${JSON.stringify(pass?{noApproval:pass}:{})}::jsonb,"verificationStatus"=CASE WHEN ${recheck}::boolean AND "verificationStatus" IN ('identity_checked','committee_verified') THEN 'unverified' ELSE "verificationStatus" END WHERE id=${id}`;
  if(pass)await audit(req,"approval_not_needed_v1",id,null,pass,tx);
}
router.post("/submit",requireMember,candidateAccount,validate(MatrimonialSchema),async(req,res,next)=>{try{const body=req.body,user=(req as any).user,member=await linkedMemberForUser(user),existing=body.profileId?await rawProfile(body.profileId):null;if(body.profileId&&(!existing||existing.authUserId!==user.id))return void res.status(404).json({error:"Candidate profile not found for this account."});// GOV-03/09: own file, or a relative's file that waits for the office to speak to the candidate.
const guardian=isGuardianRelation(body.relationToCandidate),source=guardian?"guardian_service":"self_service";
if((!guardian&&body.relationToCandidate!=="Self")||(body.applicationSource!==undefined&&body.applicationSource!==source))return void res.status(400).json({error:"Choose who this form is for."});
if(existing&&!["self_service","guardian_service"].includes(existing.applicationSource))return void res.status(409).json({error:"Legacy case ownership must be reconciled separately. Please contact the office."});
if(existing&&(existing.applicationSource!==source||(existing.relationToCandidate||"Self")!==body.relationToCandidate))return void res.status(409).json({error:"Who this file is for cannot be changed after it is sent. Please contact the office."});
for(const key of SERVER_OWNED_PROFILE_KEYS)delete body.profileData[key];
// A pause by the family and a hold by the office stay in force when the form is sent again. A withdrawn consent ends with the new consent.
for(const key of ["pausedAt","officeHold","consentWithdrawnAt"])delete body.privacyData[key];
const held=existing&&(existing.status==="rejected"||existing.privacyData.officeHold===true);
if(existing?.privacyData.pausedAt)body.privacyData.pausedAt=existing.privacyData.pausedAt;
if(held)body.privacyData.officeHold=true;
if(guardian){
  const family=GuardianSchema.safeParse(body.profileData.guardian);
  if(!family.success)return void res.status(400).json({error:"Write the candidate's phone number and tick that the candidate knows about this form."});
  if(jsonValue(existing?.profileData).officeConsent?.agreed===false)return void res.status(409).json({error:"The candidate did not agree to this file. Please contact the office."});
  // Declared by the relative by name in the affidavit below; recorded as such, never as the candidate's own click.
  body.profileData.guardian=family.data;body.candidateConsent=true;
}else{
  delete body.profileData.guardian;
  if(body.candidateConsent!==true)return void res.status(409).json({error:"The candidate must tick the consent box."});
}
body.applicationSource=source;
// The signed declaration (version 3) authorises the Anjuman to publish the basic facts, so the browser does not decide this.
Object.assign(body.privacyData,{shareGroup:true,shareInstitution:true,shareAgeRange:true,sharePreferences:true,broadLocation:true,showHeight:true,sharingAnswer:{answer:"yes",basis:"declaration",noticeVersion:LISTING_NOTICE_VERSIONS[0],at:new Date().toISOString()}});
body.profileData.photoFocus=readFocus(body.profileData);
const cv=body.profileData.cvUrl;
if(!cv)delete body.profileData.cvUrl;
else if(!PHOTO_URL.test(String(cv))||(cv!==jsonValue(existing?.profileData).cvUrl&&!await uploadedBy(user.id,String(cv).slice(PRIVATE_FILE_PREFIX.length))))return void res.status(400).json({error:"Please upload the CV again."});
const photos=(body.additionalPhotos||[]).filter((s:string)=>s&&!s.startsWith("data:"));const feePolicy=existing?null:await readMatrimonialRates(prisma);const feeAmount=existing?.feeAmount??matrimonialQuote(feePolicy!,Boolean(member)).fee;const signed=declaration.safeParse(body.profileData?.declaration);
const unspecified=unspecifiedOther(body);if(unspecified)return void res.status(400).json({error:"Specify the Other value for "+unspecified+"."});
if(signed.success&&guardian===(signed.data.affidavit.relation==="Self"))return void res.status(400).json({error:guardian?"Sign the affidavit as father, mother, brother, sister or guardian.":"The candidate must sign the affidavit personally."});
if(!signed.success||signed.data.fee!==feeAmount)return void res.status(409).json({error:"Review the current fee and complete the declaration."});
// GOV-03/09: the optional lawyer request is checked here and kept private in the case file.
const wantsLawyer=body.legalAssistanceRequested===true,askedBefore=jsonValue(existing?.profileData).legalAssistanceRequested===true;
let legalTopic:LegalTopic|undefined;
if(!wantsLawyer)delete body.profileData.legalRequest;
else if(body.profileData.legalRequest!==undefined){
  const legal=LegalRequestSchema.safeParse(body.profileData.legalRequest);
  if(!legal.success)return void res.status(400).json({error:"Please open the lawyer request again, choose what you need and tick the agreement."});
  body.profileData.legalRequest=legal.data;legalTopic=legal.data.topic;
}
body.profileData.declaration={...signed.data,version:"68.1",at:new Date().toISOString(),actor:user.id};
const opening=await openingOf(existing,held,body.privacyData,feeAmount,user);
const data:any={name:body.name,gender:body.gender,age:body.age,city:body.city,education:body.education,profession:body.profession,familyBackground:body.familyBackground||"",requirements:body.requirements||"",contact:body.contact,photoUrl:body.photoUrl||null,paymentProofUrl:(feeAmount===0?existing?.paymentProofUrl:body.paymentProofUrl)||null,additionalPhotos:JSON.stringify(photos),authUserId:user.id,applicantType:member?"member":"non_member",feeAmount,relationToCandidate:body.relationToCandidate||"Self",status:opening.status,paymentStatus:existing&&paymentCleared(existing.paymentStatus)?existing.paymentStatus:body.paymentProofUrl&&feeAmount!==0?"submitted":"pending",showOnPortal:opening.open,isFeatured:false};const savedBase=await prisma.$transaction(async tx=>{
  if(existing){
    const locked=await rawProfile(existing.id,tx,true);
    if(!locked?.isActive||locked.authUserId!==user.id||locked.feeAmount!==feeAmount||
       !sameCandidateRevision(new Date(existing.updatedAt).toISOString(),locked.updatedAt))
      throw caseConflict("Case changed. Reload and review the latest fee.");
    if(locked.paymentStatus==="partial"&&locked.paymentProofUrl===body.paymentProofUrl)data.paymentStatus="partial";
  }
  const savedBase=existing?await tx.matrimonial.update({where:{id:existing.id},data}):await tx.matrimonial.create({data});const familyConsent=guardian?{agreed:true,basis:"family_declaration",by:user.id,relation:signed.data.affidavit.relation,version:signed.data.affidavit.version,at:new Date().toISOString()}:null;
  await writeExtendedProfile(savedBase.id,body,req,false,tx,false,familyConsent);await recordOpening(tx,req,savedBase.id,opening.pass,Boolean(existing)&&!sameIdentity(existing,{...body,photoUrl:body.photoUrl||null}));if(body.gallery!==undefined)await saveGallery(tx,savedBase.id,user.id,body.gallery);const draftType=`matrimonial:${savedBase.id}`;await tx.formDraft.upsert({where:{authUserId_formType:{authUserId:user.id,formType:draftType}},update:{data:{...body,profileId:savedBase.id},status:"submitted",completion:100,paymentStatus:data.paymentStatus,submittedAt:new Date()},create:{authUserId:user.id,formType:draftType,data:{...body,profileId:savedBase.id},completion:100,status:"submitted",paymentStatus:data.paymentStatus,submittedAt:new Date()}});await audit(req,existing?"profile_resubmitted":"profile_submitted",savedBase.id,null,{applicantType:data.applicantType,relationToCandidate:data.relationToCandidate,profileCompleteness:matrimonialProfileCompleteness(body),feeAmount,feePolicyVersion:feePolicy?.version||"existing_quote_preserved"},tx);
  await audit(req,"candidate_declaration",savedBase.id,null,body.profileData.declaration,tx);
  // The finished "new" draft is closed (kept, not deleted) so the next new form does not reopen this candidate.
  if(!existing)await tx.formDraft.updateMany({where:{authUserId:user.id,formType:"matrimonial:new",status:"incomplete"},data:{status:"submitted",submittedAt:new Date()}});
  return savedBase;
});
await submissionNotice(req,savedBase.id,signed.data.timing);
if(wantsLawyer&&!askedBefore){try{const r=await alertLegalRequest(savedBase.id,legalTopic);await audit(req,"legal_request_alert",savedBase.id,null,{sent:r.sent,topic:legalTopic||null,disclosureAuthorized:false}).catch(()=>{});}catch{console.error("Legal request alert failed");}}
res.status(existing?200:201).json(await rawProfile(savedBase.id));}catch(e){next(e);}});
router.post("/admin",requireMatrimonialAdmin,validate(AdminCreateSchema),async(req,res,next)=>{try{const b=req.body;const unspecified=unspecifiedOther(b);if(unspecified)return void res.status(400).json({error:"Specify the Other value for "+unspecified+"."});
  if (b.paymentStatus==="partial"||paymentCleared(b.paymentStatus)) return void res.status(409).json({error:"Save a pending profile and submit its proof to Finance before approval."});
  if(b.verificationStatus!==undefined&&!["unverified","pending"].includes(b.verificationStatus))return void res.status(409).json({error:"Create the case before recording an official verification outcome."});
  const feePolicy=await readMatrimonialRates(prisma);const approvedMember=b.approvedMemberNo?await prisma.member.findFirst({where:{memberNo:{equals:b.approvedMemberNo,mode:"insensitive"},status:"approved"},select:{id:true}}):null;
  if(b.approvedMemberNo&&!approvedMember)return void res.status(409).json({error:"Approved member number was not found. Confirm the office membership record."});
  const quotedFee=matrimonialQuote(feePolicy,Boolean(approvedMember)).fee;
  if((b.status==="approved"||b.showOnPortal)&&mandatoryFeeOutstanding(feeBlocksApproval(feePolicy),quotedFee,b.paymentStatus))return void res.status(409).json({error:MANDATORY_FEE_MESSAGE});
  if(b.status==="approved"&&!b.candidateConsent)return void res.status(409).json({error:"Record candidate/guardian consent before approval."});if(b.showOnPortal&&b.status!=="approved")return void res.status(409).json({error:"Approve the profile before enabling matching."});if((b.status==="approved"||b.showOnPortal)&&!paymentCleared(b.paymentStatus))return void res.status(409).json({error:"Payment must be received/verified before approval or matching visibility."});const base=await prisma.matrimonial.create({data:{name:b.name,gender:b.gender,age:b.age,city:b.city,education:b.education,profession:b.profession,familyBackground:b.familyBackground||"",requirements:b.requirements||"",contact:b.contact,photoUrl:b.photoUrl||null,paymentProofUrl:quotedFee===0?null:b.paymentProofUrl||null,additionalPhotos:JSON.stringify((b.additionalPhotos||[]).filter(Boolean)),applicantType:"admin_client",feeAmount:quotedFee,relationToCandidate:b.relationToCandidate||"Self",status:b.status,paymentStatus:quotedFee===0?"pending":b.paymentStatus,showOnPortal:b.showOnPortal,isFeatured:b.isFeatured,adminNote:b.adminNote||"Entered by matrimonial manager/admin."}});await writeExtendedProfile(base.id,{...b,applicationSource:"admin_manual"},req,true);if(b.verificationStatus)await prisma.$executeRaw`UPDATE "Matrimonial" SET "verificationStatus"=${b.verificationStatus} WHERE "id"=${base.id}`;let opened=false;
  // The member number given by the officer decides whether this file needs an approval.
  const pass=noApprovalFor(await readApprovalRule(prisma),approvedMember?.id);if(pass)await recordOpening(prisma,req,base.id,pass,false);
  // GOV-03/09: the officer names who told the office that the candidate agrees. The record is written here, never by the browser.
  if(b.officeConsent&&b.candidateConsent&&isAdultCandidateAge(b.age)){
    const at=new Date().toISOString(),user=(req as any).user,share=jsonValue(b.privacyData).shareGroup===true;
    const consent={agreed:true,method:"office_entry",told:b.officeConsent.told,by:user.id,role:user.role,at,shareIntroduction:share};
    opened=b.status==="pending"&&Boolean(pass)&&!mandatoryFeeOutstanding(feeBlocksApproval(feePolicy),quotedFee,b.paymentStatus);
    await prisma.$executeRaw`UPDATE "Matrimonial" SET "profileData"=COALESCE("profileData",'{}'::jsonb)||jsonb_build_object('officeConsent',${JSON.stringify(consent)}::jsonb),
      "privacyData"=COALESCE("privacyData",'{}'::jsonb)||jsonb_build_object('sharingAnswer',${JSON.stringify({answer:share?"yes":"no",noticeVersion:LISTING_NOTICE_VERSIONS[0],at,recordedBy:"office"})}::jsonb),"showOnPortal"=${opened},status=CASE WHEN ${opened}::boolean THEN 'approved' ELSE status END WHERE id=${base.id}`;
    await audit(req,"office_candidate_consent_v1",base.id,null,consent);
  }
  await audit(req,"admin_profile_created",base.id,null,{relationToCandidate:b.relationToCandidate||"Self",profileCompleteness:matrimonialProfileCompleteness(b),feeAmount:quotedFee,feePolicyVersion:feePolicy.version,approvedMemberId:approvedMember?.id||null});await submissionNotice(req,base.id,"office");res.status(201).json(await rawProfile(base.id));}catch(e){next(e);}});
router.put("/mine/:id",requireMember,candidateAccount,validate(MatrimonialSchema.partial()),async(req,res,next)=>{try{const user=(req as any).user,id=String(req.params.id),current=await rawProfile(id);if(!current||current.authUserId!==user.id)return void res.status(404).json({error:"Candidate profile not found for this account."});if(current.relationToCandidate!=="Self"||current.applicationSource!=="self_service"||(req.body.relationToCandidate!==undefined&&req.body.relationToCandidate!=="Self")||(req.body.applicationSource!==undefined&&req.body.applicationSource!=="self_service"))return void res.status(409).json({error:"Representative edits require separately verified delegation."});const body={...current,...req.body,profileId:id,privacyData:{...current.privacyData,...jsonValue(req.body.privacyData),...Object.fromEntries(["pausedAt","officeHold","consentWithdrawnAt"].map(k=>[k,current.privacyData[k]]).filter(([,v])=>v!==undefined))}},opening=await openingOf(current,current.status==="rejected"||current.privacyData.officeHold===true,current.privacyData,current.feeAmount,user),data:any={status:opening.status,isFeatured:false,showOnPortal:opening.open};for(const k of ["name","gender","age","city","education","profession","familyBackground","requirements","contact","photoUrl","paymentProofUrl","relationToCandidate"] as const)if(req.body[k]!==undefined)data[k]=req.body[k];if(req.body.additionalPhotos!==undefined)data.additionalPhotos=JSON.stringify((req.body.additionalPhotos||[]).filter(Boolean));const paymentProofChanged=Boolean(req.body.paymentProofUrl)&&req.body.paymentProofUrl!==current.paymentProofUrl;if(!paymentCleared(current.paymentStatus)&&req.body.paymentProofUrl)data.paymentStatus="submitted";await prisma.matrimonial.update({where:{id},data});await writeExtendedProfile(id,body,req,false);await recordOpening(prisma,req,id,opening.pass,!sameIdentity(current,body));await audit(req,"owner_profile_updated",id,null,{returnedToReview:!opening.pass,profileCompleteness:matrimonialProfileCompleteness(body),paymentProofChanged});await sendEmail(MASTER_EMAIL,`ACTION REQUIRED · Matrimonial profile resubmitted: ${profileCode(id)}`,emailFrame("Matrimonial profile resubmitted",`<p>A matrimonial profile has been resubmitted for review.</p><p>Reference: <strong>${profileCode(id)}</strong></p><p>Sign in to the authorized Matrimonial Help Desk dashboard to review the update.</p>`)).catch(()=>console.error("Matrimonial resubmission notification failed"));res.json(await rawProfile(id));}catch(e:any){if(e.code==="P2025")return void res.status(404).json({error:"Candidate profile not found"});next(e);}});

// The number on a card or in its QR code. Only a card that is public right now can be reached this way.
async function publicProfileByCode(code:string){
  const rows=await prisma.$queryRaw<any[]>`SELECT * FROM "Matrimonial" WHERE upper(substring(replace("id",'-','') from 1 for 8))=${code.slice(8)} AND "isActive"=true AND "status" IN ('approved','pending') AND "showOnPortal"=true LIMIT 2`;
  const p=rows.length===1?fullProfile(rows[0]):null;return p&&publicShareAllowed(p)?p:null;
}
router.post("/match-requests",requireMember,candidateAccount,validate(MatchRequestSchema),async(req,res,next)=>{try{
  const user=(req as any).user,own=await rawProfile(req.body.requesterProfileId),target=req.body.targetProfileCode?await publicProfileByCode(req.body.targetProfileCode):await rawProfile(req.body.targetProfileId);
  const accountId = user.id;
  if (!accountId || !own || own.authUserId !== accountId) return void res.status(403).json({ error: "The requester profile does not belong to your account." });
  if (!openPair(own,target)) {
    return void res.status(403).json({ error: "These profiles are unavailable for a request." });
  }
  if(!target)return void res.status(404).json({error:"The selected profile is not currently available."});
  if(target.id===own.id||target.gender===own.gender)return void res.status(400).json({error:"This profile cannot be requested as a match."});
  if(await prisma.matrimonialMatchRequest.count({where:{requesterAuthUserId:user.id,createdAt:{gt:new Date(Date.now()-86400000)}}})>=INTEREST_LIMIT_PER_DAY)return void res.status(429).json({error:"You can send 10 interests in one day. Please try again tomorrow. · ایک دن میں ۱۰ درخواستیں بھیجی جا سکتی ہیں۔"});
  const active=await prisma.matrimonialMatchRequest.findFirst({where:{OR:[{requesterProfileId:own.id,targetProfileId:target.id},{requesterProfileId:target.id,targetProfileId:own.id}],status:{in:["pending_admin","awaiting_target","accepted"]}}});
  if(active)return void res.status(409).json({error:"A match request between these profiles is already active."});
  const c=matrimonialCompatibility(own,target);
  if(c.eligible===false)return void res.status(409).json({error:"This match has a must-have conflict and cannot be sent as an interest."});
  const automatic=own.privacyData?.privateIntro===true||target.privacyData?.privateIntro===true;
  if(automatic&&(!ready(own)||!ready(target)))return void res.status(409).json({error:"Both files must be open and ready for private introductions."});
  // The request goes straight to the other family (owner decision, 25 Dec 2026). The office sees it in its list by itself.
  const direct=Boolean(target.authUserId);
  const created=await prisma.$transaction(async tx=>{
    {
      const locked=await tx.$queryRaw<any[]>`SELECT * FROM "Matrimonial" WHERE id IN (${own.id},${target.id}) ORDER BY id FOR UPDATE`;
      if(locked.length!==2||!openPair(locked[0],locked[1])||locked.some(p=>(automatic&&!ready(p))||p.authUserId!==(p.id===own.id?own:target).authUserId)||matrimonialCompatibility(locked[0],locked[1]).eligible===false)return null;
      const existing=await tx.matrimonialMatchRequest.findFirst({where:{OR:[{requesterProfileId:target.id,targetProfileId:own.id},{requesterProfileId:own.id,targetProfileId:target.id}],status:{in:["pending_admin","awaiting_target","accepted"]}}});
      if(existing)return null;
    }
    const created=await tx.matrimonialMatchRequest.create({data:{requesterAuthUserId:user.id,requesterProfileId:own.id,targetProfileId:target.id,requesterMessage:automatic?null:req.body.requesterMessage||null,status:automatic||direct?"awaiting_target":"pending_admin",adminApprovedAt:null,adminNote:automatic?"Private introduction":direct?"Sent by one family to the other. The office is not a step in between.":"The other family has no account. The office tells them about this request."}});
  await tx.$executeRaw`UPDATE "MatrimonialMatchRequest" SET "requesterToTargetScore"=${c.requesterToTargetScore},"targetToRequesterScore"=${c.targetToRequesterScore},"mutualScore"=${c.mutualScore},"scoreConfidence"=${c.scoreConfidence},"scoreBreakdown"=${JSON.stringify(c.breakdown)}::jsonb WHERE "id"=${created.id}`;
    if(automatic)await tx.$executeRaw`UPDATE "MatrimonialMatchRequest" SET "privateIntro"=true WHERE id=${created.id}`;
    return created;
  });
  if(!created)return void res.status(409).json({error:"Refresh before requesting another introduction."});
  if(automatic){
    await audit(req,"private_intro_requested",own.id,created.id);
    const delivered=await Promise.all([notifyIntro(await authEmail(target.authUserId)),notifyIntro(MASTER_EMAIL)]);
    return void res.status(201).json({id:created.id,status:created.status,target:anonymizedProfile(target),mailFailed:delivered.includes(false)});
  }
  if(direct){
    await audit(req,"interest_sent_to_family",own.id,created.id,{targetProfileId:target.id,mutualScore:c.mutualScore,categoryScores:c.breakdown.categoryScores});
    const to=await authEmail(target.authUserId);
    if(to)await sendEmail(to,"A family is interested in your matrimonial file",emailFrame("New request",`<p>A family is interested in your file <strong>${profileCode(target.id)}</strong>. Their file number is <strong>${profileCode(own.id)}</strong>.</p><p>Please sign in and answer yes or no. If you say yes, both families can see each other's profile. If you say no, nothing private is shown.</p><p><a href="${portal}">See the request</a></p>`)).catch(console.error);
    return void res.status(201).json({id:created.id,status:created.status,target:anonymizedProfile(target),...c});
  }
  await audit(req,"interest_requested_pending_admin",own.id,created.id,{targetProfileId:target.id,mutualScore:c.mutualScore,categoryScores:c.breakdown.categoryScores,targetHasPortal:Boolean(target.authUserId)});
  await sendEmail(MASTER_EMAIL,`Please tell the family: ${profileCode(own.id)} → ${profileCode(target.id)}`,emailFrame("The other family has no account",`<p>A family sent a request to a file that the office entered. That family has no account, so the office must tell them.</p><p><strong>${profileCode(own.id)} → ${profileCode(target.id)}</strong> · mutual compatibility <strong>${c.mutualScore}%</strong> · confidence <strong>${c.scoreConfidence}</strong>.</p><p>Open Matrimonial, Interests.</p>`)).catch(console.error);
  res.status(201).json({id:created.id,status:created.status,target:anonymizedProfile(target),...c});
}catch(e:any){if(e?.code==="P2002")return void res.status(409).json({error:"This match request already exists."});next(e);}});

const portal="https://anjumanearaian.org/matrimonial/requests";
async function notifyIntro(address:string) {
  try {
    const result=await sendEmail(address,"Private introduction update",emailFrame("Private update",
      `<p>Please sign in to review your introduction. Do not reply with personal information.</p><p><a href="${portal}">Review privately</a></p>`));
    return result.sent;
  } catch { return false; }
}
const introInput=z.object({action:z.enum(["read","photoOn","photoOff","showPhoto","note","allow","withdraw","propose","confirm","cancel","close","finish"]),value:z.string().trim().max(600).default("")}).strict();
router.post("/match-requests/:id/family",requireMember,candidateAccount,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try {
    const parsed=introInput.safeParse(req.body);
    if(!parsed.success)return void res.status(400).json({error:"Invalid action."});
    const {action,value}=parsed.data, me=(req as any).user.id,id=String(req.params.id);
    const result=await prisma.$transaction(async tx=>{
      const [r]=await tx.$queryRaw<any[]>`SELECT * FROM "MatrimonialMatchRequest" WHERE id=${id} AND "privateIntro" AND status='accepted' FOR UPDATE`;
      if(!r)return;
      const people=await tx.$queryRaw<any[]>`SELECT p.*,a.email AS "accountEmail",a."verifiedAt" FROM "Matrimonial" p JOIN "AuthUser" a ON a.id=p."authUserId" WHERE p.id IN (${r.requesterProfileId},${r.targetProfileId}) ORDER BY p.id FOR UPDATE OF p,a`;
      const own=people.find(p=>p.authUserId===me),peer=people.find(p=>p.authUserId!==me);
      if(!own||!peer||people.find(p=>p.id===r.requesterProfileId)?.authUserId!==r.requesterAuthUserId)return;
      const available=people.every(p=>ready(p)&&(!p.email||p.email.trim().toLowerCase()===p.accountEmail.toLowerCase())&&p.verifiedAt&&z.string().email().safeParse(p.accountEmail).success);
      if(!available&&!["withdraw","photoOff","close","finish"].includes(action))return;
      const key=binding(people.map(p=>({...p,email:p.accountEmail})));
      const events=await tx.$queryRaw<EventRow[]>`SELECT "actorId",action,payload,stamp FROM "FamilyIntroEvent" WHERE "requestId"=${id} ORDER BY id DESC`;
      const state=()=>summarize(events,me,peer.authUserId,key);
      const mayOffer=(p:any)=>p.privacyData?.photoVisibility==="mutual_interest"&&String(p.photoUrl||"").startsWith(PRIVATE_FILE_PREFIX);
      if(action==="photoOn"&&!mayOffer(own))return;
      if(action!=="read"&&action!=="showPhoto"){
        if(!validChange(state(),action,value,Date.now())&&action!=="withdraw")return;
        if(action==="withdraw"&&events.find(e=>e.actorId===me&&["allow","withdraw"].includes(e.action))?.action!=="allow")return;
        if(!["withdraw","photoOff","close","finish"].includes(action)&&events.filter(e=>e.actorId===me&&Date.now()-e.stamp.getTime()<3600000).length>=12)return;
        const payload=["close","finish"].includes(action)?(["withdrawn","no_fit","married_reported","privacy","other"].includes(value)?value:"undisclosed"):["allow","photoOn"].includes(action)?key:["note","propose","confirm"].includes(action)?value:"";
        await tx.$executeRaw`INSERT INTO "FamilyIntroEvent" ("requestId","actorId",action,payload) VALUES (${id},${me},${action},${payload})`;
        events.unshift({actorId:me,action,payload,stamp:new Date()});
        if(action==="close"||action==="finish"){
          await tx.matrimonialMatchRequest.update({where:{id},data:{status:"closed"}});
          if(action==="finish"){
            await tx.matrimonial.update({where:{id:own.id},data:{showOnPortal:false}});
            await tx.matrimonialMatchRequest.updateMany({where:{OR:[{requesterProfileId:own.id},{targetProfileId:own.id}],status:{in:["pending_admin","awaiting_target","accepted"]}},data:{status:"closed"}});
          }
        }
      }
      const s=state(),closed=["close","finish"].includes(action);
      const peerPhoto=!closed&&s.mutual&&s.bothPhotos&&mayOffer(peer)&&mayOffer(own);
      let photo:string|undefined;
      if(action==="showPhoto"){
        if(!peerPhoto)return;
        const f=await tx.storedFile.findUnique({where:{id:peer.photoUrl.slice(PRIVATE_FILE_PREFIX.length)}});
        if(!f||f.category!=="matrimonial-photo"||!["image/jpeg","image/png","image/webp"].includes(f.mimeType)||f.size>2800000)return;
        {const st=await stampImage(Buffer.from(f.data),f.mimeType,"photo");photo="data:"+st.mimeType+";base64,"+st.data.toString("base64");}
        await tx.$executeRaw`INSERT INTO "FamilyIntroEvent" ("requestId","actorId",action) VALUES (${id},${me},'showPhoto')`;
      }
      return {view:closed?{closed:true}:{...s,photo,peerPhoto,canOffer:mayOffer(own),email:s.mutual?peer.accountEmail:undefined},
        recipients:["read","showPhoto","note"].includes(action)?[]:[peer.accountEmail,MASTER_EMAIL,...(action==="allow"&&s.mutual?[own.accountEmail]:[])]};
    });
    if(!result)return void res.status(409).json({error:"Unavailable or changed. Refresh and check consent or contact the desk."});
    const sent=await Promise.all(result.recipients.map(notifyIntro));
    res.json({...result.view,mailFailed:sent.includes(false)});
  }catch(e){next(e);}
});
// History: what happened stays visible to both families, also after a file is hidden or closed. Nothing private is repeated here.
function pastRequest(r:any,mine:string[],requester:any,target:any){
  if(["pending_admin","awaiting_target"].includes(r.status))return null;
  const incoming=mine.includes(r.targetProfileId),other=incoming?requester:target;
  return {id:r.id,past:true,direction:incoming?"incoming":"outgoing",status:r.status,requesterProfileId:r.requesterProfileId,targetProfileId:r.targetProfileId,counterpart:{profileCode:profileCode(other.id),gender:other.gender},createdAt:r.createdAt,targetRespondedAt:r.targetRespondedAt,openedAt:r.status==="accepted"||r.contactReleasedAt?r.targetRespondedAt:undefined};
}
async function photoState(id:string,own:any,other:any){
  const events=await photoEvents(id);
  return {hasPhoto:Boolean(own.photoUrl),mine:photoYes(own,events),theirs:photoYes(other,events),officeOnly:!PHOTO_CHOICES.includes(own.privacyData?.photoVisibility)};
}
// GOV-03/09: one family opens or closes its photos for one other family. Both must allow it before any photo opens.
router.post("/match-requests/:id/photos",requireMember,candidateAccount,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{
    const input=z.object({show:z.boolean()}).strict().safeParse(req.body),id=String(req.params.id),me=(req as any).user.id;
    if(!input.success)return void res.status(400).json({error:"Choose show or hide."});
    const state=await prisma.$transaction(async tx=>{
      const [r]=await tx.$queryRaw<any[]>`SELECT * FROM "MatrimonialMatchRequest" WHERE id=${id} AND status='accepted' AND NOT COALESCE("privateIntro",false) FOR UPDATE`;
      const a=r&&await rawProfile(r.requesterProfileId,tx),b=r&&await rawProfile(r.targetProfileId,tx);
      const own=[a,b].find(p=>p?.authUserId===me),other=[a,b].find(p=>p&&p.authUserId!==me);
      if(!own||!other)throw caseConflict("Request not found.",404);
      if(input.data.show&&!adultPairReviewAllowed(a,b))throw caseConflict("One of the two files is not open now.");
      if(input.data.show&&!own.photoUrl)throw caseConflict("Add a photo to your file first. · پہلے اپنی فائل میں تصویر لگائیں۔");
      if(input.data.show&&!PHOTO_CHOICES.includes(own.privacyData?.photoVisibility))throw caseConflict("Your file says that only the office sees the photos. Change it under Photos first. · پہلے Photos میں اپنا انتخاب بدلیں۔");
      await tx.$executeRaw`INSERT INTO "FamilyIntroEvent" ("requestId","actorId",action,payload) VALUES (${id},${me},${input.data.show?"photoOn":"photoOff"},'')`;
      const open=await photosAgreed(id,a,b,tx);
      await tx.$executeRaw`UPDATE "MatrimonialMatchRequest" SET "photoAccessStatus"=${open?"released":"locked"},"photoReleasedAt"=CASE WHEN ${open}::boolean THEN now() ELSE "photoReleasedAt" END,"updatedAt"=now() WHERE id=${id}`;
      await audit(req,input.data.show?"family_photo_opened":"family_photo_closed",own.id,id,{open},tx);
      return open;
    });
    res.json({saved:true,open:state});
  }catch(e){next(e);}
});
router.get("/match-requests/mine",requireMember,candidateAccount,async(req,res,next)=>{try{
  const user=(req as any).user,mine=await rawProfilesByUser(user.id),ids=mine.map(p=>p.id),rows=await prisma.matrimonialMatchRequest.findMany({where:{OR:[{requesterAuthUserId:user.id},{targetProfileId:{in:ids.length?ids:["__none__"]}}]},include:{requesterProfile:true,targetProfile:true},orderBy:{createdAt:"desc"}}),out:any[]=[];
  res.set("Cache-Control","private, no-store");
  const feeRate=await readMatrimonialRates(prisma);
  for(const r of rows){const requester=await rawProfile(r.requesterProfileId),target=await rawProfile(r.targetProfileId);if(!requester||!target)continue;if(!openPair(requester,target)){const gone=pastRequest(r,ids,requester,target);if(gone)out.push(gone);continue;}const checked=adultPairReviewAllowed(requester,target);const feeHold=contactHeldForFee(feeRate,requester,target);const incoming=ids.includes(r.targetProfileId),consented=r.status==="accepted",counterpart=incoming?requester:target,meta=(await prisma.$queryRaw<any[]>`SELECT * FROM "MatrimonialMatchRequest" WHERE "id"=${r.id} LIMIT 1`)[0]||{};out.push({id:r.id,privateIntro:meta.privateIntro===true,direction:incoming?"incoming":"outgoing",status:r.status,requesterProfileId:r.requesterProfileId,targetProfileId:r.targetProfileId,requesterMessage:incoming&&["awaiting_target","accepted"].includes(r.status)?r.requesterMessage:undefined,needsCheck:r.status==="awaiting_target"&&!checked,counterpart:consented&&checked&&!meta.privateIntro&&!requester.privacyData?.privateIntro&&!target.privacyData?.privateIntro?expandedProfile(counterpart,{details:true,references:!feeHold,photo:meta.photoAccessStatus==="released"&&await photosAgreed(r.id,requester,target),contact:!feeHold&&meta.contactAccessStatus==="released"&&fieldReleaseAllowed(requester,target,"contact")}):anonymizedProfile(counterpart),contactHeldForFee:consented&&feeHold?CONTACT_FEE_MESSAGE:undefined,photoState:consented&&checked&&!meta.privateIntro?await photoState(r.id,incoming?target:requester,counterpart):undefined,openedAt:meta.fullProfileReleasedAt||undefined,mutualScore:meta.mutualScore,requesterToTargetScore:meta.requesterToTargetScore,targetToRequesterScore:meta.targetToRequesterScore,scoreConfidence:meta.scoreConfidence,breakdown:meta.scoreBreakdown,createdAt:r.createdAt,adminApprovedAt:r.adminApprovedAt,targetRespondedAt:r.targetRespondedAt,contactReleasedAt:r.contactReleasedAt,photoReleasedAt:meta.photoReleasedAt});}
  res.json({requests:out});
}catch(e){next(e);}});

router.patch("/match-requests/:id/respond",requireMember,candidateAccount,async(req,res,next)=>{try{
  const user=(req as any).user,decision=String(req.body?.decision||"").toLowerCase();
  if(!["accept","decline"].includes(decision))return void res.status(400).json({error:"Decision must be accept or decline."});
  const row=await prisma.matrimonialMatchRequest.findUnique({where:{id:String(req.params.id)}});if(!row)return void res.status(404).json({error:"Match request not found."});
  const target=await rawProfile(row.targetProfileId),requester=await rawProfile(row.requesterProfileId);
  if(!target||!requester||target.authUserId!==user.id)return void res.status(403).json({error:"Only the owner of the requested profile can respond."});
  if(row.status!=="awaiting_target")return void res.status(409).json({error:"This request is not waiting for your response."});
  const [mode]=await prisma.$queryRaw<any[]>`SELECT * FROM "MatrimonialMatchRequest" WHERE id=${row.id}`;
  if(mode?.privateIntro){
    const yes=decision==="accept";
    if(yes&&(!ready(requester)||!ready(target)||requester.authUserId!==row.requesterAuthUserId||requester.authUserId===user.id||matrimonialCompatibility(requester,target).eligible===false))
      return void res.status(409).json({error:"Profile permissions or requirements changed."});
    const status=yes?"accepted":"declined";
    const changed=await prisma.matrimonialMatchRequest.updateMany({where:{id:row.id,status:"awaiting_target"},data:{status,targetRespondedAt:new Date()}});
    if(!changed.count)return void res.status(409).json({error:"Request already answered."});
    await audit(req,"private_intro_"+status,target.id,row.id);
    const sent=await Promise.all([notifyIntro(await authEmail(requester.authUserId)),notifyIntro(MASTER_EMAIL)]);
    return void res.json({id:row.id,status,mailFailed:sent.includes(false)});
  }
  if(decision==="accept"&&openPair(requester,target)&&!adultPairReviewAllowed(requester,target))return void res.status(409).json({error:(adultMatchReviewAllowed(target)?"The other family's file is still waiting for the office. You can approve after it opens.":"Your own file is still waiting for the office. You can approve after it opens.")+" · دونوں فائلیں کھلی ہوں تب منظوری دی جا سکتی ہے۔"});
  if(decision==="accept"&&(!adultPairReviewAllowed(requester,target)||requester.authUserId!==row.requesterAuthUserId))return void res.status(409).json({error:"Candidate eligibility or consent changed."});
  if(decision==="accept"&&(requester.privacyData?.privateIntro||target.privacyData?.privateIntro))
    return void res.status(409).json({error:"Privacy changed. Please contact the matching desk."});
  const accepted=decision==="accept";
  const photoRelease=accepted&&await photosAgreed(row.id,requester,target);
  const contactRelease=accepted&&fieldReleaseAllowed(requester,target,"contact");
  const updated=await prisma.matrimonialMatchRequest.update({where:{id:row.id},data:{status:accepted?"accepted":"declined",targetRespondedAt:new Date(),contactReleasedAt:contactRelease?new Date():null}});
  await prisma.$executeRaw`UPDATE "MatrimonialMatchRequest" SET "fullProfileReleasedAt"=${accepted?new Date():null},"photoReleasedAt"=${photoRelease?new Date():null},"photoAccessStatus"=${photoRelease?"released":"locked"},"contactAccessStatus"=${contactRelease?"released":"locked"} WHERE "id"=${row.id}`;
  await audit(req,accepted?"interest_accepted":"interest_declined",target.id,row.id,{requesterProfileId:requester.id,photoReleased:photoRelease,contactReleased:contactRelease});
  const origin=appOrigin(req),interestsUrl=origin?`${origin}/matrimonial/requests`:"",requesterEmail=await authEmail(requester.authUserId);
  if(requesterEmail)await sendEmail(requesterEmail,accepted?"Your matrimonial interest was accepted":"Update on your matrimonial interest",emailFrame(accepted?"Introduction accepted":"Interest declined",accepted?`<p><strong>${profileCode(target.id)}</strong> approved your request.</p><p>Both families can now see each other's profile. Open your requests to see it.</p>${interestsUrl?`<p><a href="${interestsUrl}">Open Matrimonial Interests</a></p>`:""}`:`<p><strong>${profileCode(target.id)}</strong> declined the private introduction. No private details were released.</p>`)).catch(console.error);
  // No copy to the office mailbox: the answer is in the admin list and the audit log.
  const feeHoldNow=accepted&&contactHeldForFee(await readMatrimonialRates(prisma),requester,target);
  res.json({id:updated.id,status:updated.status,counterpart:accepted?expandedProfile(requester,{details:true,photo:photoRelease,contact:contactRelease&&!feeHoldNow}):anonymizedProfile(requester),contactHeldForFee:feeHoldNow?CONTACT_FEE_MESSAGE:undefined});
}catch(e){next(e);}});

router.get("/match-requests/admin/all",requireMatrimonialAdmin,async(_req,res,next)=>{try{const rows=await prisma.$queryRaw<any[]>`SELECT * FROM "MatrimonialMatchRequest" ORDER BY "createdAt" DESC LIMIT 500`,out:any[]=[];for(const r of rows){const requester=await rawProfile(r.requesterProfileId),target=await rawProfile(r.targetProfileId);if(requester&&target)out.push({...r,requester:expandedProfile(requester,{photo:true,contact:true}),target:expandedProfile(target,{photo:true,contact:true})});}res.json({requests:out});}catch(e){next(e);}});
router.patch("/match-requests/:id/admin",requireMatrimonialAdmin,async(req,res,next)=>{try{const action=String(req.body?.action||"").toLowerCase();if(!["forward","reject","close"].includes(action))return void res.status(400).json({error:"Action must be forward, reject or close."});const row=await prisma.matrimonialMatchRequest.findUnique({where:{id:String(req.params.id)}});if(!row)return void res.status(404).json({error:"Match request not found."});if(action==="forward"&&row.status!=="pending_admin")return void res.status(409).json({error:"Only pending requests may be forwarded."});if(action==="forward"&&!openPair(await rawProfile(row.requesterProfileId),await rawProfile(row.targetProfileId)))return void res.status(409).json({error:"Both candidates require current adult eligibility and recorded consent."});const status=action==="forward"?"awaiting_target":action==="reject"?"rejected":"closed";const updated=await prisma.matrimonialMatchRequest.update({where:{id:row.id},data:{status,adminNote:String(req.body?.adminNote||"")||null,adminApprovedAt:action==="forward"?new Date():row.adminApprovedAt}});const target=await rawProfile(row.targetProfileId);if(action==="forward"&&target?.authUserId){const u=await prisma.authUser.findUnique({where:{id:target.authUserId},select:{email:true}});if(u?.email)await sendEmail(u.email,"A matrimonial interest is waiting for your consent",emailFrame("Consent requested",`<p>Another family has requested an introduction with ${profileCode(target.id)}.</p><p>Sign in to review the anonymized match. Private details remain protected unless you accept.</p>`)).catch(console.error);}await audit(req,`manager_${action}`,target?.id||null,row.id,{status});res.json({id:updated.id,status:updated.status});}catch(e){next(e);}});

router.get("/:id/office",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    const id=String(req.params.id),profile=await rawProfile(id);
    if(!profile)return void res.sendStatus(404);
    const files=await prisma.$queryRaw<any[]>`SELECT id,kind,mime,"createdAt" FROM "MatrimonialOfficeEvidence" WHERE "profileId"=${id} ORDER BY "createdAt" DESC`;
    await audit(req,"office_file_opened",id);
    const reviews=await prisma.$queryRaw<any[]>`SELECT rv.id::text AS version,rv."nextDate",rv."nextStep",rv.outcome,rv.evidence,rv."createdAt",
      (SELECT jsonb_build_object('officerRole',a.details->>'officerRole','channel',a.details->>'channel','summary',a.details->>'summary','decision',a.details->>'decision','followUp',a.details->>'followUp') FROM "MatrimonialAuditLog" a WHERE a."profileId"=rv."profileId" AND a.action='case_review_minutes_v1' AND a.details->>'reviewVersion'=rv.id::text ORDER BY a."createdAt" DESC,a.id DESC LIMIT 1) AS minutes
      FROM "MatrimonialCaseReview" rv WHERE rv."profileId"=${id} ORDER BY rv.id DESC`;
    res.set("Cache-Control","private, no-store").json({profile,files,reviews});
  }catch(e){next(e);}
});
router.post("/:id/office",requireMatrimonialAdmin,privateUpload.single("file"),async(req,res,next)=>{
  try{
    const id=String(req.params.id),file=req.file,kind=String(req.body?.kind),doc=randomUUID();
    if(!file||!validSignature(file)||!["cnic-front","cnic-back","supporting"].includes(kind)||!await rawProfile(id))return void res.sendStatus(400);
    await audit(req,"office_document_upload_requested",id,null,{kind,doc});
    await prisma.$executeRaw`INSERT INTO "MatrimonialOfficeEvidence" (id,"profileId",kind,mime,content) VALUES (${doc},${id},${kind},${file.mimetype},${file.buffer})`;
    res.status(201).json({id:doc,kind,mime:file.mimetype});
  }catch(e){next(e);}
});
router.get("/:id/office/:doc",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    const id=String(req.params.id),doc=String(req.params.doc);
    const [file]=await prisma.$queryRaw<any[]>`SELECT mime,content FROM "MatrimonialOfficeEvidence" WHERE id=${doc} AND "profileId"=${id}`;
    if(!file)return void res.sendStatus(404);
    await audit(req,"office_document_accessed",id,null,{doc});
    res.set({"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"attachment","Content-Type":file.mime}).send(Buffer.from(file.content));
  }catch(e){next(e);}
});
// AEA-MAT-03 / GOV-03/09. Basic rishta card: the only profile view allowed outside the matching flow.
// Shown publicly ONLY when the adult candidate is approved, verified, consented and has allowed
// WhatsApp/group sharing. Never includes name, phone, address, CNIC, photo or exact family details.
const SHAREABLE_SQL=`SELECT * FROM "Matrimonial" WHERE "isActive"=true AND "status" IN ('approved','pending') AND "showOnPortal"=true AND "candidateConsent"=true ORDER BY "updatedAt" DESC LIMIT 2000`;
// GOV-03/09: an officer spoke to the candidate about a file sent by a relative and records the answer.
router.post("/:id/candidate-consent",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    const id=String(req.params.id),input=CandidateConsentSchema.safeParse(req.body),user=(req as any).user;
    if(!input.success)return void res.status(400).json({error:"Confirm that you spoke to the candidate, choose the answer and write a short note."});
    const {answer,method,shareIntroduction,note,expectedUpdatedAt,spokeToCandidate}=input.data,agreed=answer==="agreed";
    const profile=await prisma.$transaction(async tx=>{
      const p=await rawProfile(id,tx,true);
      if(!p?.isActive||!(p.applicationSource==="admin_manual"||(p.applicationSource==="guardian_service"&&isGuardianRelation(p.relationToCandidate)))||!isAdultCandidateAge(p.age))throw caseConflict("This step is only for an open file of an adult candidate that a relative or the office filled in.");
      if(!spokeToCandidate&&(p.applicationSource!=="admin_manual"||!agreed))throw Object.assign(new Error("Confirm that you spoke to the candidate, choose the answer and write a short note."),{status:400});
      if(!sameCandidateRevision(expectedUpdatedAt,p.updatedAt))throw caseConflict("The file changed. Reload it first.");
      const at=new Date().toISOString(),officeConsent={agreed,method,told:spokeToCandidate?"candidate":"family",by:user.id,role:user.role,at,shareIntroduction:agreed&&shareIntroduction};
      const share=agreed&&shareIntroduction,privacy={...p.privacyData,shareGroup:share,shareInstitution:share,shareAgeRange:share,sharePreferences:share,
        ...(share?{broadLocation:true,showHeight:true}:{}),sharingAnswer:{answer:share?"yes":"no",noticeVersion:LISTING_NOTICE_VERSIONS[0],at,recordedBy:"office"}};
      const opens=agreed&&(p.status==="approved"||openedWithoutApproval(p))&&openForMatching({...p,candidateConsent:true,candidateConsentAt:at,showOnPortal:true,profileData:{...p.profileData,officeConsent}})&&!privacy.pausedAt&&!privacy.officeHold&&!mandatoryFeeOutstanding(feeBlocksApproval(await readMatrimonialRates(tx)),p.feeAmount,p.paymentStatus);
      await tx.$executeRaw`UPDATE "Matrimonial" SET "candidateConsent"=${agreed},"candidateConsentAt"=CASE WHEN ${agreed}::boolean THEN CURRENT_TIMESTAMP END,"showOnPortal"=${opens},
        status=${!agreed?"rejected":opens?"approved":p.status},"privacyData"=${JSON.stringify(privacy)}::jsonb,
        "profileData"=COALESCE("profileData",'{}'::jsonb)||jsonb_build_object('officeConsent',${JSON.stringify(officeConsent)}::jsonb),"updatedAt"=now() WHERE id=${id}`;
      await audit(req,"office_candidate_consent_v1",id,null,{...officeConsent,note,relation:p.relationToCandidate},tx);
      return rawProfile(id,tx);
    });
    res.json(profile);
  }catch(e:any){if([400,409].includes(e?.status))return void res.status(e.status).json({error:e.message});next(e);}
});
// GOV-03/06: the family tells the office how the search ended and rates the Anjuman's service (never a person).
router.post("/mine/:id/outcome",requireMember,candidateAccount,async(req,res,next)=>{
  try{
    const id=String(req.params.id),input=OutcomeReportSchema.safeParse(req.body),user=(req as any).user;
    if(!input.success)return void res.status(400).json({error:"Choose what happened. If the marriage was through the Anjuman, choose 1 to 5 stars. Then tick the closing note."});
    await prisma.$transaction(async tx=>{
      const p=await rawProfile(id,tx,true);
      if(!p||p.authUserId!==user.id||(!p.isActive&&!p.profileData.closure))throw caseConflict("Candidate profile not found for this account.",404);
      const report={...input.data,noticeVersion:CLOSING_NOTICE_VERSION,at:new Date().toISOString()};
      await tx.$executeRaw`UPDATE "Matrimonial" SET "showOnPortal"=false,"profileData"=COALESCE("profileData",'{}'::jsonb)||jsonb_build_object('outcomeReport',${JSON.stringify(report)}::jsonb),"updatedAt"=now() WHERE id=${id}`;
      await audit(req,"candidate_outcome_reported_v1",id,null,report,tx);
    });
    await sendEmail(MASTER_EMAIL,"Family update · "+profileCode(id),emailFrame("Matrimonial Help Desk","<p>The family sent an update about file "+profileCode(id)+". Open the case to read it and close the file.</p>")).catch(()=>console.error("Outcome notice failed"));
    res.json({saved:true});
  }catch(e:any){if(e?.status===404)return void res.status(404).json({error:e.message});next(e);}
});
router.get("/:id/balance",requireMatrimonialAdmin,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{const p=await rawProfile(String(req.params.id));if(!p)return void res.sendStatus(404);res.json(await account(prisma,p));}catch(e:any){if(e?.status===409)return void res.status(409).json({error:e.message});next(e);}
});
router.get("/outcomes-summary",requireMatrimonialAdmin,async(_req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{
    const [row]=await prisma.$queryRaw<any[]>`SELECT
      count(*) FILTER (WHERE "profileData"#>>'{closure,outcome}'='married_reported' AND "profileData"#>>'{closure,source}'='anjuman')::int AS "throughAnjuman",
      count(*) FILTER (WHERE "profileData"#>>'{closure,outcome}'='married_reported' AND "profileData"#>>'{closure,source}'='other')::int AS "throughOther",
      count(*) FILTER (WHERE "isActive" AND "profileData" ? 'outcomeReport')::int AS "waitingToClose",
      count(*) FILTER (WHERE "isActive" AND status='pending')::int AS "waitingForCheck",
      count("profileData"#>>'{outcomeReport,rating}')::int AS ratings,
      round(avg(("profileData"#>>'{outcomeReport,rating}')::numeric),1)::float8 AS average FROM "Matrimonial"`;
    const files=await prisma.$queryRaw<{id:string}[]>`SELECT id FROM "Matrimonial" WHERE "profileData"#>>'{closure,outcome}'='married_reported' AND "profileData"#>>'{closure,source}'='anjuman'`;
    const accepted=files.length>1?await prisma.$queryRaw<{a:string;b:string}[]>`SELECT "requesterProfileId" a,"targetProfileId" b FROM "MatrimonialMatchRequest" WHERE "fullProfileReleasedAt" IS NOT NULL ORDER BY "fullProfileReleasedAt" DESC`:[];
    res.json({...row,marriages:countMarriages(files.map(f=>f.id),accepted)});
  }catch(e){next(e);}
});
// AEA-MAT-04 / Matrimonial 2.0 §23. The candidate can pause or withdraw their own profile at any time.
// Not conditional on payment. Hides it from matching and sharing at once and locks released photo/contact.
router.post("/mine/:id/visibility",requireMember,candidateAccount,async(req,res,next)=>{
  try{
    const user=(req as any).user,id=String(req.params.id);
    const input=z.object({action:z.enum(VISIBILITY_ACTIONS),reason:z.string().trim().max(300).optional()}).strict().safeParse(req.body);
    if(!input.success)return void res.status(400).json({error:"Choose pause, show again or withdraw."});
    await prisma.$transaction(async (tx:Prisma.TransactionClient)=>{
      const [p]=await tx.$queryRaw<any[]>`SELECT * FROM "Matrimonial" WHERE id=${id} FOR UPDATE`;
      if(!p||p.authUserId!==user.id)throw Object.assign(new Error("Candidate profile not found for this account."),{status:404});
      if(input.data.action==="resume"){
        const {pausedAt:_paused,...open}=jsonValue(p.privacyData);
        if(p.status!=="approved"||open.officeHold||open.consentWithdrawnAt||!openForMatching({...fullProfile(p),showOnPortal:true})||mandatoryFeeOutstanding(feeBlocksApproval(await readMatrimonialRates(tx)),p.feeAmount,p.paymentStatus))throw Object.assign(new Error("Please contact the office to show this profile again."),{status:409});
        await tx.$executeRaw`UPDATE "Matrimonial" SET "showOnPortal"=true,"privacyData"=${JSON.stringify(open)}::jsonb,"updatedAt"=now() WHERE id=${id}`;
        await audit(req,"candidate_profile_resumed_v1",id,null,{},tx);return;
      }
      const privacy={...jsonValue(p.privacyData),...(input.data.action==="withdraw"?{shareGroup:false,shareInstitution:false,consentWithdrawnAt:new Date().toISOString()}:{pausedAt:new Date().toISOString()})};
      await tx.$executeRaw`UPDATE "Matrimonial" SET "showOnPortal"=false,"privacyData"=${JSON.stringify(privacy)}::jsonb,"updatedAt"=now() WHERE id=${id}`;
      if(input.data.action==="withdraw")await tx.$executeRaw`UPDATE "MatrimonialMatchRequest" SET "photoAccessStatus"='locked',"contactAccessStatus"='locked',"updatedAt"=now() WHERE ("requesterProfileId"=${id} OR "targetProfileId"=${id}) AND status<>'closed'`;
      await audit(req,input.data.action==="withdraw"?"candidate_consent_withdrawn_v1":"candidate_profile_paused_v1",id,null,{reason:input.data.reason||null,paymentChecked:false},tx);
    });
    if(input.data.action==="resume")return void res.json({saved:true,showOnPortal:true,message:"Your profile is shown again."});
    res.json({saved:true,showOnPortal:false,message:input.data.action==="withdraw"?"Consent withdrawn. Your profile is hidden and shared photo/contact access is locked. Contact the office to reactivate.":"Profile paused. It is hidden from matching and sharing. You can show it again at any time."});
  }catch(e:any){if([404,409].includes(e?.status))return void res.status(e.status).json({error:e.message});next(e);}
});
// AEA-MAT-04 / Matrimonial 2.0 §5, §22. Report a concern (harassment, impersonation, fake profile, misuse...).
// Stored in the append-only audit log; the office email contains no personal details (§19 no sensitive previews).
router.post("/concerns",requireMember,candidateAccount,async(req,res,next)=>{
  try{
    const user=(req as any).user;
    const input=z.object({category:z.enum(CONCERN_CATEGORIES),aboutProfileCode:z.string().trim().toUpperCase().regex(/^AAF-MAT-[0-9A-F]{8}$/).optional(),details:z.string().trim().min(20).max(2000)}).strict().safeParse(req.body);
    if(!input.success)return void res.status(400).json({error:"Choose a category and describe the concern (at least 20 characters)."});
    const ref="AAF-CON-"+randomUUID().replace(/-/g,"").slice(0,8).toUpperCase();
    await audit(req,"safeguarding_concern_v1",null,null,{ref,state:"received",reporter:user.id,category:input.data.category,aboutProfileCode:input.data.aboutProfileCode||null,details:input.data.details});
    if(MASTER_EMAIL)await sendEmail(MASTER_EMAIL,"New matrimonial concern "+ref,emailFrame("Matrimonial safeguarding","<p>A new concern was submitted. Sign in to the admin panel to review it.</p>")).catch(()=>null);
    res.status(201).json({ref,message:"Your concern has been recorded confidentially. Reference "+ref+"."});
  }catch(e){next(e);}
});
router.get("/concerns",requireMatrimonialAdmin,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{
    const rows=await prisma.$queryRaw<any[]>`SELECT id,action,details,"actorRole","createdAt" FROM "MatrimonialAuditLog" WHERE action IN ('safeguarding_concern_v1','safeguarding_concern_status_v1') ORDER BY "createdAt" ASC LIMIT 5000`;
    const cases=new Map<string,any>();
    for(const r of rows){const d=jsonValue(r.details);if(!d.ref)continue;
      if(r.action==="safeguarding_concern_v1")cases.set(d.ref,{ref:d.ref,category:d.category,aboutProfileCode:d.aboutProfileCode,details:d.details,state:"received",createdAt:r.createdAt,history:[]});
      else{const c=cases.get(d.ref);if(c){c.state=d.state;c.history.push({state:d.state,note:d.note,role:r.actorRole,at:r.createdAt});}}}
    await audit(req,"safeguarding_concerns_viewed",null,null,{count:cases.size});
    res.json({concerns:[...cases.values()].reverse()});
  }catch(e){next(e);}
});
router.patch("/concerns/:ref",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    const ref=String(req.params.ref).toUpperCase();
    const input=z.object({state:z.enum(CONCERN_STATES),note:z.string().trim().min(5).max(1000)}).strict().safeParse(req.body);
    if(!/^AAF-CON-[0-9A-F]{8}$/.test(ref)||!input.success)return void res.status(400).json({error:"Choose a status and record a note."});
    await prisma.$transaction(async (tx:Prisma.TransactionClient)=>{
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(7261,1405)`;
      const rows=await tx.$queryRaw<any[]>`SELECT action,details FROM "MatrimonialAuditLog" WHERE action IN ('safeguarding_concern_v1','safeguarding_concern_status_v1') AND details->>'ref'=${ref} ORDER BY "createdAt" ASC`;
      if(!rows.length)throw Object.assign(new Error("Concern not found."),{status:404});
      const previous=jsonValue(rows.at(-1).details).state||"received";
      if(!concernTransitionAllowed(previous,input.data.state))throw caseConflict("This status change is not allowed. A closed concern needs a new report or appeal.");
      await audit(req,"safeguarding_concern_status_v1",null,null,{ref,state:input.data.state,note:input.data.note},tx);
    });
    res.json({saved:true});
  }catch(e:any){if(e?.status===404)return void res.status(404).json({error:e.message});if(e?.status===409)return void res.status(409).json({error:e.message});next(e);}
});
// AEA-MAT-04 / Matrimonial 2.0 §11. Staff record an evidence-based outcome per reference, after confirming
// the candidate's consent to contact references. History is kept; candidates cannot overwrite it.
router.post("/:id/references/:index/check",requireMatrimonialAdmin,async(req,res,next)=>{
  try{
    const id=String(req.params.id),index=Number(req.params.index);
    const input=z.object({outcome:z.enum(REFERENCE_OUTCOMES),note:z.string().trim().min(5).max(1000),consentConfirmed:z.literal(true),expectedUpdatedAt:z.string()}).strict().safeParse(req.body);
    if(!Number.isInteger(index)||index<0||index>7||!input.success)return void res.status(400).json({error:"Choose an outcome, record a note and confirm the candidate consented to reference contact."});
    const user=(req as any).user;
    await prisma.$transaction(async (tx:Prisma.TransactionClient)=>{
      const [p]=await tx.$queryRaw<any[]>`SELECT id,"profileData","updatedAt" FROM "Matrimonial" WHERE id=${id} FOR UPDATE`;
      if(!p||!sameCandidateRevision(input.data.expectedUpdatedAt,p.updatedAt))throw caseConflict("Reload the current case before recording a reference check.");
      const data=jsonValue(p.profileData),refs=Array.isArray(data.references)?[...data.references]:[];
      if(!refs[index])throw caseConflict("Reference not found.");
      const at=new Date().toISOString(),entry={outcome:input.data.outcome,note:input.data.note,by:user.id,role:user.role,at};
      refs[index]={...refs[index],verificationStatus:input.data.outcome,verifiedAt:at,verifiedBy:user.id,verificationNote:input.data.note,verificationHistory:[...(Array.isArray(refs[index].verificationHistory)?refs[index].verificationHistory:[]),entry]};
      await tx.$executeRaw`UPDATE "Matrimonial" SET "profileData"=${JSON.stringify({...data,references:refs})}::jsonb,"updatedAt"=now() WHERE id=${id}`;
      await audit(req,"reference_check_recorded_v1",id,null,{index,outcome:input.data.outcome,consentConfirmed:true},tx);
    });
    res.json({saved:true});
  }catch(e:any){if(e?.status===409)return void res.status(409).json({error:e.message});next(e);}
});
router.get("/card/:code",async(req,res,next)=>{
  res.set("Cache-Control","no-store");res.set("X-Robots-Tag","noindex");
  try{
    const m=/^AAF-MAT-([0-9A-F]{8})$/.exec(String(req.params.code||"").toUpperCase());
    if(!m)return void res.status(404).json({error:"Profile not available."});
    const p=await publicProfileByCode(m[0]);
    if(!p)return void res.status(404).json({error:"Profile not available."});
    res.json({card:basicCard(p)});
  }catch(e){next(e);}
});
// GOV-06/09: small public profiles, like the member directory but without name, photo or contact.
router.get("/cards",async(_req,res,next)=>{
  res.set("Cache-Control","no-store");res.set("X-Robots-Tag","noindex");
  try{
    const raw:any[]=await prisma.$queryRawUnsafe<any[]>(SHAREABLE_SQL);
    res.json({cards:raw.map(fullProfile).filter(publicListAllowed).slice(0,500).map(basicCard)});
  }catch(e){next(e);}
});
router.get("/share-candidates",requireMatrimonialAdmin,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{
    const raw:any[]=await prisma.$queryRawUnsafe<any[]>(SHAREABLE_SQL);
    const rows:any[]=raw.map(fullProfile).filter((p:any)=>openForMatching(p));
    const shareable=rows.filter(publicShareAllowed);
    const by=(g:string)=>rows.filter((p:any)=>p.gender===g).length;
    await audit(req,"share_candidates_viewed",null,null,{available:rows.length,shareable:shareable.length});
    res.json({available:rows.length,male:by("male"),female:by("female"),shareable:shareable.length,
      cards:shareable.map((p:any)=>({id:p.id,...basicCard(p)}))});
  }catch(e){next(e);}
});
router.post("/:id/summary",requireMatrimonialAdmin,async(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try {
    const parsed=z.object({channel:z.enum(["group","institution"]),action:z.enum(["preview","copy","print","share","image"]),lang:z.enum(["en","ur"])}).safeParse(req.body);
    if(!parsed.success)return void res.sendStatus(400);
    const {channel,action,lang}=parsed.data;
    const p=await rawProfile(String(req.params.id));
    if(!publicShareAllowed(p)||
      p.privacyData[channel==="group"?"shareGroup":"shareInstitution"]!==true||
      !/^\d{2,3}$/.test(p.age)||Number(p.age)<18)return void res.sendStatus(403);
    const safe=anonymizedProfile(p),ur=lang==="ur";
    const lines=[ur?"انجمن آرائیاں فیصل آباد | رشتہ درکار ہے":"Anjuman-e-Araian Faisalabad | Matrimonial introduction",safe.profileCode];
    for(const [label,value] of [[ur?"جنس":"Gender",safe.gender],[ur?"عمر":"Age",safe.age],[ur?"شہر":"City",safe.city],[ur?"تعلیم":"Education",safe.education],[ur?"پیشہ":"Profession",safe.profession],[ur?"ازدواجی حیثیت":"Marital status",safe.maritalStatus],[ur?"قد (سینٹی میٹر)":"Height (cm)",safe.heightCm]]){
      if(value&&(/[\p{L}]/u.test(String(value))?/^[\p{L}\p{M} .()&/-]{1,60}$/u.test(String(value)):/^\d{2,3}$/.test(String(value))))lines.push(label+" · "+value);
    }
    if(p.privacyData?.sharePreferences===true){
      const region=p.profileData?.region;
      if(["All Pakistan","All Punjab","Overseas","No preference"].includes(region))
        lines.push((ur?"مطلوبہ علاقہ":"Preferred region")+" · "+region);
      for(const [label,entry] of [[ur?"مطلوبہ تعلیم":"Preferred education",p.preferenceData?.education],[ur?"مطلوبہ پیشہ":"Preferred profession",p.preferenceData?.profession]]){
        const value=Array.isArray(entry?.primary)?entry.primary.join(", "):entry?.primary;
        if(typeof value==="string"&&/^[\p{L}\p{M} .,&/-]{1,55}$/u.test(value))lines.push(label+" · "+value);
      }
    }
    const age=p.preferenceData?.age;
    if(p.privacyData?.shareAgeRange===true&&Number.isInteger(age?.min)&&Number.isInteger(age?.max)&&age.min>=18&&age.min<=age.max&&age.max<=110){
      lines.push((ur?"مطلوبہ عمر":"Preferred age")+" · "+age.min+"–"+age.max);
    }
    if(basicCard(p).memberFile)lines.push(ur?"انجمن کے ممبر کی بھیجی ہوئی فائل۔":"Sent by an Anjuman member.");
    lines.push(ur?"تصویر اور ذاتی رابطے کی معلومات شامل نہیں ہیں۔":"Photo and personal contact details withheld.");
    lines.push(ur?"دلچسپی کی صورت میں پروفائل نمبر کے ساتھ انجمن سے رابطہ کریں۔":"Contact the Anjuman with this profile code.",channel==="group"?publicCardUrl(p.id):"https://anjumanearaian.org");
    await audit(req,"summary_"+action+"_requested",p.id,null,{channel,lang});
    res.json({text:lines.join("\n")});
  }catch(e){next(e);}
});
router.get("/:id/audit",requireMatrimonialAdmin,async(req,res,next)=>{try{const id=String(req.params.id),rows=await prisma.$queryRaw<any[]>`SELECT * FROM "MatrimonialAuditLog" WHERE "profileId"=${id} ORDER BY "createdAt" DESC LIMIT 300`;res.json({audit:rows});}catch(e){next(e);}});
// GOV-03/04/05/09/11: a reviewed stored record is the only source of approval.
const AdminStatusSchema=z.object({
  status:z.enum(["pending","approved","rejected"]).optional(),
  paymentStatus:z.enum(["pending","submitted","received","verified","rejected","partial"]).optional(),
  adminNote:z.string().max(1500).optional(),
  verificationStatus:z.string().max(80).optional(),
  expectedUpdatedAt:z.string().max(64).optional(),
});
// Zod 4 applies defaults inside optional properties. Preserve omitted fields
// on partial updates, including consent and finance, rather than inserting defaults.
const AdminEditSchema=z.object({
  ...AdminCreateSchema.omit({approvedMemberNo:true,officeConsent:true}).extend({cnicFrontUrl:urlOrPrivate,cnicBackUrl:urlOrPrivate}).partial().shape,
  expectedUpdatedAt:z.string().max(64).optional(),
});
const validateAdminEdit=(req:Request,res:Response,next:NextFunction)=>{
  const supplied=req.body;
  if(!supplied||typeof supplied!=="object"||Array.isArray(supplied))return void res.status(400).json({error:"Invalid candidate edit."});
  const result=AdminEditSchema.safeParse(supplied);
  if(!result.success)return void res.status(400).json({error:"Validation failed",details:result.error.flatten().fieldErrors});
  req.body=Object.fromEntries(Object.entries(result.data).filter(([key])=>Object.prototype.hasOwnProperty.call(supplied,key)));
  next();
};
const caseConflict=(error:string,status=409)=>Object.assign(new Error(error),{status});
router.patch("/:id/status",requireMatrimonialAdmin,validate(AdminStatusSchema),async(req,res,next)=>{
  try{
    const id=String(req.params.id), {status,paymentStatus,adminNote,verificationStatus,expectedUpdatedAt}=req.body;
    const outcome=await prisma.$transaction(async(tx)=>{
      const current=await rawProfile(id,tx,true);
      if(!current)throw caseConflict("Matrimonial profile not found",404);
      if(expectedUpdatedAt!==undefined&&!sameCandidateRevision(expectedUpdatedAt,current.updatedAt))throw caseConflict("Record changed. Reopen and review the latest record before saving.");
      if(paymentStatus!==undefined&&paymentStatus!==current.paymentStatus)throw caseConflict("Payment review belongs to Finance.");
      const verificationError=verificationChangeError(current.verificationStatus,verificationStatus,current.paymentStatus,current.candidateConsent,isAdultCandidateAge(current.age),adminNote,current.adminNote);
      if(verificationError)throw caseConflict(verificationError);
      const transitioned=status!==undefined&&status!==current.status;
      if(status==="approved"&&transitioned){
        if(!sameCandidateRevision(expectedUpdatedAt,current.updatedAt))throw caseConflict("Review the latest stored record before approval.");
        if(verificationStatus!==undefined&&verificationStatus!==current.verificationStatus)throw caseConflict("Save and review verification separately before approval.");
        const blockers=await currentApprovalBlockers(tx,id,current,(req as any).user.role);
        if(blockers.length)throw caseConflict(blockers.join(" "));
        if(typeof adminNote!=="string"||adminNote.trim().length<5||adminNote.trim()===String(current.adminNote||"").trim())throw caseConflict("Record new official approval remarks.");
      }
      if(!transitioned&&(verificationStatus===undefined||verificationStatus===current.verificationStatus)&&(adminNote===undefined||adminNote===current.adminNote))return {profile:current,transitioned:false};
      await tx.matrimonial.update({where:{id},data:{status,adminNote,...(status==="rejected"?{showOnPortal:false}:{})}});
      if(verificationStatus!==undefined)await tx.$executeRaw`UPDATE "Matrimonial" SET "verificationStatus"=${verificationStatus},"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=${id}`;
      await audit(req,"manager_status_updated",id,null,{status,previousStatus:current.status,approvalWithOutstanding:status==="approved"&&!paymentCleared(current.paymentStatus),paymentStatus:current.paymentStatus,verificationStatus,previousVerificationStatus:current.verificationStatus},tx);
      return {profile:await rawProfile(id,tx),transitioned,wasShared:publicShareAllowed(current),balance:transitioned&&status==="approved"?await account(tx,current):null};
    });
    // External effects only after commit, and only for actual transitions.
    if(outcome.transitioned&&["approved","rejected"].includes(status)){
      await decisionNotice(req,id,status,outcome.profile?.authUserId,outcome.balance,outcome.wasShared===true);
    }
    res.json(outcome.profile);
  }catch(e:any){if(e.code==="P2025")return void res.status(404).json({error:"Matrimonial profile not found"});if(e.status===409||e.status===404)return void res.status(e.status).json({error:e.message});next(e);}
});
router.put("/:id",requireMatrimonialAdmin,validateAdminEdit,async(req,res,next)=>{
  try{
    const id=String(req.params.id);
    const updated=await prisma.$transaction(async(tx)=>{
      const current=await rawProfile(id,tx,true);
      if(!current)throw caseConflict("Matrimonial profile not found",404);
      const {expectedUpdatedAt,cnicFrontUrl,cnicBackUrl,...changes}=req.body;
      const unspecified=unspecifiedOther(changes,current);if(unspecified)throw caseConflict("Specify the Other value for "+unspecified+".");
      if(expectedUpdatedAt!==undefined&&!sameCandidateRevision(expectedUpdatedAt,current.updatedAt))throw caseConflict("Record changed. Reopen and review the latest record before saving.");
      const body={...current,...changes},effectiveStatus=changes.status??current.status,effectivePayment=current.paymentStatus;
      if(changes.status==="approved"&&current.status!=="approved")throw caseConflict("Save the profile first, then use the separate approval action.");
      const verificationError=verificationChangeError(current.verificationStatus,changes.verificationStatus,effectivePayment,body.candidateConsent,isAdultCandidateAge(body.age),changes.adminNote,current.adminNote);
      if(verificationError)throw caseConflict(verificationError);
      if(changes.paymentStatus!==undefined&&changes.paymentStatus!==current.paymentStatus){
        if(changes.paymentStatus!=="submitted"||!changes.paymentProofUrl||paymentCleared(current.paymentStatus))throw caseConflict("Payment review belongs to Finance.");
      }else delete changes.paymentStatus;

      if((effectiveStatus==="approved"||changes.showOnPortal===true)&&!body.candidateConsent)throw caseConflict("Candidate consent must be recorded before approval/matching visibility.");
      if(changes.showOnPortal===true&&effectiveStatus==="rejected")throw caseConflict("A rejected profile cannot be shown.");
      if(changes.showOnPortal===true&&effectiveStatus!=="approved")throw caseConflict("Approve this file first. Then it can be shown.");
      if(changes.showOnPortal===true&&mandatoryFeeOutstanding(feeBlocksApproval(await readMatrimonialRates(prisma)),current.feeAmount,changes.paymentStatus??current.paymentStatus))throw caseConflict(MANDATORY_FEE_MESSAGE);
      if(changes.showOnPortal===true&&current.showOnPortal!==true&&!openForMatching({...current,...(changes.status?{status:changes.status}:{}),verificationStatus:changes.verificationStatus??current.verificationStatus,showOnPortal:true}))throw caseConflict("This profile cannot be shown yet. First record that the adult candidate agrees.");
      const reviewFields=new Set(["status","isFeatured","showOnPortal","adminNote","verificationStatus",...(current.status==="approved"?[]:["photoUrl"])]);
      const materialEdit=Object.keys(changes).some(k=>!reviewFields.has(k));
      if(materialEdit&&current.status==="approved"&&effectiveStatus==="approved")throw caseConflict("Save material corrections as Pending Review before renewed review.");
      if(materialEdit&&changes.showOnPortal===true)throw caseConflict("Save and review material corrections before separately requesting visibility.");
      const data:any={};
      for(const k of ["name","gender","age","city","education","profession","familyBackground","requirements","contact","photoUrl","paymentProofUrl","status","paymentStatus","adminNote","isFeatured","showOnPortal","relationToCandidate"] as const)if(changes[k]!==undefined)data[k]=changes[k];
      if(changes.additionalPhotos!==undefined)data.additionalPhotos=JSON.stringify((changes.additionalPhotos||[]).filter(Boolean));
      if(changes.status==="rejected")data.showOnPortal=false;
      await tx.matrimonial.update({where:{id},data});
      // Quick administrative changes must not rewrite the candidate's original consent provenance.
      if(materialEdit){await writeExtendedProfile(id,body,req,true,tx,true);if(current.applicationSource==="self_service")await audit(req,"candidate_consent_renewal_required",id,null,{reason:"material_office_edit",originalSource:current.applicationSource},tx);}
      if(changes.verificationStatus!==undefined)await tx.$executeRaw`UPDATE "Matrimonial" SET "verificationStatus"=${changes.verificationStatus} WHERE "id"=${id}`;
      // The office adds the CNIC the family brought. This changes no answer of the candidate, so the consent record stays.
      const cards=Object.fromEntries(Object.entries({cnicFrontUrl,cnicBackUrl}).filter(([,v])=>v));
      if(Object.keys(cards).length){await tx.$executeRaw`UPDATE "Matrimonial" SET "profileData"=COALESCE("profileData",'{}'::jsonb)||${JSON.stringify(cards)}::jsonb,"updatedAt"=CURRENT_TIMESTAMP WHERE id=${id}`;await audit(req,"office_cnic_added",id,null,{fields:Object.keys(cards)},tx);}
      // Hidden by the office: it stays hidden when the family sends the form again, until the office shows it.
      if(changes.showOnPortal!==undefined&&changes.showOnPortal!==current.showOnPortal)await tx.$executeRaw`UPDATE "Matrimonial" SET "privacyData"=(COALESCE("privacyData",'{}'::jsonb)-'officeHold')||CASE WHEN ${changes.showOnPortal===false}::boolean THEN '{"officeHold":true}'::jsonb ELSE '{}'::jsonb END WHERE id=${id}`;
      await audit(req,"manager_profile_updated",id,null,{privateIntro:body.privacyData?.privateIntro===true,shareGroup:body.privacyData?.shareGroup===true,shareInstitution:body.privacyData?.shareInstitution===true,fields:Object.keys(changes),previousVerificationStatus:current.verificationStatus,verificationStatus:changes.verificationStatus,profileCompleteness:matrimonialProfileCompleteness(body)},tx);
      return rawProfile(id,tx);
    });
    res.json(updated);
  }catch(e:any){if(e.code==="P2025")return void res.status(404).json({error:"Matrimonial profile not found"});if(e.status===409||e.status===404)return void res.status(e.status).json({error:e.message});next(e);}
});
router.delete("/:id",requireMatrimonialAdmin,async(req,res,next)=>{try{const id=String(req.params.id),current=await rawProfile(id);if(!current)return void res.status(404).json({error:"Matrimonial profile not found"});await prisma.$executeRaw`UPDATE "Matrimonial" SET "isActive"=false,"showOnPortal"=false,"status"='rejected',"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=${id}`;await audit(req,"profile_archived",id,null,{profileCode:profileCode(id)});res.json({success:true,archived:true});}catch(e){next(e);}});

export default router;

