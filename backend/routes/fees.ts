import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { requireFinanceAdmin } from "../middleware/auth";
import { feePolicyState, writeFeePolicy } from "../lib/matrimonialFeePolicy";
import { membershipFeeState, writeMembershipFees } from "../lib/membershipFeeSchedule";
import { singleSuperAdminMode } from "../lib/matrimonialBaselinePolicy";
import { financeReviewRecipient } from "../lib/financeReviewRecipient";
import { emailFrame, sendEmail } from "../lib/email";
// GOV-02/03/04/09/11: one place to see, propose, approve, return and withdraw every membership and matrimonial fee.
// Settings and Finance both use these routes, so there is one fee record and one approval.
const router = Router();
const APPROVER_ROLES = ["finance_secretary", "super_admin"];
type Officer = { id: string | null; name: string; role: string };

async function actor(req: any): Promise<Officer> {
  const id = req.user?.id ? String(req.user.id) : null;
  const row = id ? await prisma.admin.findUnique({ where: { id }, select: { username: true, role: true } }) : null;
  // The role is read from the account, not only from the session, so a removed officer cannot approve.
  return { id: row ? id : null, name: row?.username || "Officer", role: row?.role || "" };
}
async function approvers() {
  const rows = await prisma.admin.findMany({ where: { role: { in: APPROVER_ROLES } }, select: { id: true, username: true, role: true }, orderBy: [{ role: "asc" }, { username: "asc" }] });
  return rows.map((r) => ({ id: r.id, name: r.username, role: r.role }));
}
async function history() {
  const [membership, matrimonial] = await Promise.all([
    prisma.$queryRaw<any[]>`SELECT id,action,"actorName","createdAt","beforeData","afterData" FROM "FinanceAuditLog" WHERE action LIKE 'membership_fees_%' ORDER BY "createdAt" DESC LIMIT 15`,
    prisma.$queryRaw<any[]>`SELECT id,action,"actorName","createdAt",details FROM "MatrimonialAuditLog" WHERE action LIKE 'fee_policy_%' ORDER BY "createdAt" DESC LIMIT 15`.catch(() => []),
  ]);
  const done = (action: string) => /approved/.test(action) ? "Approved" : /rejected/.test(action) ? "Returned" : /withdrawn/.test(action) ? "Withdrawn" : "Submitted";
  const flat = (v: any) => Object.fromEntries(Object.entries(v || {}).filter(([k, x]) => k !== "reason" && (x === null || typeof x !== "object")));
  return [
    ...membership.map((r) => {
      const before = flat(r.beforeData), after = flat(r.afterData);
      const changes = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => before[k] !== after[k]).map((k) => `${k}: ${before[k] ?? "new"} → ${after[k] ?? "removed"}`);
      return { id: r.id, kind: "Membership and business", decision: done(r.action), by: r.actorName, at: r.createdAt, reason: String(r.afterData?.reason || ""), changes };
    }),
    ...matrimonial.map((r) => ({ id: r.id, kind: "Matrimonial", decision: done(r.action), by: r.actorName, at: r.createdAt, reason: String(r.details?.reason || ""),
      changes: typeof r.details?.member === "number" ? [`Member Rs. ${r.details.member.toLocaleString("en-US")}, non-member Rs. ${Number(r.details.nonMember).toLocaleString("en-US")}`] : [] })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 20);
}
/** One person runs the office: the Super Admin's own change starts at once. Both steps are still written to the audit trail. */
const mayApplyNow = (who: Officer) => Boolean(who.id && who.role === "super_admin" && singleSuperAdminMode());
async function view(who: Officer) {
  const [membership, matrimonial, officers, past] = await Promise.all([membershipFeeState(prisma, who), feePolicyState(prisma, who), approvers(), history()]);
  return { me: { id: who.id, name: who.name, role: who.role, canApplyNow: mayApplyNow(who) }, approvers: officers, membership, matrimonial, history: past };
}

const Reason = z.string().trim().min(5).max(500), Version = z.string().min(1).max(100), Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();
const Rate = z.number().int().nonnegative().max(1000000000), Approver = z.string().uuid().nullable().optional();
const Tier = z.object({
  type: z.string().max(60), name: z.string().trim().min(3).max(60), description: z.string().max(300), eligibility: z.string().max(300),
  amount: z.number().positive().max(100000000).nullable(), currency: z.enum(["PKR", "USD"]), frequency: z.enum(["year", "once", "months"]), months: z.number().int().min(1).max(120).nullable(),
  onForm: z.boolean(), active: z.boolean(),
}).strict();
const decide = { proposalId: z.string().min(1).max(100), baseVersion: Version };
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("membership_fees_propose"), tiers: z.array(Tier).min(1).max(40), executiveFee: z.number().int().positive().max(100000000), business: z.array(z.object({ key: z.string().max(60), name: z.string().trim().min(3).max(60), amount: z.number().int().nonnegative().max(100000000), memberAmount: z.number().int().nonnegative().max(100000000), benefits: z.string().trim().max(1500), featured: z.boolean(), homepage: z.boolean(), social: z.boolean().optional(), approvedMark: z.boolean().optional(), coupons: z.boolean().optional(), stars: z.number().int().min(0).max(5).optional(), directory: z.boolean().optional(), items: z.number().int().min(0).max(200).optional(), promo: z.record(z.string().max(60), z.number().int().min(0).max(365)).optional(), active: z.boolean() }).strict()).min(1).max(20).optional(), rates: z.array(z.object({ key: z.string().max(60), name: z.string().trim().min(3).max(80), amount: z.number().int().min(0).max(100000000), memberAmount: z.number().int().min(0).max(100000000), active: z.boolean() }).strict()).max(30).optional(), bazaar: z.object({ amount: z.number(), memberAmount: z.number(), months: z.number(), items: z.number(), memberItems: z.number(), memberDays: z.number() }).strict().optional(), reason: Reason, baseVersion: Version, assignedTo: Approver, applyNow: z.boolean().optional() }).strict(),
  z.object({ action: z.literal("membership_fees_approve"), ...decide, singleOfficerReason: z.string().trim().min(10).max(500).optional() }).strict(),
  z.object({ action: z.literal("membership_fees_withdraw"), ...decide, reason: Reason }).strict(),
  z.object({ action: z.literal("membership_fees_reject"), ...decide, reason: Reason }).strict(),
  z.object({ action: z.literal("matrimonial_fee_propose"), member: Rate, nonMember: Rate, freeFrom: Day, freeUntil: Day, freeOpen: z.boolean().optional(), freeScope: z.enum(["members", "non_members", "all"]).optional(), mandatoryAdvance: z.boolean().optional(), advanceStage: z.enum(["document_review", "office_processing", "contact_closure"]).optional(), reason: Reason, baseVersion: Version, assignedTo: Approver, applyNow: z.boolean().optional() }).strict(),
  z.object({ action: z.literal("matrimonial_fee_approve"), ...decide, singleOfficerReason: z.string().trim().min(10).max(500).optional() }).strict(),
  z.object({ action: z.literal("matrimonial_fee_withdraw"), ...decide, reason: Reason }).strict(),
  z.object({ action: z.literal("matrimonial_fee_reject"), ...decide, reason: Reason }).strict(),
]);

/** One short email to the chosen approver (or the usual finance mailbox). A mail problem never undoes the proposal. */
async function notifyApprover(who: Officer, kind: string, reason: string, assignedTo?: string | null) {
  try {
    const chosen = assignedTo ? await prisma.admin.findUnique({ where: { id: assignedTo }, select: { username: true } }) : null;
    const to = z.string().email().safeParse(chosen?.username).success ? chosen!.username : await financeReviewRecipient(prisma);
    if (!to) return false;
    const safe = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
    const sent = await sendEmail(to, `Approval needed: ${kind} fee change`, emailFrame("A fee change needs your approval", `<p>${safe(who.name)} has proposed a change to the ${kind.toLowerCase()} fees.</p><p>Reason: ${safe(reason)}</p><p>The current fees stay in force until you approve. Please open <a href="https://anjumanearaian.org/admin/finance#finance-fees">Finance &amp; Accounts, Fees &amp; approvals</a> to approve it or return it.</p>`));
    return Boolean(sent.sent);
  } catch (error) { console.error("[FEE_APPROVAL_EMAIL_FAILED]", error); return false; }
}

router.get("/", requireFinanceAdmin, async (req, res, next) => {
  try { res.set("Cache-Control", "private, no-store").json(await view(await actor(req))); } catch (error) { next(error); }
});
router.post("/", requireFinanceAdmin, async (req, res, next) => {
  try {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: "Please check the form: " + parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(" ")}: ${i.message}`).join("; ") });
    const body = parsed.data, who = await actor(req);
    if (!who.id) return void res.status(403).json({ error: "An authorized officer account is required." });
    if ("assignedTo" in body && body.assignedTo) {
      const officer = (await approvers()).find((o) => o.id === body.assignedTo);
      if (!officer || officer.id === who.id) return void res.status(400).json({ error: "Choose another Finance Secretary or Super Admin as the approver." });
    }
    const now = "applyNow" in body && body.applyNow === true;
    if (now && !mayApplyNow(who)) return void res.status(403).json({ error: "This change needs another officer's approval." });
    if (now && "reason" in body && body.reason.length < 10) return void res.status(400).json({ error: "Write the reason in at least 10 characters." });
    await prisma.$transaction(async (tx) => {
      const membership = body.action.startsWith("membership_"), write: any = membership ? writeMembershipFees : writeFeePolicy;
      const state = await write(tx, who, body);
      if (now) await write(tx, who, { action: membership ? "membership_fees_approve" : "matrimonial_fee_approve", proposalId: state.pending.id, baseVersion: (body as any).baseVersion, singleOfficerReason: (body as any).reason });
    });
    let emailed: boolean | undefined;
    if (!now && body.action === "membership_fees_propose") emailed = await notifyApprover(who, "Membership", body.reason, body.assignedTo);
    if (!now && body.action === "matrimonial_fee_propose") emailed = await notifyApprover(who, "Matrimonial", body.reason, body.assignedTo);
    res.set("Cache-Control", "private, no-store").json({ ...(await view(who)), emailed });
  } catch (error: any) {
    if ([400, 403, 409].includes(error?.status)) return void res.status(error.status).json({ error: error.message });
    next(error);
  }
});
export default router;
