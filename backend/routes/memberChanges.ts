// GOV-01/03/09/14: change requests for decided member records. Nothing in the member record changes until
// the office approves; the previous value stays in the request and in the member audit log.
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { requireMember, requireWelfareAdmin } from "../middleware/auth";
import { MASTER_EMAIL, emailFrame, sendEmail } from "../lib/email";
import { ownMember } from "../lib/ownMember";
import { FIELD_LABELS, REQUEST_FIELDS, recordIsOpen, validChange, type RequestField } from "../lib/memberChangePolicy";

const router = Router();
const SITE = (process.env.PUBLIC_SITE_URL || "https://anjumanearaian.org").replace(/\/$/, "");
const RequestSchema = z.object({
  field: z.enum(REQUEST_FIELDS),
  newValue: z.string().trim().min(1, "Enter the new value.").max(1000),
  reason: z.string().trim().min(5, "Write the reason for the change.").max(500),
}).strict();
const ReviewSchema = z.object({ decision: z.enum(["approved", "rejected"]), note: z.string().trim().max(500).optional().default("") }).strict()
  .refine((v) => v.decision !== "rejected" || v.note.length >= 3, "Write a short reason for the member.");
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const invalid = (res: Response, error: unknown) => error instanceof z.ZodError && !!res.status(400).json({ error: error.issues[0]?.message || "Check the form and try again." });
async function mail(to: string, subject: string, html: string) {
  try { if (to && !/@anjuman\.local$/i.test(to)) await sendEmail(to, subject, emailFrame(subject, html)); } catch (error) { console.error("[MEMBER_CHANGE_EMAIL_FAILED]", error); }
}

router.get("/mine", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const member = await ownMember(req);
    if (!member) return void res.status(403).json({ error: "Sign in with your member account." });
    res.json({ requests: await prisma.$queryRaw`
      SELECT id, field, "newValue", reason, status, "reviewNote", "createdAt", "reviewedAt" FROM "MemberChangeRequest"
      WHERE "memberId" = ${member.id} ORDER BY "createdAt" DESC LIMIT 50` });
  } catch (error) { next(error); }
});

router.post("/", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const member = await ownMember(req);
    if (!member) return void res.status(403).json({ error: "Sign in with your member account." });
    if (recordIsOpen(member.status)) return void res.status(409).json({ error: "Your application is still open. Correct it directly in Edit Details or Documents." });
    const { field, newValue, reason } = RequestSchema.parse(req.body);
    const problem = validChange(field, newValue);
    if (problem) return void res.status(400).json({ error: problem });
    const current = await prisma.member.findUnique({ where: { id: member.id }, select: { [field]: true } as any }) as Record<string, string | null> | null;
    const oldValue = String(current?.[field] || "");
    if (oldValue === newValue) return void res.status(400).json({ error: "This is already on your record." });
    const rows: Array<{ id: string }> = await prisma.$queryRaw`
      INSERT INTO "MemberChangeRequest" ("memberId", field, "oldValue", "newValue", reason)
      VALUES (${member.id}, ${field}, ${oldValue}, ${newValue}, ${reason})
      ON CONFLICT ("memberId", field) WHERE status = 'pending' DO NOTHING RETURNING id`;
    if (!rows.length) return void res.status(409).json({ error: "A request for this is already waiting. Withdraw it first to send another." });
    await mail(MASTER_EMAIL, `Member change request: ${FIELD_LABELS[field]}`, `<p><strong>${esc(member.fullName)}</strong> (${esc(member.memberNo)}) asks to change: <strong>${esc(FIELD_LABELS[field])}</strong>.</p><p>Reason: ${esc(reason)}</p><p><a href="${SITE}/admin/members?request=${rows[0].id}">Open this request and compare old and new</a></p><p>The record has not changed.</p>`);
    res.status(201).json({ id: rows[0].id, status: "pending" });
  } catch (error) { if (!invalid(res, error)) next(error); }
});

router.delete("/:id", requireMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const member = await ownMember(req);
    if (!member) return void res.status(403).json({ error: "Sign in with your member account." });
    const changed = await prisma.$executeRaw`UPDATE "MemberChangeRequest" SET status = 'withdrawn' WHERE id = ${id} AND "memberId" = ${member.id} AND status = 'pending'`;
    if (!changed) return void res.status(404).json({ error: "No waiting request was found." });
    res.json({ status: "withdrawn" });
  } catch (error) { if (!invalid(res, error)) next(error); }
});

router.get("/admin", requireWelfareAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    res.json({ requests: await prisma.$queryRaw`
      SELECT r.id, r."memberId", r.field, r."oldValue", r."newValue", r.reason, r."createdAt", m."fullName", m."memberNo"
      FROM "MemberChangeRequest" r JOIN "Member" m ON m.id = r."memberId"
      WHERE r.status = 'pending' ORDER BY r."createdAt" LIMIT 200` });
  } catch (error) { next(error); }
});

router.patch("/:id/review", requireWelfareAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const { decision, note } = ReviewSchema.parse(req.body);
    const user = (req as any).user;
    const admin = await prisma.admin.findUnique({ where: { id: String(user.id) } }) as any;
    const adminName = String(admin?.name || admin?.username || user.role);
    const outcome = await prisma.$transaction(async (tx: any) => {
      const [request]: Array<{ memberId: string; field: RequestField; oldValue: string; newValue: string; reason: string }> = await tx.$queryRaw`
        SELECT "memberId", field, "oldValue", "newValue", reason FROM "MemberChangeRequest" WHERE id = ${id} AND status = 'pending' FOR UPDATE`;
      if (!request) return { code: 404, error: "This request was already decided or withdrawn." };
      const [locked]: Array<{ isArchived: boolean }> = await tx.$queryRaw`SELECT COALESCE("isArchived", false) AS "isArchived" FROM "Member" WHERE id = ${request.memberId} FOR UPDATE`;
      if (!locked || locked.isArchived) return { code: 409, error: "This member record is archived." };
      const { field, newValue } = request;
      if (decision === "approved") {
        const member = await tx.member.findUnique({ where: { id: request.memberId }, select: { [field]: true } });
        if (String(member?.[field] || "") !== request.oldValue) return { code: 409, error: "The member record changed after this request. Reject it and ask the member to send it again." };
        if (validChange(field, newValue)) return { code: 409, error: "The requested value is not valid." };
        if (field === "cnic" && await tx.member.findFirst({ where: { id: { not: request.memberId }, cnic: newValue }, select: { id: true } })) return { code: 409, error: "Another member already has this CNIC." };
        await tx.member.update({ where: { id: request.memberId }, data: { [field]: newValue } });
      }
      await tx.$executeRaw`UPDATE "MemberChangeRequest" SET status = ${decision}, "reviewNote" = ${note || null}, "reviewedBy" = ${String(user.id)}, "reviewedAt" = now() WHERE id = ${id}`;
      await tx.$executeRaw`INSERT INTO "MemberAuditLog" ("memberId", "action", "actorAdminId", "actorName", "actorRole", "reason")
        VALUES (${request.memberId}, ${"change_request_" + decision}, ${String(user.id)}, ${adminName}, ${String(user.role)}, ${`${FIELD_LABELS[field]}. Member's reason: ${request.reason}${note ? `. Office note: ${note}` : ""}`})`;
      const [contact]: Array<{ email: string; fullName: string }> = await tx.$queryRaw`SELECT email, "fullName" FROM "Member" WHERE id = ${request.memberId}`;
      return { code: 200, field, contact };
    }) as any;
    if (outcome.code !== 200) return void res.status(outcome.code).json({ error: outcome.error });
    const label = FIELD_LABELS[outcome.field as RequestField];
    await mail(outcome.contact.email, `Your change request: ${decision === "approved" ? "approved" : "not approved"}`, `<p>Dear ${esc(outcome.contact.fullName)},</p><p>Your request to change <strong>${esc(label)}</strong> was ${decision === "approved" ? "approved and your record is updated" : "not approved. Your record is unchanged"}.</p>${note ? `<p>Note from the office: ${esc(note)}</p>` : ""}`);
    res.json({ status: decision });
  } catch (error: any) {
    if (error?.code === "P2002") return void res.status(409).json({ error: "Another member already has this value." });
    if (!invalid(res, error)) next(error);
  }
});

export default router;
