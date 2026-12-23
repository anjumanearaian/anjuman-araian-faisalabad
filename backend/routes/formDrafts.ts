import { draftProgress } from "../lib/registrationSchema";
import {validDraftRevision,draftRevisionMatches,privateDraftProfileId} from "../lib/privateDraftRevision";
import { Router, Request, Response, NextFunction } from "express";
import prisma from "../lib/prisma";
import { findFee, termMonths } from "../lib/membershipFees";
import { currentMembershipFees } from "../lib/membershipFeeSchedule";
import { requireWelfareAdmin, requireMember } from "../middleware/auth";

const router = Router();
router.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

// GOV-03/09: never send opaque uploads, credentials or identity documents to the review list.
const reviewFields = new Set([
  "name", "fullName", "ownerName", "contactPerson", "phone", "mobile", "whatsapp",
  "contact", "contactNumber", "email", "city", "businessCity", "district", "province",
  "membershipType", "occupation", "education", "profession", "designation", "businessName",
  "category", "productsServices", "sponsorshipPackage", "relationToCandidate",
  "submissionReference", "expiryDate", "expiresAt", "validUntil",
]);
function reviewData(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const fields = raw.form && typeof raw.form === "object" ? { ...raw, ...raw.form } : raw;
  return Object.fromEntries(Object.entries(fields).filter(([key, field]) =>
    reviewFields.has(key) && (typeof field === "number" ||
      (typeof field === "string" && !field.trim().toLowerCase().startsWith("data:")))));
}


async function draftOwner(req: Request) {
  const user = (req as any).user;
  return user.role === "applicant" ? user.id : user.role === "member"
    ? (await prisma.member.findUnique({ where: { id: user.id }, select: { authUserId: true } }))?.authUserId : null;
}

function allowedType(formType: string) {
  return formType === "membership" || formType === "business" || formType === "matrimonial" || privateDraftProfileId(formType)!==null;
}

router.get("/admin/all", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = req.query.status ? String(req.query.status) : undefined;
    const paged = req.query.page === "1";
    const cursor = String(req.query.cursor || "");
    const drafts = await prisma.formDraft.findMany({
      // Saved rishta profiles are private to the account and are not a form.
      where: { status, formType: { not: "rishta_saved" } },
      include: { authUser: { select: { email: true, name: true } } },
      orderBy: paged ? [{ createdAt: "desc" }, { id: "desc" }] : { updatedAt: "desc" },
      ...(paged && cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: paged ? 51 : 500,
    });

    const more = paged && drafts.length > 50;
    if (more) drafts.pop();

    // Saved Forms is a read-only administrative view. Enrich membership drafts
    // from the authoritative Member record so completed approvals/payments remain
    // visible without adding or changing production database columns.
    const membershipUserIds = drafts
      .filter((draft) => draft.formType === "membership" && draft.authUserId)
      .map((draft) => draft.authUserId);

    const linkedMembers = membershipUserIds.length
      ? await prisma.member.findMany({
          where: { authUserId: { in: membershipUserIds } },
          select: {
            id: true, authUserId: true,
            memberNo: true,
            membershipType: true,
            status: true,
            paymentStatus: true,
            approvedAt: true,
          },
        })
      : [];

    const memberByUserId = new Map(linkedMembers.map((member) => [member.authUserId, member]));
    const memberIds = linkedMembers.map(member => member.id);
    const payments = memberIds.length ? await prisma.$queryRaw<Array<{
      sourceRecordId: string; submittedAt: Date; reviewedAt: Date | null; status: string;
    }>>`
      SELECT DISTINCT ON ("sourceRecordId") "sourceRecordId", "submittedAt", "reviewedAt", status
      FROM "PaymentSubmission" WHERE "sourceType" = 'membership'
      AND "sourceRecordId" = ANY(${memberIds}::text[])
      ORDER BY "sourceRecordId", "submittedAt" DESC, id DESC
    `.catch((error) => {
      // Historical installations may predate the finance queue.
      if (error?.meta?.code === "42P01") return [];
      throw error;
    }) : [];
    const paymentByMember = new Map(payments.map(row => [row.sourceRecordId, row]));
    const fees = await currentMembershipFees(prisma);

    const response = drafts.map((row) => {
      const draft = { ...row, data: reviewData(row.data) };
      if (draft.formType !== "membership") return draft;
      const member = memberByUserId.get(draft.authUserId);
      if (!member) return draft;

      const approvedAt = member.approvedAt || null;
      const payment = paymentByMember.get(member.id);
      let expiryDate: Date | null = null;
      const months = termMonths(findFee(fees, member.membershipType));
      if (approvedAt && months) {
        expiryDate = new Date(approvedAt);
        expiryDate.setMonth(expiryDate.getMonth() + months);
      }

      const rawData = draft.data;

      return {
        ...draft,
        paymentStatus: member.paymentStatus || draft.paymentStatus,
        paymentSubmittedAt: payment?.submittedAt ?? null,
        paymentApprovedAt: payment?.status === "approved" ? payment.reviewedAt : null,
        paymentReviewStatus: payment?.status ?? null,
        approvedAt,
        data: expiryDate ? { ...rawData, expiryDate } : rawData,
        finalRecord: {
          memberNo: member.memberNo,
          membershipType: member.membershipType,
          status: member.status,
          paymentStatus: member.paymentStatus,
          approvedAt,
          expiryDate,
        },
      };
    });

    res.json(paged ? { items: response, nextCursor: more ? drafts[drafts.length - 1].id : null } : response);
  } catch (error) { next(error); }
});

// Do not expose or create profile-specific drafts without verified account ownership.
async function canAccessPrivateDraft(userId:string,formType:string){
  if(!formType.startsWith("matrimonial:"))return true;
  const id=privateDraftProfileId(formType);
  if(id===null)return false;
  const account=await prisma.authUser.findUnique({where:{id:userId},select:{verifiedAt:true}});
  if(!account?.verifiedAt)return false;
  if(id==="")return true;
  return Boolean(await prisma.matrimonial.findFirst({where:{id,authUserId:userId},select:{id:true}}));
}

router.get("/:formType", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Cache-Control","private, no-store");
  try {
    const userId = await draftOwner(req);
    if (!userId) return void res.status(403).json({ error: "Verified account required" });
    const formType = String(req.params.formType);
    if (!allowedType(formType)) return void res.status(400).json({ error: "Unknown form type" });
    if(!(await canAccessPrivateDraft(userId,formType)))return void res.status(404).json({error:"Private draft is unavailable for this account."});
    const draft = await prisma.formDraft.findUnique({ where: { authUserId_formType: { authUserId: userId, formType } } });
    if (formType === "business" && draft?.status === "submitted") return void res.json(null);
    res.json(draft || null);
  } catch (error) { next(error); }
});

router.put("/:formType", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Cache-Control","private, no-store");
  try {
    const userId = await draftOwner(req);
    if (!userId) return void res.status(403).json({ error: "Verified account required" });
    const formType = String(req.params.formType);
    if (!allowedType(formType)) return void res.status(400).json({ error: "Unknown form type" });
    if(!(await canAccessPrivateDraft(userId,formType)))return void res.status(404).json({error:"Private draft is unavailable for this account."});
    const { data, currentStep = 0, completion = 0, status = "incomplete", paymentStatus = "pending" } = req.body || {};
    if (!data || typeof data !== "object" || Array.isArray(data) ||
        !Number.isInteger(currentStep) || currentStep < 0 || !Number.isFinite(completion) ||
        !["pending", "submitted"].includes(paymentStatus) ||
        !(status === "incomplete" || (status === "submitted" && formType === "business"))) {
      return void res.status(400).json({ error: "Invalid draft state" });
    }
    const versioned=formType.startsWith("matrimonial:");
    const expectedRevision=req.body?.expectedRevision;
    if(versioned&&(!validDraftRevision(expectedRevision)||String(data.profileId||"")!==privateDraftProfileId(formType)))return void res.status(409).json({error:"Reload the private form before saving. Draft identity or revision is missing."});
    const key = { authUserId: userId, formType };
    const values = { data, currentStep, completion: formType === "membership" ? draftProgress(data) : Math.min(100, Math.max(0, Math.round(completion))),
      status, paymentStatus, submittedAt: status === "submitted" ? new Date() : null };
    // Conditional writes prevent late autosaves from reopening finalized membership records.
    const draft = await prisma.$transaction(async tx => {
      const existing = await tx.formDraft.findUnique({ where: { authUserId_formType: key } });
      if(versioned&&!draftRevisionMatches(expectedRevision,existing?.updatedAt??null))return null;
      if (!existing) return tx.formDraft.create({ data: { ...key, ...values } });
      if (formType === "membership" && (existing.submittedAt || existing.status === "submitted")) return null;
      return tx.formDraft.update({
        where: { id: existing.id, updatedAt: existing.updatedAt },
        data: { ...values, paymentStatus: ["pending", "submitted"].includes(existing.paymentStatus)
          || formType === "business" ? paymentStatus : existing.paymentStatus },
      });
    }).catch(error => {
      if (["P2002", "P2025"].includes(error.code)) return null;
      throw error;
    });
    if (!draft) return void res.status(409).json({ error: "Form changed or submitted. Reload before editing." });
    res.json(draft);
  } catch (error) { next(error); }
});

// GOV-03/09. Only the signed-in owner may request or stop registration mail.
router.post("/membership", requireMember, async (req, res, next) => {
  try {
    const id = await draftOwner(req);
    if (!id) return res.sendStatus(403);
    const enabled = req.body?.registrationReminder;
    if (typeof enabled !== "boolean") return res.sendStatus(400);
    if (enabled && process.env.MEMBERSHIP_INTEREST_ENABLED !== "true") return res.sendStatus(503);
    const count = await prisma.$executeRaw`INSERT INTO public."RegistrationReminderLedger" ("authUserId","interestAt","optedOut")
      SELECT u.id, CASE WHEN ${enabled} THEN now() ELSE NULL END, NOT ${enabled}
      FROM public."AuthUser" u WHERE u.id=${id} AND (NOT ${enabled} OR (u."verifiedAt" IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM public."Member" m WHERE m."authUserId"=u.id OR lower(m.email)=lower(u.email))
        AND NOT EXISTS (SELECT 1 FROM public."FormDraft" f WHERE f."authUserId"=u.id AND f."formType"='membership' AND (f.status<>'incomplete' OR f."submittedAt" IS NOT NULL OR f."paymentStatus"<>'pending'))))
      ON CONFLICT ("authUserId") DO UPDATE SET "interestAt"=EXCLUDED."interestAt","optedOut"=EXCLUDED."optedOut"`;
    if (!count) return res.sendStatus(409);
    return res.json({ enabled });
  } catch (error) { next(error); }
});

export default router;
