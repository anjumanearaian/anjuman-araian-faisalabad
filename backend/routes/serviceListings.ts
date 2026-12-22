// GOV-03/09/14: services directory. Approved members list their own services; the office reviews every
// new or changed listing before it is public. Contact numbers are public only with the member's consent.
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { requireMember, requireWelfareAdmin } from "../middleware/auth";
import { MASTER_EMAIL, emailFrame, sendEmail } from "../lib/email";

const router = Router();
const MAX_PER_MEMBER = 5;
const phone = z.string().trim().regex(/^\+?[0-9\s-]{10,20}$/, "Enter a valid phone number.");
const ListingSchema = z.object({
  title: z.string().trim().min(3, "Enter the service name.").max(120),
  category: z.string().trim().min(2, "Select a category.").max(80).refine((v) => !/^others?$/i.test(v), "Please specify the category."),
  city: z.string().trim().min(2, "Enter the city.").max(100),
  area: z.string().trim().max(150).optional().default(""),
  description: z.string().trim().min(10, "Describe the service in at least 10 characters.").max(1000),
  phone,
  whatsapp: phone.or(z.literal("")).optional().default(""),
  memberOffer: z.string().trim().max(300).optional().default(""),
  contactConsent: z.literal(true, { message: "Agree to show this contact number publicly." }),
}).strict();
const ReviewSchema = z.object({ status: z.enum(["approved", "rejected"]), note: z.string().trim().max(500).optional().default("") }).strict()
  .refine((v) => v.status !== "rejected" || v.note.length >= 3, "Write a short reason for the member.");
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

type OwnMember = { id: string; fullName: string; memberNo: string; status: string };
/** The signed-in person's own member record; null for administrators and unlinked accounts. */
async function ownMember(req: Request): Promise<OwnMember | null> {
  const user = (req as any).user || {};
  if (!["member", "applicant"].includes(String(user.role))) return null;
  const rows: OwnMember[] = user.role === "member"
    ? await prisma.$queryRaw`SELECT id, "fullName", "memberNo", status FROM "Member" WHERE id = ${String(user.id)} AND NOT COALESCE("isArchived", false)`
    : await prisma.$queryRaw`SELECT id, "fullName", "memberNo", status FROM "Member" WHERE "authUserId" = ${String(user.id)} AND NOT COALESCE("isArchived", false) LIMIT 1`;
  return rows[0] || null;
}
function invalid(res: Response, error: unknown) {
  if (!(error instanceof z.ZodError)) return false;
  res.status(400).json({ error: error.issues[0]?.message || "Check the form and try again.", details: error.flatten().fieldErrors });
  return true;
}
async function notifyOffice(member: OwnMember, title: string, changed: boolean) {
  try {
    await sendEmail(MASTER_EMAIL, `Service listing to review: ${title}`, emailFrame("Service listing to review",
      `<p><strong>${esc(member.fullName)}</strong> (${esc(member.memberNo)}) has ${changed ? "changed" : "submitted"} a service listing: <strong>${esc(title)}</strong>.</p><p>Review it in Admin, Businesses, Services Directory.</p>`));
  } catch (error) { console.error("[SERVICE_LISTING_EMAIL_FAILED]", error); }
}

router.get("/published", async (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "public, max-age=60");
  try {
    res.json({ listings: await prisma.$queryRaw`
      SELECT s.id, s.title, s.category, s.city, s.area, s.description, s.phone, s.whatsapp, s."memberOffer", m."fullName" AS "memberName"
      FROM "ServiceListing" s JOIN "Member" m ON m.id = s."memberId"
      WHERE s.status = 'approved' AND m.status = 'approved' AND NOT COALESCE(m."isArchived", false)
      ORDER BY s.category, s.title LIMIT 500` });
  } catch (error) { next(error); }
});

router.get("/mine", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const member = await ownMember(req);
    if (!member) return void res.status(403).json({ error: "Sign in with your member account." });
    res.json({ canSubmit: member.status === "approved", listings: await prisma.$queryRaw`
      SELECT id, title, category, city, area, description, phone, whatsapp, "memberOffer", status, "reviewNote", "updatedAt"
      FROM "ServiceListing" WHERE "memberId" = ${member.id} AND status <> 'removed' ORDER BY "createdAt" DESC` });
  } catch (error) { next(error); }
});

router.get("/admin", requireWelfareAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    res.json({ listings: await prisma.$queryRaw`
      SELECT s.*, m."fullName" AS "memberName", m."memberNo"
      FROM "ServiceListing" s JOIN "Member" m ON m.id = s."memberId"
      WHERE s.status <> 'removed'
      ORDER BY (s.status = 'pending') DESC, s."updatedAt" DESC LIMIT 500` });
  } catch (error) { next(error); }
});

router.post("/", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const member = await ownMember(req);
    if (!member || member.status !== "approved") return void res.status(403).json({ error: "Only approved members can list a service." });
    const v = ListingSchema.parse(req.body);
    // The member row is locked so parallel requests cannot pass the limit together.
    const created = await prisma.$transaction(async (tx: any) => {
      await tx.$queryRaw`SELECT id FROM "Member" WHERE id = ${member.id} FOR UPDATE`;
      return tx.$queryRaw`
        INSERT INTO "ServiceListing" ("memberId", title, category, city, area, description, phone, whatsapp, "memberOffer")
        SELECT ${member.id}, ${v.title}, ${v.category}, ${v.city}, ${v.area}, ${v.description}, ${v.phone}, ${v.whatsapp}, ${v.memberOffer}
        WHERE (SELECT count(*) FROM "ServiceListing" WHERE "memberId" = ${member.id} AND status <> 'removed') < ${MAX_PER_MEMBER}
        RETURNING id, status`;
    }) as Array<{ id: string; status: string }>;
    if (!created.length) return void res.status(409).json({ error: `You can list up to ${MAX_PER_MEMBER} services. Remove one first.` });
    await notifyOffice(member, v.title, false);
    res.status(201).json(created[0]);
  } catch (error) { if (!invalid(res, error)) next(error); }
});

router.patch("/:id/status", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const { status, note } = ReviewSchema.parse(req.body);
    const user = (req as any).user;
    const rows: Array<{ id: string; status: string }> = await prisma.$queryRaw`
      UPDATE "ServiceListing" SET status = ${status}, "reviewNote" = ${note || null}, "reviewedBy" = ${String(user.id)}, "reviewedAt" = now(), "updatedAt" = now()
      WHERE id = ${id} AND status <> 'removed' RETURNING id, status`;
    if (!rows.length) return void res.status(404).json({ error: "Service listing not found." });
    res.json(rows[0]);
  } catch (error) { if (!invalid(res, error)) next(error); }
});

router.put("/:id", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const member = await ownMember(req);
    if (!member || member.status !== "approved") return void res.status(403).json({ error: "Only approved members can change a service." });
    const v = ListingSchema.parse(req.body);
    // A changed listing leaves the public directory until the office has reviewed it again.
    const rows: Array<{ id: string; status: string }> = await prisma.$queryRaw`
      UPDATE "ServiceListing" SET title = ${v.title}, category = ${v.category}, city = ${v.city}, area = ${v.area}, description = ${v.description},
        phone = ${v.phone}, whatsapp = ${v.whatsapp}, "memberOffer" = ${v.memberOffer}, status = 'pending', "reviewNote" = NULL, "reviewedBy" = NULL, "reviewedAt" = NULL, "updatedAt" = now()
      WHERE id = ${id} AND "memberId" = ${member.id} AND status <> 'removed' RETURNING id, status`;
    if (!rows.length) return void res.status(404).json({ error: "Service listing not found." });
    await notifyOffice(member, v.title, true);
    res.json(rows[0]);
  } catch (error) { if (!invalid(res, error)) next(error); }
});

router.delete("/:id", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const member = await ownMember(req);
    if (!member) return void res.status(403).json({ error: "Sign in with your member account." });
    const changed = await prisma.$executeRaw`UPDATE "ServiceListing" SET status = 'removed', "updatedAt" = now() WHERE id = ${id} AND "memberId" = ${member.id} AND status <> 'removed'`;
    if (!changed) return void res.status(404).json({ error: "Service listing not found." });
    res.json({ removed: true });
  } catch (error) { if (!invalid(res, error)) next(error); }
});

export default router;
