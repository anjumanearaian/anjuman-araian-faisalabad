import { currentBusinessFees } from "../lib/membershipFeeSchedule";
import { packageOrder } from "../lib/membershipFees";
import { businessBySlug, CouponSchema, couponsOf, couponState, extrasReady, newCouponCode, publicOffers, saveExtras, withExtras } from "../lib/businessExtras";
import { deleteCoupon, usedNumbers } from "../lib/couponTickets";
import { businessSlug } from "../lib/businessLinks";
import { claimBusiness, countReach, ownedBusinesses, publicItems, shopOwner, startYear } from "../lib/businessShop";
import { openFor } from "../lib/siteParts";
import { isBot } from "../lib/visits";
import { CATEGORY_MODULE, planCategories, savedCategories } from "../lib/businessCategories";
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";

import prisma from "../lib/prisma";
import { requireMember, requireWelfareAdmin, signedInMember } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { cleanupRemovedFiles } from "../lib/fileCleanup";
import { MASTER_EMAIL, emailFrame, sendEmail } from "../lib/email";
import { createApplicationPacketPdf, rowsFromRecord } from "../lib/applicationPacketPdf";

const router = Router();

const storedFileUrl = z.string().refine(
  (value) => value.startsWith("https://") || value.startsWith("http://") || value.startsWith("/uploads/") || value.startsWith("/api/files/"),
  { message: "Must be a valid uploaded file URL" }
);

const optionalStoredFileUrl = z.preprocess(
  (value) => typeof value === "string" && !value.trim() ? undefined : value,
  storedFileUrl.nullable().optional(),
);

// GOV-03/09: actual custom metadata, not an unexplained placeholder.
function businessOtherMissing(body:any,previous?:any){
 return ["category","paymentMethod"].find(key=>typeof body[key]==="string"&&/^(other|others|other\s*\/\s*add new)$/i.test(body[key].trim())&&body[key]!==previous?.[key]);
}
const BusinessSchema = z.object({
  businessName: z.string().trim().min(2).max(150),
  ownerName: z.string().trim().min(2).max(100),
  category: z.string().trim().min(1).max(100),
  city: z.string().trim().min(2).max(100),
  address: z.string().trim().min(5).max(300),
  phone: z.string().trim().regex(/^\+?[0-9\s-]{10,20}$/, "Invalid phone number"),
  whatsapp: z.string().trim().optional().default(""),
  email: z.string().trim().email().optional().or(z.literal("")).default(""),
  website: z.string().trim().url().optional().or(z.literal("")).default(""),
  socialLinks: z.string().trim().optional().default(""),
  productsServices: z.string().trim().max(1000).optional().default(""),
  discountOffer: z.string().trim().max(500).optional().default(""),
  description: z.string().trim().max(2000).optional().default(""),
  establishedYear: z.number().int().min(1700).refine((y) => y <= new Date().getFullYear(), "This year has not come yet.").nullable().optional(),
  history: z.string().trim().max(4000).optional(),
  sponsorshipPackage: z.string().trim().regex(/^[a-z0-9_]{1,60}$/).optional().default("basic"),
  logoUrl: optionalStoredFileUrl,
  iconUrl: optionalStoredFileUrl,
  paymentProofUrl: optionalStoredFileUrl,
  additionalPhotos: z.array(storedFileUrl).optional().default([]),
  paymentSenderName: z.string().trim().max(180).optional(),
  paymentMethod: z.string().trim().max(80).optional(),
  paymentReference: z.string().trim().max(180).optional(),
});

// An edit changes only what was sent. Without this, a missing field took its default and a paid package fell back to "basic".
const BusinessUpdateSchema = z.object(Object.fromEntries(Object.entries(BusinessSchema.shape).map(([key, field]: [string, any]) => [key, (field instanceof z.ZodDefault ? field.removeDefault() : field).optional()])));

const AdminBusinessSchema = BusinessSchema.extend({
  status: z.enum(["pending", "approved", "rejected"]).optional().default("pending"),
  paymentStatus: z.enum(["pending", "submitted", "received", "verified", "rejected", "not_required"]).optional().default("pending"),
  adminNote: z.string().max(1000).optional(),
  memberNo: z.string().trim().max(100).optional(),
});

function parsePhotos(value?: string | null) {
  try { return value ? JSON.parse(value) as string[] : []; } catch { return []; }
}

// GOV-04: the listing fee comes from the approved fee record, never from code.
async function packageAmount(db: any, pkg: string, member: boolean) {
  const fees = await currentBusinessFees(db), fee = fees.find((f) => f.key === pkg) || fees[0];
  return member ? fee.memberAmount : fee.amount;
}
/** Order of the public directory, from the package settings. */
function packageRank(fees: Awaited<ReturnType<typeof currentBusinessFees>>) {
  const score = new Map(fees.map((f) => [f.key, packageOrder(f)]));
  return (pkg: string) => score.get(pkg) || 0;
}
/** The member number given when the listing was made. The price group of a listing follows this record. */
async function listingMemberNo(tx: any, businessId: string): Promise<string | null> {
  const [row] = await tx.$queryRaw<any[]>`SELECT "afterData"->>'memberNo' AS "memberNo" FROM "BusinessAuditLog" WHERE "businessId" = ${businessId} AND "action" IN ('public_submitted','admin_created') ORDER BY "createdAt" LIMIT 1`;
  return row?.memberNo || null;
}
/** No payment is needed: the package was free when the listing was made, or it is free for this owner now. */
async function isFreeListing(db: any, business: { id: string; sponsorshipPackage: string }): Promise<boolean> {
  const [row] = await db.$queryRaw<any[]>`SELECT "afterData"->>'freePackage' AS free FROM "BusinessAuditLog" WHERE "businessId" = ${business.id} AND "action" IN ('public_submitted','admin_created') ORDER BY "createdAt" LIMIT 1`;
  return row?.free === business.sponsorshipPackage || (await packageAmount(db, business.sponsorshipPackage, Boolean(await listingMemberNo(db, business.id)))) === 0;
}
/** An approved member who is not archived. Lapsed memberships have the status "expired", so they pay the normal price. */
async function approvedMember(where: { user?: { id: string; email?: string }; memberNo?: string }): Promise<string | null> {
  const [row] = where.memberNo
    ? await prisma.$queryRaw<any[]>`SELECT "memberNo" FROM "Member" WHERE lower("memberNo") = lower(${where.memberNo}) AND status = 'approved' AND NOT COALESCE("isArchived", false) LIMIT 1`
    : await prisma.$queryRaw<any[]>`SELECT "memberNo" FROM "Member" WHERE ("authUserId" = ${where.user!.id} OR id = ${where.user!.id}) AND status = 'approved' AND NOT COALESCE("isArchived", false) LIMIT 1`;
  return row?.memberNo || null;
}

function financeGuardMessage(error: any) {
  const message = String(error?.message || "");
  if (/Finance approval|payment proof/i.test(message) && /payment status|verification/i.test(message)) {
    return "Final payment verification is completed only from Finance Verification after the payment proof is approved.";
  }
  return "";
}

function clientIp(req: Request) {
  const forwarded = req.headers["x-forwarded-for"];
  if (Array.isArray(forwarded)) return forwarded[0]?.split(",")[0]?.trim() || req.ip || null;
  if (typeof forwarded === "string") return forwarded.split(",")[0]?.trim() || req.ip || null;
  return req.ip || null;
}

export async function auditBusiness(
  tx: any,
  req: Request,
  businessId: string,
  action: string,
  beforeData?: any,
  afterData?: any,
) {
  const user = (req as any).user || null;
  const actorId = user?.id ? String(user.id) : null;
  const actorRole = user?.role ? String(user.role) : "public";
  const actorName = !user ? "Public submitter" : ["member", "applicant"].includes(actorRole) ? "Business owner" : `Admin (${actorRole})`;
  const beforeJson = beforeData ? JSON.stringify(beforeData) : null;
  const afterJson = afterData ? JSON.stringify(afterData) : null;
  await tx.$executeRaw`
    INSERT INTO "BusinessAuditLog" (
      "businessId", "action", "actorId", "actorName", "actorRole", "ipAddress", "userAgent", "beforeData", "afterData"
    ) VALUES (
      ${businessId}, ${action}, ${actorId}, ${actorName}, ${actorRole}, ${clientIp(req)}, ${req.get("user-agent") || null},
      ${beforeJson}::jsonb, ${afterJson}::jsonb
    )
  `;
}

async function syncBusinessPaymentSubmission(tx: any, business: any, params: {
  paymentSenderName?: string;
  paymentMethod?: string;
  paymentReference?: string;
  supportingDocuments?: string[];
  resubmitRejected?: boolean;
  memberNo?: string | null;
}) {
  if (!business.paymentProofUrl) return;

  const sourceKey = `business-registration:${business.id}`;
  const pkg = String(business.sponsorshipPackage || "basic"), fees = await currentBusinessFees(tx);
  const memberNo = params.memberNo !== undefined ? params.memberNo : await listingMemberNo(tx, business.id);
  const category = (fees.find((f) => f.key === pkg) || fees[0]).incomeHead;
  let amount = await packageAmount(tx, pkg, Boolean(memberNo));
  const note = `Business Directory payment proof awaiting Finance Verification. ${memberNo ? `Member price (${memberNo}).` : "Non-member price."}`;
  const senderName = String(params.paymentSenderName || "").trim() || business.ownerName;
  const documents = JSON.stringify(params.supportingDocuments || parsePhotos(business.additionalPhotos));
  const existing = await tx.$queryRaw<Array<{ id: string; status: string; category: string; amount: number }>>`
    SELECT "id", "status", "category", "amount" FROM "PaymentSubmission"
    WHERE "sourceKey" = ${sourceKey}
    LIMIT 1
  `;

  // A free package has nothing for Finance to check.
  if (!existing.length && amount === 0) return;
  if (!existing.length) {
    await tx.$executeRaw`
      INSERT INTO "PaymentSubmission" (
        "sourceType", "sourceRecordId", "sourceKey", "payerName", "senderName", "category", "amount", "currency",
        "paymentMethod", "transactionReference", "proofUrl", "supportingDocuments", "description", "status"
      ) VALUES (
        'business', ${business.id}, ${sourceKey}, ${business.businessName}, ${senderName},
        ${category}, ${amount}, 'PKR', ${params.paymentMethod || null}, ${params.paymentReference || null},
        ${business.paymentProofUrl}, ${documents}, ${note}, 'pending'
      )
    `;
    return;
  }

  // The price quoted when the listing was made stays, unless the package itself is changed.
  if (existing[0].category === category && Number(existing[0].amount) > 0) amount = Number(existing[0].amount);
  const queueStatus = String(existing[0].status || "").toLowerCase();
  if (queueStatus === "approved") return;
  if (queueStatus === "rejected" && !params.resubmitRejected) return;

  await tx.$executeRaw`
    UPDATE "PaymentSubmission"
    SET "payerName" = ${business.businessName},
        "senderName" = ${senderName},
        "category" = ${category},
        "amount" = ${amount},
        "paymentMethod" = COALESCE(${params.paymentMethod || null}, "paymentMethod"),
        "transactionReference" = COALESCE(${params.paymentReference || null}, "transactionReference"),
        "proofUrl" = ${business.paymentProofUrl},
        "supportingDocuments" = ${documents},
        "description" = ${note},
        "status" = 'pending',
        "reviewedByAdminId" = NULL,
        "reviewedByName" = NULL,
        "reviewedByRole" = NULL,
        "reviewedAt" = NULL,
        "reviewNote" = NULL,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "sourceKey" = ${sourceKey}
      AND "status" <> 'approved'
  `;
}

router.get("/", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || "1")) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || "20")) || 20));
    const [businesses, total] = await Promise.all([
      prisma.business.findMany({ skip: (page - 1) * limit, take: limit, orderBy: { createdAt: "desc" } }),
      prisma.business.count(),
    ]);
    const changed = await prisma.$queryRaw<any[]>`SELECT "businessId", max("createdAt") AS at FROM "BusinessAuditLog" WHERE action = 'owner_updated' AND "businessId" = ANY(${businesses.map((b) => b.id)}::text[]) GROUP BY "businessId"`;
    res.json({ businesses: (await withExtras(businesses)).map(b => ({ ...b, ownerChangedAt: changed.find((c) => c.businessId === b.id)?.at || null, additionalPhotos: parsePhotos(b.additionalPhotos) })), pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } });
  } catch (err) { next(err); }
});

router.get("/published", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || "1")) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "20")) || 20));
    const [all, fees] = await Promise.all([
      prisma.business.findMany({ where: { status: "approved" }, orderBy: { createdAt: "desc" }, select: { id: true, sponsorshipPackage: true } }), currentBusinessFees(prisma),
    ]);
    const rank = packageRank(fees), social = new Set(fees.filter((f) => f.social).map((f) => f.key)), hidden = new Set(fees.filter((f) => !f.directory).map((f) => f.key));
    // A bazaar-only package sells in the bazaar and is not shown among the companies.
    const keys = all.filter((b) => !hidden.has(b.sponsorshipPackage)), total = keys.length;
    const ids = keys.sort((a, b) => rank(b.sponsorshipPackage) - rank(a.sponsorshipPackage)).slice((page - 1) * limit, page * limit).map((x) => x.id);
    const rows = await prisma.business.findMany({ where: { id: { in: ids } } });
    const businesses = ids.map((id) => rows.find((row) => row.id === id)!).filter(Boolean);
    const formatted = (await withExtras(businesses)).map(b => {
      const { paymentProofUrl, adminNote, paymentStatus, ...safe } = b;
      // Social links are part of the package, so they are not sent for a package without them.
      return { ...safe, slug: businessSlug(b), socialLinks: social.has(b.sponsorshipPackage) ? b.socialLinks : "", additionalPhotos: parsePhotos(b.additionalPhotos) };
    });
    res.json({ businesses: formatted, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } });
  } catch (err) { next(err); }
});

// The one list of categories. Everyone reads it; the office changes it.
router.get("/categories", async (_req: Request, res: Response, next: NextFunction) => {
  try { res.set("Cache-Control", "public, max-age=30").json({ categories: (await savedCategories(prisma)).list }); } catch (err) { next(err); }
});
const categoryState = async (db: any) => {
  const [{ list, version }, used] = await Promise.all([savedCategories(db), db.$queryRaw`SELECT category, count(*)::int AS n FROM "Business" GROUP BY category` as Promise<Array<{ category: string; n: number }>>]);
  const count = new Map(used.map((u) => [u.category, u.n])), extra = used.map((u) => u.category).filter((c) => !list.includes(c)).sort();
  return { version, rows: [...list, ...extra].map((name) => ({ name, businesses: count.get(name) || 0, listed: list.includes(name) })) };
};
router.get("/categories/manage", requireWelfareAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  try { res.set("Cache-Control", "private, no-store").json(await categoryState(prisma)); } catch (err) { next(err); }
});
router.put("/categories/manage", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user: any = (req as any).user || {}, out = await prisma.$transaction(async (tx: any) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CATEGORY_MODULE}))`;
      const now = await categoryState(tx);
      if ((req.body?.baseVersion ?? null) !== now.version) return { status: 409, error: "Someone else changed the list after you opened it. Refresh and try again." };
      const plan = planCategories(req.body?.rows, now.rows.map((r) => r.name));
      if (plan.error) return { status: 400, error: plan.error };
      const sent = new Set((req.body.rows as any[]).map((r) => r?.was)), lost = now.rows.find((r) => r.businesses > 0 && !sent.has(r.name));
      if (lost) return { status: 409, error: `“${lost.name}” still has ${lost.businesses} business${lost.businesses === 1 ? "" : "es"}. Give it the name of another category first; they will move there.` };
      // Every business that moves gets its own audit entry. Read all of them first, so one move cannot catch the next.
      const moving: any[] = plan.moves.length ? await tx.business.findMany({ where: { category: { in: plan.moves.map(([was]) => was) } } }) : [], to = new Map(plan.moves);
      for (const b of moving) {
        const after = await tx.business.update({ where: { id: b.id }, data: { category: to.get(b.category) } });
        await auditBusiness(tx, req, b.id, "category_renamed", b, after);
      }
      await tx.$executeRaw`INSERT INTO "GovernanceAuditLog" (module, "recordId", action, "actorAdminId", "actorName", "actorRole", "beforeData", "afterData", "createdAt")
        VALUES (${CATEGORY_MODULE}, 'list', 'business_categories_saved', ${user.id ? String(user.id) : null}, ${String(user.username || user.email || "Admin")}, ${user.role ? String(user.role) : null},
          ${JSON.stringify({ version: now.version, list: now.rows.filter((r) => r.listed).map((r) => r.name) })}::jsonb, ${JSON.stringify({ list: plan.list, moves: plan.moves })}::jsonb, clock_timestamp() AT TIME ZONE 'UTC')`;
      return { status: 200, moved: moving.length };
    });
    if (out.error) return void res.status(out.status).json({ error: out.error });
    res.json({ moved: out.moved, ...(await categoryState(prisma)) });
  } catch (err) { next(err); }
});

// GOV-03/05/09: an archived business leaves every public page and the bazaar. All its records stay, and it can come back.
const ArchiveSchema = z.object({ archive: z.boolean(), reason: z.string().trim().max(500).optional().default("") }).strict().refine((v) => !v.archive || v.reason.length >= 3, "Write a short reason.");
router.patch("/:id/archive", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id), input = ArchiveSchema.safeParse(req.body);
    if (!input.success) return void res.status(400).json({ error: input.error.issues[0]?.message || "Check the form and try again." });
    const row = await prisma.$transaction(async (tx: any) => {
      await tx.$queryRaw`SELECT id FROM "Business" WHERE id = ${id} FOR UPDATE`;
      const before = await tx.business.findUnique({ where: { id } });
      if (!before) return null;
      if ((before.status === "archived") === input.data.archive) return before;
      let status = "archived";
      if (!input.data.archive) {
        // It returns to the status it had before it was archived.
        const [last] = await tx.$queryRaw`SELECT "beforeData"->>'status' AS status FROM "BusinessAuditLog" WHERE "businessId" = ${id} AND action = 'business_archived' ORDER BY "createdAt" DESC, id DESC LIMIT 1`;
        status = ["approved", "rejected"].includes(last?.status) ? last.status : "pending";
      }
      const after = await tx.business.update({ where: { id }, data: { status } });
      await auditBusiness(tx, req, id, input.data.archive ? "business_archived" : "business_restored", before, { ...after, ...(input.data.reason ? { archiveReason: input.data.reason } : {}) });
      return after;
    });
    if (!row) return void res.status(404).json({ error: "Business not found" });
    res.json({ ...row, additionalPhotos: parsePhotos(row.additionalPhotos) });
  } catch (err) { next(err); }
});

// The form shows the price the server will use for this visitor.
router.get("/price-group", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await signedInMember(req);
    res.set("Cache-Control", "private, no-store").json({ member: Boolean(user && (await approvedMember({ user }))) });
  } catch (err) { next(err); }
});

// GOV-03/14: the public page of one business, its open offers, and one coupon by its code.
router.get("/profile/:slug", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const row = await businessBySlug(req.params.slug);
    if (!row) return void res.status(404).json({ error: "This business is not in the directory." });
    if (!isBot(String(req.get("user-agent") || ""))) await countReach(row.id, "page");
    const [b] = await withExtras([row]), { paymentProofUrl, adminNote, paymentStatus, status, ...safe } = b;
    const social = (await currentBusinessFees(prisma)).find((p) => p.key === b.sponsorshipPackage)?.social;
    res.json({ business: { ...safe, slug: businessSlug(b), socialLinks: social ? b.socialLinks : "", additionalPhotos: parsePhotos(b.additionalPhotos) }, offers: (await openFor(req, "coupons")) ? await publicOffers({ businessId: b.id }) : [], items: (await openFor(req, "bazaar")) ? await publicItems({ businessId: b.id }) : [] });
  } catch (err) { next(err); }
});
router.get("/offers", async (_req: Request, res: Response, next: NextFunction) => {
  try { res.json({ offers: await publicOffers() }); } catch (err) { next(err); }
});
router.get("/offer/:code", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const code = String(req.params.code).toUpperCase(), [offer] = await publicOffers({ code });
    if (!offer) return void res.status(404).json({ error: "No coupon has this code." });
    // How often a coupon was opened, for the office. No personal detail is kept.
    if (offer.state === "open" && !isBot(String(req.get("user-agent") || ""))) await prisma.$executeRaw`UPDATE "BusinessCoupon" SET opens = opens + 1 WHERE code = ${code}`;
    res.set("Cache-Control", "no-store").json({ offer });
  } catch (err) { next(err); }
});
// GOV-05/07: the office makes, changes and closes coupons. Every change goes to the audit history of the business.
router.get("/:id/coupons", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const row = await prisma.business.findUnique({ where: { id: String(req.params.id) }, select: { sponsorshipPackage: true, status: true } });
    if (!row) return void res.status(404).json({ error: "Business not found" });
    const ready = await extrasReady(), allowed = Boolean((await currentBusinessFees(prisma)).find((p) => p.key === row.sponsorshipPackage)?.coupons);
    res.json({ ready, allowed, approved: row.status === "approved", coupons: ready ? (await couponsOf(String(req.params.id))).map((c) => ({ ...c, state: couponState(c, allowed && row.status === "approved") })) : [] });
  } catch (err) { next(err); }
});
const saveCoupon = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const businessId = String(req.params.id), couponId = req.params.couponId ? String(req.params.couponId) : null, c = req.body;
    const row = await prisma.business.findUnique({ where: { id: businessId } });
    if (!row) return void res.status(404).json({ error: "Business not found" });
    if (!(await extrasReady())) return void res.status(503).json({ error: "Coupons are not switched on yet." });
    if (!couponId && !(await currentBusinessFees(prisma)).find((p) => p.key === row.sponsorshipPackage)?.coupons) return void res.status(409).json({ error: "The package of this business has no coupons. Change the package, or allow coupons for it in Settings, Fees." });
    const saved = await prisma.$transaction(async (tx: any) => {
      const before = couponId ? (await couponsOf(businessId, tx)).find((x) => x.id === couponId) : null;
      if (couponId && !before) return null;
      const code = before?.code || newCouponCode();
      if (before) await tx.$executeRaw`UPDATE "BusinessCoupon" SET discount = ${c.discount}, title = ${c.title}, terms = ${c.terms}, "membersOnly" = ${c.membersOnly}, popup = ${c.popup}, "startsOn" = ${c.startsOn}::date, "endsOn" = ${c.endsOn}::date, active = ${c.active}, "updatedAt" = CURRENT_TIMESTAMP WHERE id = ${couponId}`;
      else await tx.$executeRaw`INSERT INTO "BusinessCoupon" ("businessId", code, discount, title, terms, "membersOnly", popup, "startsOn", "endsOn", active) VALUES (${businessId}, ${code}, ${c.discount}, ${c.title}, ${c.terms}, ${c.membersOnly}, ${c.popup}, ${c.startsOn}::date, ${c.endsOn}::date, ${c.active})`;
      const after = (await couponsOf(businessId, tx)).find((x) => x.code === code);
      await auditBusiness(tx, req, businessId, before ? "coupon_changed" : "coupon_created", before, after);
      return after;
    });
    if (!saved) return void res.status(404).json({ error: "Coupon not found" });
    res.status(couponId ? 200 : 201).json(saved);
  } catch (err) { next(err); }
};
router.post("/:id/coupons", requireWelfareAdmin, validate(CouponSchema), saveCoupon);
router.put("/:id/coupons/:couponId", requireWelfareAdmin, validate(CouponSchema), saveCoupon);
router.delete("/:id/coupons/:couponId", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const businessId = String(req.params.id);
    if (!(await extrasReady())) return void res.status(404).json({ error: "Coupon not found" });
    await prisma.$transaction(async (tx: any) => { const { coupon, numbers } = await deleteCoupon(tx, businessId, String(req.params.couponId)); await auditBusiness(tx, req, businessId, "coupon_deleted", { ...coupon, unusedNumbers: numbers }, null); });
    res.json({ deleted: true });
  } catch (err: any) { if ([404, 409].includes(err?.status)) return void res.status(err.status).json({ error: err.message }); next(err); }
});

// GOV-03/09: share only a limited profile summary.
router.get("/:id/share-summary",requireWelfareAdmin,async(req,res,next)=>{
 res.set("Cache-Control","private, no-store");
 try{
 const id=z.string().uuid().parse(req.params.id);
 const row=await prisma.business.findUnique({where:{id},select:{businessName:true,category:true,city:true,productsServices:true,status:true}});
 if(!row)return void res.sendStatus(404);
 const pdf=createApplicationPacketPdf({title:"BUSINESS PROFILE SUMMARY",status:row.status,rows:[["Business",row.businessName],["Category",row.category],["City",row.city],["Products / services",row.productsServices],["Notice","Summary only; not a receipt or publication permission."]]});
 res.json({filename:"Business-profile-summary.pdf",pdfBase64:pdf.toString("base64")});
 }catch(e){next(e);}
});
router.get("/:id/audit", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const exists = await prisma.business.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return void res.status(404).json({ error: "Business not found" });
    const rows = await prisma.$queryRaw<any[]>`
      SELECT "id", "businessId", "action", "actorId", "actorName", "actorRole", "ipAddress", "userAgent", "beforeData", "afterData", "createdAt"
      FROM "BusinessAuditLog"
      WHERE "businessId" = ${id}
      ORDER BY "createdAt" DESC
      LIMIT 200
    `;
    res.json(rows);
  } catch (err) { next(err); }
});

router.post("/submit", validate(BusinessSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const missing=businessOtherMissing(req.body);if(missing)return void res.status(400).json({error:"Specify Other for "+missing+"."});
    const {
      paymentSenderName, paymentMethod, paymentReference,
      additionalPhotos = [], paymentProofUrl, establishedYear, history, iconUrl, ...businessFields
    } = req.body;

    if (!(await currentBusinessFees(prisma)).some((f) => f.active && f.key === businessFields.sponsorshipPackage)) return void res.status(400).json({ error: "This package is no longer open. Refresh the page and choose another." });
    // The member price needs a signed-in account that holds an approved, current membership. A typed number is not proof.
    const user = await signedInMember(req);
    const memberNo = user ? await approvedMember({ user }) : null;
    const free = (await packageAmount(prisma, businessFields.sponsorshipPackage, Boolean(memberNo))) === 0;
    if (!free && !paymentProofUrl) return void res.status(400).json({ error: "Payment slip / receipt is required." });

    const created = await prisma.$transaction(async (tx: any) => {
      const newBusiness = await tx.business.create({
        data: {
          ...businessFields,
          paymentProofUrl: free ? null : paymentProofUrl,
          additionalPhotos: JSON.stringify(additionalPhotos),
          status: "pending",
          paymentStatus: free ? "not_required" : "submitted",
        },
      });
      await syncBusinessPaymentSubmission(tx, newBusiness, { paymentSenderName, paymentMethod, paymentReference, supportingDocuments: additionalPhotos, memberNo });
      const extras = await saveExtras(tx, newBusiness.id, { establishedYear, history, iconUrl });
      if (user) await claimBusiness(tx, newBusiness.id, user.id);
      await auditBusiness(tx, req, newBusiness.id, "public_submitted", null, { ...newBusiness, ...extras, memberNo, freePackage: free ? newBusiness.sponsorshipPackage : null });
      return newBusiness;
    });

    const businessSubmissionAttachment = [{
      filename: `Business-${created.id}-Submission.pdf`,
      content: createApplicationPacketPdf({
        title: "BUSINESS DIRECTORY APPLICATION",
        reference: created.id,
        status: "Submitted",
        generatedAt: created.createdAt,
        rows: rowsFromRecord(created as any, ["id", "logoUrl", "paymentProofUrl", "additionalPhotos"]),
      }),
      contentType: "application/pdf",
    }];

    const businessNotifications = [
      sendEmail(MASTER_EMAIL, `New business directory submission: ${created.businessName}`, emailFrame("Business directory submission", `<p><strong>${created.businessName}</strong> has submitted a business profile for admin review.</p><p>Owner: ${created.ownerName}<br>City: ${created.city}<br>Package: ${created.sponsorshipPackage}<br>Payment proof: uploaded</p><p>The submitted business form is attached for the official record.</p>`), businessSubmissionAttachment),
      ...(created.email ? [sendEmail(created.email, "Business directory submission received", emailFrame("Business submission received", `<p>Dear ${created.ownerName},</p><p>Your business profile for <strong>${created.businessName}</strong> has been received and sent to the administration. ${free ? "Your package is free, so there is nothing to pay." : "Finance will check your payment slip."}</p><p>A copy of the submitted business form is attached.</p>`), businessSubmissionAttachment)] : []),
    ];
    const businessNotificationResults = await Promise.allSettled(businessNotifications);
    for (const result of businessNotificationResults) if (result.status === "rejected") console.error("[BUSINESS_SUBMISSION_EMAIL_FAILED]", result.reason);

    res.status(201).json({ ...created, additionalPhotos: parsePhotos(created.additionalPhotos) });
  } catch (err) { next(err); }
});

router.post("/admin", requireWelfareAdmin, validate(AdminBusinessSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const missing=businessOtherMissing(req.body);if(missing)return void res.status(400).json({error:"Specify Other for "+missing+"."});
    const {
      paymentSenderName, paymentMethod, paymentReference,
      additionalPhotos = [], paymentProofUrl, status = "pending", paymentStatus = "pending", adminNote, memberNo: typedMemberNo, establishedYear, history, iconUrl,
      ...businessFields
    } = req.body;
    if (!(await currentBusinessFees(prisma)).some((f) => f.key === businessFields.sponsorshipPackage)) return void res.status(400).json({ error: "Choose a listing package." });
    const memberNo = typedMemberNo ? await approvedMember({ memberNo: typedMemberNo }) : null;
    if (typedMemberNo && !memberNo) return void res.status(409).json({ error: "No approved, current member has this number. Correct it, or leave it empty for the non-member price." });

    const free = (await packageAmount(prisma, businessFields.sponsorshipPackage, Boolean(memberNo))) === 0;
    const effectivePaymentStatus = free ? "not_required" : ["verified", "not_required"].includes(paymentStatus) ? (paymentStatus === "verified" ? "received" : "pending") : paymentStatus;
    if (!free && status === "approved" && effectivePaymentStatus !== "received") {
      return void res.status(409).json({ error: "For an approved listing, payment must be Received / Admin Checked. Finance verification remains separate." });
    }
    if (!free && status === "approved" && !paymentProofUrl) {
      return void res.status(409).json({ error: "Upload a payment slip, receipt or cash receipt before approving the listing so Accounts can verify it." });
    }

    const created = await prisma.$transaction(async (tx: any) => {
      const newBusiness = await tx.business.create({
        data: {
          ...businessFields,
          paymentProofUrl: paymentProofUrl || null,
          additionalPhotos: JSON.stringify(additionalPhotos),
          status,
          paymentStatus: effectivePaymentStatus,
          adminNote: adminNote || "Created manually by admin.",
        },
      });
      await syncBusinessPaymentSubmission(tx, newBusiness, { paymentSenderName, paymentMethod, paymentReference, supportingDocuments: additionalPhotos, memberNo });
      const extras = await saveExtras(tx, newBusiness.id, { establishedYear, history, iconUrl });
      if (status === "approved") await startYear(tx, newBusiness.id);
      await auditBusiness(tx, req, newBusiness.id, "admin_created", null, { ...newBusiness, ...extras, memberNo, freePackage: free ? newBusiness.sponsorshipPackage : null });
      return newBusiness;
    });

    res.status(201).json({ ...created, additionalPhotos: parsePhotos(created.additionalPhotos) });
  } catch (err: any) {
    const guarded = financeGuardMessage(err);
    if (guarded) return void res.status(409).json({ error: guarded });
    next(err);
  }
});

// ─── The owner: see and change the own listing ───
// Texts, contacts and pictures change at once and stay in the history. The name, category and package of an approved listing are for the office.
const OwnerEditSchema = BusinessUpdateSchema.omit({ additionalPhotos: true });
const OFFICE_ONLY = ["businessName", "category", "sponsorshipPackage", "paymentProofUrl"];
async function ownListings(req: Request) {
  const who = await shopOwner(req), ids = who ? await ownedBusinesses(who) : [];
  return ids.length ? prisma.business.findMany({ where: { id: { in: ids } }, orderBy: { createdAt: "desc" } }) : [];
}
const ownView = async (rows: any[]) => Promise.all((await withExtras(rows)).map(async (b) => ({ ...b, slug: b.status === "approved" ? businessSlug(b) : "", additionalPhotos: parsePhotos(b.additionalPhotos), free: !b.paymentProofUrl && (await isFreeListing(prisma, b)) })));
router.get("/mine", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try { res.set("Cache-Control", "private, no-store").json({ businesses: await ownView(await ownListings(req)) }); } catch (err) { next(err); }
});
router.put("/mine/:id", requireMember, validate(OwnerEditSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const previous = (await ownListings(req)).find((b) => b.id === String(req.params.id));
    if (!previous) return void res.status(404).json({ error: "This business is not connected to your account." });
    if (previous.status === "archived") return void res.status(409).json({ error: "The office has taken this business off the website. Please contact the office first." });
    const { paymentSenderName, paymentMethod, paymentReference, establishedYear, history, iconUrl, ...data } = req.body as any, waiting = previous.status !== "approved";
    if (!waiting && OFFICE_ONLY.some((key) => data[key] !== undefined && data[key] !== (previous as any)[key])) return void res.status(409).json({ error: "The name, category and package of an approved business are changed by the office. Please contact the office." });
    const missing = businessOtherMissing(req.body, previous); if (missing) return void res.status(400).json({ error: "Specify Other for " + missing + "." });
    if (data.sponsorshipPackage && data.sponsorshipPackage !== previous.sponsorshipPackage && !(await currentBusinessFees(prisma)).some((f) => f.active && f.key === data.sponsorshipPackage)) return void res.status(400).json({ error: "This package is no longer open. Refresh the page and choose another." });
    const proofChanged = data.paymentProofUrl !== undefined && data.paymentProofUrl !== previous.paymentProofUrl, packageChanged = data.sponsorshipPackage !== undefined && data.sponsorshipPackage !== previous.sponsorshipPackage;
    if ((proofChanged || packageChanged) && (await prisma.$queryRaw<unknown[]>`SELECT 1 FROM "PaymentSubmission" WHERE "sourceType" = 'business' AND "sourceRecordId" = ${previous.id} AND "status" = 'approved' LIMIT 1`).length) return void res.status(409).json({ error: "Finance has already checked this payment, so the package and the slip cannot change here. Please contact the office." });
    if (waiting) {
      const next = { ...previous, ...data }, free = !next.paymentProofUrl && (await isFreeListing(prisma, next));
      if (!free && !next.paymentProofUrl) return void res.status(400).json({ error: "This package has a price. Please upload the payment slip." });
      // A corrected form goes back to the office.
      data.status = "pending";
      if (free) data.paymentStatus = "not_required"; else if (proofChanged || ["not_required", "rejected"].includes(previous.paymentStatus)) data.paymentStatus = "submitted";
    }
    const updated = await prisma.$transaction(async (tx: any) => {
      const row = await tx.business.update({ where: { id: previous.id }, data });
      if (waiting) await syncBusinessPaymentSubmission(tx, row, { paymentSenderName, paymentMethod, paymentReference, resubmitRejected: proofChanged });
      const extras = await saveExtras(tx, previous.id, { establishedYear, history, iconUrl });
      await auditBusiness(tx, req, previous.id, "owner_updated", previous, { ...row, ...extras });
      return row;
    });
    // Replaced pictures are kept; only the office removes files.
    res.json((await ownView([updated]))[0]);
  } catch (err: any) {
    const guarded = financeGuardMessage(err); if (guarded) return void res.status(409).json({ error: guarded });
    next(err);
  }
});

router.patch("/:id/status", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const { status, paymentStatus, adminNote } = req.body;
    const validStatuses = ["pending", "approved", "rejected"];
    const validPayments = ["pending", "submitted", "received", "verified", "rejected", "not_required"];
    if (status && !validStatuses.includes(status)) return void res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` });
    if (paymentStatus && !validPayments.includes(paymentStatus)) return void res.status(400).json({ error: `Invalid payment status. Must be one of: ${validPayments.join(", ")}` });

    const current = await prisma.business.findUnique({ where: { id } });
    if (!current) return void res.status(404).json({ error: "Business not found" });
    if (current.status === "archived") return void res.status(409).json({ error: "This business is in the archive. Restore it first." });

    let nextPaymentStatus = paymentStatus as string | undefined;
    // A slip that was sent for an earlier price still goes to Finance.
    const free = !current.paymentProofUrl && (await isFreeListing(prisma, current));
    if (free && status === "approved") nextPaymentStatus = "not_required";
    else if (nextPaymentStatus === "not_required" && !free) return void res.status(409).json({ error: "This package has a price, so its payment has to be checked." });
    if (nextPaymentStatus === "verified" && current.paymentStatus !== "verified") {
      if (status === "approved") nextPaymentStatus = "received";
      else return void res.status(409).json({ error: "Final payment verification is completed from the Finance Verification queue." });
    }

    const effectivePayment = nextPaymentStatus || current.paymentStatus;
    if (!free && status === "approved" && !["received", "verified"].includes(effectivePayment)) {
      return void res.status(409).json({ error: "Review the uploaded payment slip and mark it Received / Admin Checked before approving this business listing." });
    }
    if (!free && status === "approved" && !current.paymentProofUrl) {
      return void res.status(409).json({ error: "A payment slip/receipt is required before approving this listing so it remains linked to Finance Verification." });
    }

    const updated = await prisma.$transaction(async (tx: any) => {
      const row = await tx.business.update({
        where: { id },
        data: {
          status,
          paymentStatus: nextPaymentStatus,
          adminNote,
        },
      });
      if (status === "approved" && current.status !== "approved") await startYear(tx, id);
      await auditBusiness(tx, req, id, "status_changed", current, row);
      return row;
    });
    if (updated.email && status && ["approved", "rejected"].includes(status)) {
      try {
        const approvalAttachments = status === "approved" ? [{
          filename: `Business-${updated.id}-Approved.pdf`,
          content: createApplicationPacketPdf({
            title: "APPROVED BUSINESS DIRECTORY FORM",
            reference: updated.id,
            status: "Approved",
            generatedAt: new Date(),
            rows: rowsFromRecord(updated as any, ["id", "logoUrl", "paymentProofUrl", "additionalPhotos"]),
          }),
          contentType: "application/pdf",
        }] : [];
        await sendEmail(
          updated.email,
          status === "approved" ? "Your business directory listing is approved" : "Business directory application update",
          emailFrame(
            status === "approved" ? "Business listing approved" : "Business listing update",
            status === "approved"
              ? `<p>Dear ${updated.ownerName},</p><p>Your business profile <strong>${updated.businessName}</strong> has been approved for the directory.</p><p>Payment status: <strong>${updated.paymentStatus}</strong>.<br>Approval date: <strong>${new Date().toLocaleString("en-GB")}</strong></p><p>Your approved business form is attached. Final payment verification and official receipt remain controlled by Accounts/Finance.</p>`
              : `<p>Dear ${updated.ownerName},</p><p>Your business profile <strong>${updated.businessName}</strong> has been updated to <strong>rejected</strong>.</p><p>${adminNote || "Please contact the Anjuman office for details."}</p>`,
          ),
          approvalAttachments,
        );
        if (status === "approved") {
          await sendEmail(
            MASTER_EMAIL,
            `Business approved · ${updated.businessName}`,
            emailFrame("Business approval recorded", `<p><strong>${updated.businessName}</strong> has been approved.</p><p>Owner: ${updated.ownerName}<br>Payment status: <strong>${updated.paymentStatus}</strong><br>Approval date: <strong>${new Date().toLocaleString("en-GB")}</strong></p><p>The approved business form is attached for the official record.</p>`),
            approvalAttachments,
          );
        }
      } catch (emailError) {
        console.error("[BUSINESS_STATUS_EMAIL_FAILED]", emailError);
      }
    }
    res.json({ ...updated, additionalPhotos: parsePhotos(updated.additionalPhotos) });
  } catch (err: any) {
    if (err.code === "P2025") return void res.status(404).json({ error: "Business not found" });
    const guarded = financeGuardMessage(err);
    if (guarded) return void res.status(409).json({ error: guarded });
    next(err);
  }
});

router.put("/:id", requireWelfareAdmin, validate(BusinessUpdateSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const previous = await prisma.business.findUnique({ where: { id } });
    if (!previous) return void res.status(404).json({ error: "Business not found" });
    if (req.body.sponsorshipPackage && req.body.sponsorshipPackage !== previous.sponsorshipPackage && !(await currentBusinessFees(prisma)).some((f) => f.key === req.body.sponsorshipPackage)) return void res.status(400).json({ error: "Choose a listing package." });
    const missing=businessOtherMissing(req.body,previous);if(missing)return void res.status(400).json({error:"Specify Other for "+missing+"."});
    const [{ iconUrl: previousIcon }] = await withExtras([previous]);
    const beforeFiles = [previousIcon, previous.logoUrl, previous.paymentProofUrl, ...parsePhotos(previous.additionalPhotos)];
    const { paymentSenderName, paymentMethod, paymentReference, establishedYear, history, iconUrl, ...editable } = req.body as any;
    const data = { ...editable } as any;
    if (Array.isArray(data.additionalPhotos)) data.additionalPhotos = JSON.stringify(data.additionalPhotos);

    const proofChanged = Object.prototype.hasOwnProperty.call(data, "paymentProofUrl") && data.paymentProofUrl !== previous.paymentProofUrl;
    if (proofChanged) {
      const approvedQueue = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "PaymentSubmission"
        WHERE "sourceType" = 'business' AND "sourceRecordId" = ${id} AND "status" = 'approved'
        LIMIT 1
      `;
      if (approvedQueue.length) {
        return void res.status(409).json({ error: "This payment proof is already Finance Verified and locked. Create a new financial adjustment/record through Finance instead of replacing the approved proof." });
      }
    }

    const updated = await prisma.$transaction(async (tx: any) => {
      const row = await tx.business.update({ where: { id }, data });
      await syncBusinessPaymentSubmission(tx, row, {
        paymentSenderName,
        paymentMethod,
        paymentReference,
        supportingDocuments: parsePhotos(row.additionalPhotos),
        resubmitRejected: Boolean(proofChanged || paymentSenderName || paymentMethod || paymentReference),
      });
      const extras = await saveExtras(tx, id, { establishedYear, history, iconUrl });
      await auditBusiness(tx, req, id, "profile_updated", previous, { ...row, ...extras });
      return row;
    });

    const afterFiles = [iconUrl === undefined ? previousIcon : iconUrl, updated.logoUrl, updated.paymentProofUrl, ...parsePhotos(updated.additionalPhotos)];
    await cleanupRemovedFiles(beforeFiles, afterFiles);
    res.json({ ...updated, additionalPhotos: parsePhotos(updated.additionalPhotos) });
  } catch (err: any) {
    if (err.code === "P2025") return void res.status(404).json({ error: "Business not found" });
    const guarded = financeGuardMessage(err);
    if (guarded) return void res.status(409).json({ error: guarded });
    next(err);
  }
});

router.delete("/:id", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.business.findUnique({ where: { id } });
    if (!existing) return void res.status(404).json({ error: "Business not found" });

    const [{ iconUrl }] = await withExtras([existing]);
    const paymentRows = await prisma.$queryRaw<Array<{ status: string }>>`
      SELECT "status" FROM "PaymentSubmission"
      WHERE "sourceType" = 'business' AND "sourceRecordId" = ${id}
    `;
    // The database never lets a payment record be deleted, whatever its status, so a business with a slip can only be archived.
    if (paymentRows.length) {
      return void res.status(409).json({ error: "This business has a payment record and cannot be deleted. Use Archive instead, so the accounts stay complete." });
    }

    if (await usedNumbers(id)) return void res.status(409).json({ error: "Customers have used coupons of this business, so its record must stay. Use Archive instead." });

    const removed = await prisma.$transaction(async (tx: any) => {
      await auditBusiness(tx, req, id, "business_deleted", existing, null);
      return tx.business.delete({ where: { id } });
    });
    await cleanupRemovedFiles([iconUrl, removed.logoUrl, removed.paymentProofUrl, ...parsePhotos(removed.additionalPhotos)], []);
    res.json({ success: true });
  } catch (err: any) {
    if (err.code === "P2025") return void res.status(404).json({ error: "Business not found" });
    next(err);
  }
});

export default router;
