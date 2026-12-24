import { startPaidListing } from "../lib/bazaarSellers";
import { Prisma } from "@prisma/client";
import { Router, Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import prisma from "../lib/prisma";
import { requireFinanceAdmin, requireSuperAdmin } from "../middleware/auth";
import { createFinanceDocumentPdf } from "../lib/financeDocumentPdf";
import { MASTER_EMAIL, emailFrame, sendEmail } from "../lib/email";
import { paymentApprovedEmail, paymentRejectedEmail } from "../lib/paymentNotificationEmail";
import {account,canPost} from "../lib/matrimonialAccount";
import {feePolicyState,writeFeePolicy} from "../lib/matrimonialFeePolicy";
import {canSingleOfficerReview,singleSuperAdminMode} from "../lib/matrimonialBaselinePolicy";
import {financeReviewRecipient} from "../lib/financeReviewRecipient";
import { accountTotals, buildStatement, fromPaisa, toPaisa } from "../lib/financeCalc";
import { registerFinanceReportRoutes } from "./financeReports";
import { receiptCategories, applyPostedReceiptCorrection } from "../lib/membershipReceiptReconciliation";
import { currentMembershipFees, isFeeHead } from "../lib/membershipFeeSchedule";
const FEE_HEAD_LOCKED = "This amount follows the approved fee. Change it in Site Settings, Fees, and it updates here after approval.";

const router = Router();

// GOV-03/04/09/12: aggregate-only operational evidence; never return candidate or recipient identities.
router.get("/central-overview", requireSuperAdmin, async (_req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  try{
    const safe=async<T,>(query:Promise<T[]>):Promise<T[]|null>=>{try{return await query}catch{return null}};
    type Count={status:string;count:number};
    type Mail={kind:string;outcome:string;count:number};
    const [members,matrimonial,business,forms,payments,matMail,financeMail]=await Promise.all([
      safe(prisma.$queryRaw<Count[]>`SELECT status,count(*)::int AS count FROM "Member" WHERE NOT COALESCE("isArchived",false) GROUP BY status`),
      safe(prisma.$queryRaw<Count[]>`SELECT status,count(*)::int AS count FROM "Matrimonial" WHERE "isActive"=true GROUP BY status`),
      safe(prisma.$queryRaw<Count[]>`SELECT status,count(*)::int AS count FROM "Business" GROUP BY status`),
      safe(prisma.$queryRaw<Count[]>`SELECT status,count(*)::int AS count FROM "FormDraft" GROUP BY status`),
      safe(prisma.$queryRaw<Count[]>`SELECT status,count(*)::int AS count FROM "PaymentSubmission" GROUP BY status`),
      safe(prisma.$queryRaw<Mail[]>`SELECT action AS kind,CASE WHEN details->>'sent'='true' THEN 'SMTP accepted' WHEN details->>'configured'='false' THEN 'Not configured' ELSE 'Not accepted' END AS outcome,count(*)::int AS count FROM "MatrimonialAuditLog" WHERE action IN ('application_notification','profile_decision_notification') AND "createdAt">=now()-interval '30 days' GROUP BY 1,2 ORDER BY 1,2`),
      safe(prisma.$queryRaw<Mail[]>`SELECT CASE WHEN action LIKE 'payment_receipt_email_%' THEN 'Receipt email' WHEN action LIKE 'payment_rejection_email_%' THEN 'Rejection email' WHEN action LIKE 'payment_review_request_%' THEN 'Verification request' ELSE 'Admin copy' END AS kind,CASE WHEN action LIKE '%_sent' THEN 'SMTP accepted' WHEN action LIKE '%_failed' THEN 'Failed' ELSE 'Skipped' END AS outcome,count(*)::int AS count FROM "PaymentSubmissionAuditLog" WHERE action IN ('payment_receipt_email_sent','payment_receipt_email_skipped','payment_receipt_email_failed','payment_rejection_email_sent','payment_rejection_email_skipped','payment_rejection_email_failed','payment_admin_copy_sent','payment_admin_copy_skipped','payment_admin_copy_failed','payment_review_request_sent','payment_review_request_skipped','payment_review_request_failed') AND "createdAt">=now()-interval '30 days' GROUP BY 1,2 ORDER BY 1,2`)
    ]);
    res.json({at:new Date().toISOString(),singleSuperAdminMode:singleSuperAdminMode(),members,matrimonial,business,forms,payments,matMail,financeMail});
  }catch(e){next(e)}
});


const StoredFileUrl = z.string().trim().min(1).max(2000).refine(
  (value) => value.startsWith("https://") || value.startsWith("http://") || value.startsWith("/uploads/") || value.startsWith("/api/files/"),
  { message: "A valid uploaded proof/document URL is required." },
);

const TransactionSchema = z.object({
  type: z.enum(["revenue", "expense", "adjustment"]),
  direction: z.enum(["credit", "debit"]).optional(),
  memberId: z.string().uuid().nullable().optional(),
  partyName: z.string().trim().min(2).max(180),
  category: z.string().trim().min(2).max(120),
  amount: z.coerce.number().positive().max(1000000000),
  paymentMethod: z.string().max(80).nullable().optional(),
  cashBookNo: z.string().max(100).nullable().optional(),
  receiptNo: z.string().max(100).nullable().optional(),
  voucherNo: z.string().max(100).nullable().optional(),
  externalReference: z.string().max(180).nullable().optional(),
  description: z.string().max(4000).nullable().optional(),
  transactionDate: z.coerce.date().optional(),
  handledByAssignmentId: z.string().uuid().nullable().optional(),
  custodianId: z.string().uuid().nullable().optional(),
  paymentSenderName: z.string().trim().max(180).nullable().optional(),
  proofUrl: StoredFileUrl.nullable().optional(),
  supportingDocuments: z.array(StoredFileUrl).max(20).optional().default([]),
});

const PaymentSubmissionSchema = z.object({
  sourceType: z.string().trim().min(2).max(80).optional().default("manual_revenue"),
  sourceRecordId: z.string().trim().max(180).nullable().optional(),
  sourceKey: z.string().trim().max(240).nullable().optional(),
  memberId: z.string().uuid().nullable().optional(),
  payerName: z.string().trim().min(2).max(180),
  senderName: z.string().trim().min(2).max(180),
  category: z.string().trim().min(2).max(120),
  amount: z.coerce.number().positive().max(1000000000),
  currency: z.string().trim().min(3).max(8).optional().default("PKR"),
  paymentMethod: z.string().trim().max(80).nullable().optional(),
  transactionReference: z.string().trim().max(180).nullable().optional(),
  proofUrl: StoredFileUrl,
  supportingDocuments: z.array(StoredFileUrl).max(20).optional().default([]),
  description: z.string().trim().max(4000).nullable().optional(),
});

const PaymentReviewSchema = z.object({
  action: z.enum(["approve", "reject"]),
  cashBookNo: z.string().trim().max(100).nullable().optional(),
  reviewNote: z.string().trim().max(1000).nullable().optional(),
  ledgerAmount: z.coerce.number().positive().max(1000000000).nullable().optional(),
  custodianId: z.string().uuid().nullable().optional(),
  singleOfficerReason:z.string().trim().min(10).max(500).optional(),
});

const CustodianSchema = z.object({
  name: z.string().trim().min(2).max(180),
  kind: z.enum(["person", "organization_account", "cash", "wallet", "other"]).optional().default("person"),
  accountLabel: z.string().trim().max(180).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
});

const InternalTransferSchema = z.object({
  fromCustodianId: z.string().uuid(),
  toCustodianId: z.string().uuid(),
  amount: z.coerce.number().positive().max(1000000000),
  paymentMethod: z.string().trim().max(80).nullable().optional(),
  externalReference: z.string().trim().max(180).nullable().optional(),
  proofUrl: StoredFileUrl.nullable().optional(),
  remarks: z.string().trim().max(1000).nullable().optional(),
  transferDate: z.coerce.date().optional(),
});

const HeadSchema = z.object({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(["revenue", "expense", "adjustment"]),
  defaultAmount: z.coerce.number().positive().max(1000000000).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  displayOrder: z.coerce.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});

type PaymentSubmissionRow = {
  id: string;
  sourceType: string;
  sourceRecordId: string | null;
  sourceKey: string | null;
  memberId: string | null;
  payerName: string;
  senderName: string;
  category: string;
  amount: number;
  currency: string;
  paymentMethod: string | null;
  transactionReference: string | null;
  proofUrl: string;
  supportingDocuments: string | null;
  description: string | null;
  status: string;
  submittedByAdminId: string | null;
  submittedByName: string | null;
  submittedByRole: string | null;
  submittedAt: Date;
  reviewedByAdminId: string | null;
  reviewedByName: string | null;
  reviewedByRole: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  cashBookNo: string | null;
  financeTransactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
  memberNo?: string | null;
  memberFullName?: string | null;
};

function parseDocuments(value?: string | null) {
  try {
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch { return []; }
}

function serializeDocuments(value?: string[] | null) {
  return JSON.stringify((value || []).filter(Boolean).slice(0, 20));
}

function paymentView(row: PaymentSubmissionRow) {
  return { ...row, supportingDocuments: parseDocuments(row.supportingDocuments) };
}

async function resolvePaymentRecipient(submission: PaymentSubmissionRow) {
  if (submission.memberId) {
    const member = await prisma.member.findUnique({
      where: { id: submission.memberId },
      select: { email: true, fullName: true, memberNo: true },
    }).catch(() => null);
    if (member?.email) return { email: member.email.trim(), name: member.fullName || submission.payerName, memberNo: member.memberNo || null };
  }

  if (submission.sourceType === "membership" && submission.sourceRecordId) {
    const member = await prisma.member.findUnique({
      where: { id: submission.sourceRecordId },
      select: { email: true, fullName: true, memberNo: true },
    }).catch(() => null);
    if (member?.email) return { email: member.email.trim(), name: member.fullName || submission.payerName, memberNo: member.memberNo || null };
  }

  if (submission.sourceType === "business" && submission.sourceRecordId) {
    const business = await prisma.business.findUnique({
      where: { id: submission.sourceRecordId },
      select: { email: true, ownerName: true, businessName: true },
    }).catch(() => null);
    if (business?.email) return { email: business.email.trim(), name: business.ownerName || business.businessName || submission.payerName, memberNo: null };
  }

  if (submission.sourceType === "bazaar" && submission.sourceRecordId) {
    const [seller] = await prisma.$queryRaw<Array<{ email: string | null; name: string }>>`SELECT email, name FROM "BazaarSeller" WHERE id = ${submission.sourceRecordId}`.catch(() => []);
    if (seller?.email) return { email: seller.email, name: seller.name, memberNo: null };
  }

  if (submission.sourceType === "matrimonial" && submission.sourceRecordId) {
    const profile = await prisma.matrimonial.findUnique({
      where: { id: submission.sourceRecordId },
      select: { name: true, authUser: { select: { email: true } } },
    }).catch(() => null);
    if (profile?.authUser?.email) return { email: profile.authUser.email.trim(), name: profile.name || submission.payerName, memberNo: null };
  }

  return null;
}

async function recordPaymentEmailAudit(submissionId: string, action: string, details: Record<string, unknown>) {
  try {
    await prisma.$executeRaw`
      INSERT INTO "PaymentSubmissionAuditLog" ("submissionId", "action", "actorName", "actorRole", "afterData")
      VALUES (${submissionId}, ${action}, 'System Email', 'system', ${JSON.stringify(details)}::jsonb)
    `;
  } catch (error) {
    console.error("Payment email audit log failed", error);
  }
}

// GOV-04/09/12: notification only, after committed proof; no private identity in email.
async function notifyFinanceReview(id:string){
  let outcome="skipped";
  try{
    const address=await financeReviewRecipient(prisma);
    if(address){const result=await sendEmail(address,"Payment verification required",emailFrame("Finance verification",'<p>A new payment proof is awaiting official verification. Open the protected finance queue to review the proof and receipt details.</p><p><a href="https://anjumanearaian.org/admin/finance#finance-queue">Open payment verification</a></p>'));outcome=result.sent?"sent":"failed";}
  }catch{outcome="failed";}
  await recordPaymentEmailAudit(id,"payment_review_request_"+outcome,{outcome});
}
async function actor(req: Request) {
  const user: any = (req as any).user || {};
  let username = "Admin";
  const resolvedRole = String(user.role || "admin");
  if (user.id) {
    try {
      const admin = await prisma.admin.findUnique({ where: { id: String(user.id) }, select: { username: true } });
      if (admin?.username) username = admin.username;
    } catch { /* keep safe fallback */ }
  }
  return { id: user.id ? String(user.id) : null, name: username, role: resolvedRole };
}

async function resolveFinanceHandler(assignmentId?: string | null) {
  if (!assignmentId) return null;
  const assignment = await prisma.organizationAssignment.findUnique({
    where: { id: assignmentId },
    include: { member: { select: { id: true, fullName: true, status: true } }, organization: { select: { name: true } } },
  });
  if (!assignment || !assignment.isActive || assignment.member?.status !== "approved" || !assignment.role.toLowerCase().includes("finance")) {
    throw new Error("Selected payment receiver is not an active Finance Secretary / Assistant Finance Secretary assignment.");
  }
  return { memberId: assignment.member.id, name: assignment.member.fullName, role: assignment.role, unit: assignment.organization?.name || null };
}

function lineDirection(type: string, direction?: string) {
  if (type === "expense") return "debit";
  if (type === "revenue") return "credit";
  return direction === "debit" ? "debit" : "credit";
}

function normalize(value: unknown) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function distanceWithin(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const value = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur[j] = value;
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

function fuzzyMatch(values: unknown[], query: string) {
  const q = normalize(query);
  if (!q) {
    // Urdu script has no a-z letters, so normalize() empties it. Match the words as typed instead of showing every record.
    const typed = String(query || "").trim();
    return !typed || values.filter(Boolean).join(" ").includes(typed);
  }
  const hay = normalize(values.filter(Boolean).join(" "));
  if (hay.includes(q)) return true;
  const hayTokens = hay.split(" ").filter(Boolean);
  return q.split(" ").filter(Boolean).every((needle) => {
    if (hayTokens.some((token) => token.includes(needle))) return true;
    if (needle.length < 3) return false;
    const max = needle.length <= 4 ? 1 : needle.length <= 7 ? 2 : 3;
    return hayTokens.some((token) => distanceWithin(needle, token, max));
  });
}

function requiresPurpose(category: string) {
  return normalize(category) === "contribution";
}

async function validateLinkedMember(memberId?: string | null) {
  if (!memberId) return;
  const member = await prisma.member.findUnique({ where: { id: memberId }, select: { status: true } });
  if (!member || member.status !== "approved") throw new Error("Linked member must be an approved member.");
}

async function validateActiveCustodian(custodianId?: string | null) {
  if (!custodianId) return null;
  const custodian = await prisma.financeCustodian.findUnique({ where: { id: custodianId } });
  if (!custodian || !custodian.isActive) throw new Error("Select an active account / custodian.");
  return custodian;
}

type LedgerView = "active" | "archived" | "all";

function financeCategoryFamily(value: unknown) {
  const n = normalize(value);
  if (n.includes("membership")) return "membership";
  if (n.includes("business")) return "business";
  if (n.includes("matrimonial")) return "matrimonial";
  if (n.includes("sponsor")) return "business";
  return n;
}

function sameMoney(a: unknown, b: unknown) {
  return Math.abs(Number(a || 0) - Number(b || 0)) < 0.005;
}

function dateDistanceDays(a: unknown, b: unknown) {
  const da = new Date(String(a || "")).getTime();
  const db = new Date(String(b || "")).getTime();
  if (!Number.isFinite(da) || !Number.isFinite(db)) return Number.POSITIVE_INFINITY;
  return Math.abs(da - db) / 86400000;
}

function legacyLooksMigrated(legacy: any, current: any[]) {
  const legacyParty = normalize(legacy.partyName);
  const legacyFamily = financeCategoryFamily(legacy.category);
  const legacyRefs = [legacy.receiptNo, legacy.externalReference, legacy.transactionNo].map(normalize).filter(Boolean);

  return current.some((row: any) => {
    if (row.direction !== "credit" || row.status === "void") return false;
    if (!sameMoney(row.amount, legacy.amount)) return false;

    const currentRefs = [row.receiptNo, row.externalReference, row.transactionNo].map(normalize).filter(Boolean);
    if (legacyRefs.some((ref) => currentRefs.includes(ref))) return true;

    const partyMatch = normalize(row.partyName) === legacyParty || normalize(row.paymentSenderName) === legacyParty;
    if (!partyMatch) return false;

    const currentFamily = financeCategoryFamily(row.category);
    if (legacyFamily && currentFamily && legacyFamily !== currentFamily) return false;

    return dateDistanceDays(row.transactionDate, legacy.transactionDate) <= 7;
  });
}

async function financeRows(view: LedgerView = "active") {
  const [transactions, legacy] = await Promise.all([
    prisma.financeTransaction.findMany({
      include: {
        member: { select: { id: true, memberNo: true, fullName: true } },
        custodian: { select: { id: true, name: true, kind: true, accountLabel: true } },
      },
      orderBy: [{ transactionDate: "desc" }, { serialNo: "desc" }],
    }),
    view === "all" ? prisma.revenueRecord.findMany({ orderBy: { date: "desc" } }) : Promise.resolve([] as any[]),
  ]);

  const proofRows = transactions.length
    ? await prisma.$queryRaw<Array<{ id: string; paymentSenderName: string | null; proofUrl: string | null; supportingDocuments: string | null }>>`
        SELECT "id", "paymentSenderName", "proofUrl", "supportingDocuments"
        FROM "FinanceTransaction"
        WHERE "id" = ANY(${transactions.map((x) => x.id)}::text[])
      `
    : [];
  const proofs = new Map(proofRows.map((x) => [x.id, x]));

  const current = transactions
    .filter((x) => view === "all" ? true : view === "archived" ? x.status === "void" : x.status !== "void")
    .map((x) => {
      const proof = proofs.get(x.id);
      return {
        ...x,
        source: "ledger" as const,
        paymentSenderName: proof?.paymentSenderName || null,
        proofUrl: proof?.proofUrl || null,
        supportingDocuments: parseDocuments(proof?.supportingDocuments),
      };
    });

  const old = legacy.map((x) => ({
    id: `legacy:${x.id}`,
    source: "legacy" as const,
    serialNo: null,
    transactionNo: x.reference || x.receiptNo || `LEGACY-${x.id.slice(0, 8)}`,
    type: "revenue",
    direction: "credit",
    memberId: null,
    member: null,
    partyName: x.customerName,
    category: x.itemType,
    amount: x.amount,
    paymentMethod: null,
    paymentSenderName: null,
    proofUrl: null,
    supportingDocuments: [],
    cashBookNo: null,
    receiptNo: x.receiptNo,
    voucherNo: null,
    externalReference: x.reference,
    description: x.itemName,
    issuedByAdminId: null,
    issuedByName: "Legacy revenue record",
    issuedByRole: null,
    handledByMemberId: null,
    handledByName: null,
    handledByRole: null,
    status: "posted",
    transactionDate: x.date,
    createdAt: x.date,
    updatedAt: x.date,
  }));

  // Historical RevenueRecord rows can overlap with migrated FinanceTransaction
  // receipts. Keep the legacy data in storage, but suppress a legacy row from the
  // live ledger when a strong same-payment match already exists in the new ledger.
  const visibleLegacy = view === "all" ? old.filter((legacyRow) => !legacyLooksMigrated(legacyRow, current)) : [];

  return [...current, ...visibleLegacy].sort((a: any, b: any) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime());
}

async function createPostedTransaction(tx: any, data: any, who: { id: string | null; name: string; role: string }, handler?: any) {
  const direction = lineDirection(data.type, data.direction);
  const row = await tx.financeTransaction.create({
    data: {
      transactionNo: `TX-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomUUID().slice(0, 8).toUpperCase()}`,
      type: data.type,
      direction,
      memberId: data.memberId || null,
      partyName: data.partyName,
      category: data.category,
      amount: data.amount,
      paymentMethod: data.paymentMethod || null,
      cashBookNo: data.cashBookNo || null,
      receiptNo: data.receiptNo || null,
      voucherNo: data.voucherNo || null,
      externalReference: data.externalReference || null,
      description: data.description || null,
      issuedByAdminId: who.id,
      issuedByName: who.name,
      issuedByRole: who.role,
      handledByMemberId: handler?.memberId || null,
      handledByName: handler?.name || who.name,
      handledByRole: handler?.role || who.role,
      custodianId: data.custodianId || null,
      transactionDate: data.transactionDate || new Date(),
    },
  });
  const year = new Date(row.transactionDate).getFullYear();
  const generatedNo = `${row.type === "expense" || row.direction === "debit" ? "EXP" : "RCPT"}-${year}-${String(row.serialNo).padStart(6, "0")}`;
  const updated = await tx.financeTransaction.update({
    where: { id: row.id },
    data: row.type === "expense" || row.direction === "debit"
      ? { voucherNo: row.voucherNo || generatedNo }
      : { receiptNo: row.receiptNo || generatedNo },
  });
  const senderName = String(data.paymentSenderName || "").trim() || null;
  const proofUrl = String(data.proofUrl || "").trim() || null;
  const docs = serializeDocuments(data.supportingDocuments || []);
  await tx.$executeRaw`
    UPDATE "FinanceTransaction"
    SET "paymentSenderName" = ${senderName}, "proofUrl" = ${proofUrl}, "supportingDocuments" = ${docs}
    WHERE "id" = ${row.id}
  `;
  await tx.financeAuditLog.create({ data: { transactionId: row.id, action: "created", actorAdminId: who.id, actorName: who.name, afterData: updated as any } });
  return updated;
}

async function updateSourcePaymentStatus(sourceType: string, sourceRecordId: string | null, status: "verified" | "rejected") {
  if (!sourceRecordId) return;
  if (sourceType === "membership") {
    const member = await prisma.member.update({ where: { id: sourceRecordId }, data: { paymentStatus: status }, select: { authUserId: true } });
    if (member.authUserId) await prisma.formDraft.updateMany({
      where: { authUserId: member.authUserId, formType: "membership" },
      data: { paymentStatus: status },
    });
  } else if (sourceType === "business") {
    await prisma.business.update({ where: { id: sourceRecordId }, data: { paymentStatus: status } });
  } else if (sourceType === "matrimonial") {
    const profile = await prisma.matrimonial.update({ where: { id: sourceRecordId }, data: { paymentStatus: status }, select: { authUserId: true } });
    if (profile.authUserId) await prisma.formDraft.updateMany({
      where: { authUserId: profile.authUserId, formType: `matrimonial:${sourceRecordId}` },
      data: { paymentStatus: status },
    });
  }
}

// GOV-04/09. Include closed receivables. No names, references or private notes.
router.get("/matrimonial-balances",requireFinanceAdmin,async(req,res,next)=>{
  try{
    const page=Math.max(1,Math.min(100000,Math.floor(Number(req.query.page)||1)));
    const rows=await prisma.$queryRaw<any[]>`
      SELECT m.id, m."feeAmount" AS fee, m."isActive" AS active,
        m."profileData"->'declaration'->>'timing' AS timing,
        m."paymentStatus" AS status,COALESCE(x.paid,0)::float8 AS paid,
        EXISTS(SELECT 1 FROM "PaymentSubmission" s WHERE s."sourceType"='matrimonial'
            AND s."sourceRecordId"=m.id AND s.status='pending') AS pending
      FROM "Matrimonial" m LEFT JOIN (
        SELECT s."sourceRecordId",sum(f.amount) AS paid FROM "PaymentSubmission" s
        JOIN "FinanceTransaction" f ON f.id=s."financeTransactionId"
        WHERE s."sourceType"='matrimonial' AND s.status='approved' AND f.status='posted' AND f.direction='credit'
        GROUP BY s."sourceRecordId"
      ) x ON x."sourceRecordId"=m.id
      WHERE m."paymentStatus" NOT IN ('received','verified') AND COALESCE(x.paid,0)<m."feeAmount"
      ORDER BY pending DESC,(m."profileData"->'declaration'->>'timing'='now') DESC NULLS LAST,m."createdAt",m.id
      LIMIT 26 OFFSET ${(page-1)*25}`;
    res.set("Cache-Control","private, no-store").json({items:rows.slice(0,25),more:rows.length>25});
  }catch(e){next(e)}
});
router.get("/members", requireFinanceAdmin, async (_req, res, next) => {
  try {
    const archived = await prisma.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Member" WHERE "isArchived" = true`;
    const excluded = archived.map((x) => x.id);
    const members = await prisma.member.findMany({
      where: { status: "approved", ...(excluded.length ? { id: { notIn: excluded } } : {}) },
      select: { id: true, memberNo: true, fullName: true, email: true, status: true, membershipType: true },
      orderBy: { fullName: "asc" },
      take: 2000,
    });
    res.json(members);
  } catch (error) { next(error); }
});

router.get("/officers", requireFinanceAdmin, async (_req, res, next) => {
  try {
    const assignments = await prisma.organizationAssignment.findMany({
      where: { isActive: true, role: { contains: "finance", mode: "insensitive" }, member: { status: "approved" } },
      include: { member: { select: { id: true, memberNo: true, fullName: true } }, organization: { select: { name: true } } },
      orderBy: [{ rank: "asc" }, { createdAt: "asc" }],
    });
    res.json(assignments.map((a) => ({ id: a.id, memberId: a.memberId, name: a.member.fullName, memberNo: a.member.memberNo, role: a.role, unit: a.organization.name })));
  } catch (error) { next(error); }
});

router.get("/heads", requireFinanceAdmin, async (req, res, next) => {
  try {
    const kind = String(req.query.kind || "all");
    const heads = await prisma.financeHead.findMany({
      where: { isActive: true, ...(kind !== "all" ? { kind } : {}) },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
    res.json(heads);
  } catch (error) { next(error); }
});

router.post("/heads", requireFinanceAdmin, async (req, res, next) => {
  try {
    const data = HeadSchema.parse(req.body);
    if (data.kind === "revenue" && await isFeeHead(prisma, data.name)) return void res.status(409).json({ error: FEE_HEAD_LOCKED });
    const head = await prisma.financeHead.upsert({
      where: { name_kind: { name: data.name, kind: data.kind } },
      update: { defaultAmount: data.defaultAmount ?? null, notes: data.notes || null, displayOrder: data.displayOrder ?? 500, isActive: true },
      create: { name: data.name, kind: data.kind, defaultAmount: data.defaultAmount ?? null, notes: data.notes || null, displayOrder: data.displayOrder ?? 500, isActive: true },
    });
    res.status(201).json(head);
  } catch (error) { next(error); }
});

router.patch("/heads/:id", requireFinanceAdmin, async (req, res, next) => {
  try {
    const data = HeadSchema.partial().parse(req.body);
    const id = String(req.params.id), who = await actor(req);
    const head = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const before = await tx.financeHead.findUnique({ where: { id } });
      if (before?.kind === "revenue" && ["defaultAmount", "name", "kind", "isActive"].some((k) => k in data) && await isFeeHead(tx, before.name)) throw Object.assign(new Error(FEE_HEAD_LOCKED), { status: 409 });
      const updated = await tx.financeHead.update({ where: { id }, data });
      // GOV-09: a change to a fee head (e.g. the Executive Committee contribution) is recorded with who and when.
      await tx.financeAuditLog.create({ data: { action: "fee_head_updated", actorAdminId: who.id, actorName: who.name, beforeData: before as any, afterData: updated as any } });
      return updated;
    });
    res.json(head);
  } catch (error) { next(error); }
});

// GOV-04: stored dates are UTC. Report inclusive calendar days in Pakistan.
function reportDay(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return new Date(value + "T00:00:00+05:00");
}

router.get("/summary", requireFinanceAdmin, async (req, res, next) => {
  try {
    const from = reportDay(req.query.from);
    const to = reportDay(req.query.to);
    if ((req.query.from !== undefined && !from) || (req.query.to !== undefined && !to) || (from && to && from > to)) {
      return void res.status(400).json({ error: "Invalid ledger date range" });
    }
    const rows = await prisma.financeTransaction.findMany({
      where: { status: "posted", transactionDate: {
        gte: from ?? undefined, lt: to ? new Date(to.getTime() + 86400000) : undefined,
      } },
      select: { id: true, serialNo: true, status: true, transactionDate: true, direction: true, amount: true },
    });
    const posted = buildStatement(rows as any[], []);
    const totals = { credits: fromPaisa(posted.credits), debits: fromPaisa(posted.debits), balance: fromPaisa(posted.net), count: rows.length };
    if (from || to) return void res.json(totals);
    const [pendingResult, legacyResult, transferResult, historicalResult] = await Promise.all([
      prisma.$queryRaw<Array<{ count: number }>>`SELECT COUNT(*)::int AS count FROM "PaymentSubmission" WHERE "status" = 'pending'`,
      prisma.$queryRaw<Array<{ count: number }>>`SELECT COUNT(*)::int AS count FROM "RevenueRecord"`,
      prisma.$queryRaw<Array<{ count: number }>>`SELECT COUNT(*)::int AS count FROM "FinanceInternalTransfer" WHERE "status" = 'pending'`,
      prisma.$queryRaw<Array<{ count: number; newlyRecorded: number; receipts: number; notices: number }>>`SELECT COUNT(*)::int AS count,
        COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM "MemberAuditLog" a WHERE a."memberId"=m.id AND a.action='historical_payment_recorded'))::int AS "newlyRecorded",
        COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM "MemberAuditLog" a WHERE a."memberId"=m.id AND a.action='historical_receipt_reference_confirmed'))::int AS receipts,
        COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM "MemberAuditLog" a WHERE a."memberId"=m.id AND a.action='historical_notice_accepted'))::int AS notices
        FROM "Member" m WHERE NOT m."isArchived" AND m.status='approved' AND m."paymentStatus"='recorded'`,
    ]);
    res.json({
      ...totals,
      legacyCount: Number(legacyResult[0]?.count || 0),
      pendingPayments: Number(pendingResult[0]?.count || 0),
      pendingTransfers: Number(transferResult[0]?.count || 0),
      historicalRecordedMembers: Number(historicalResult[0]?.count || 0),
      newlyRecordedMembers: Number(historicalResult[0]?.newlyRecorded || 0),
      historicalReceiptReferences: Number(historicalResult[0]?.receipts || 0),
      historicalNoticesAccepted: Number(historicalResult[0]?.notices || 0),
    });
  } catch (error) { next(error); }
});

router.get("/ledger", requireFinanceAdmin, async (req, res, next) => {
  try {
    const requestedView = String(req.query.view || "active");
    const view: LedgerView = requestedView === "archived" || requestedView === "all" ? requestedView : "active";
    const rows = await financeRows(view);
    const q = String(req.query.q || "").trim();
    const type = String(req.query.type || "all");
    const filtered = rows.filter((x: any) => {
      if (type !== "all" && x.type !== type) return false;
      return fuzzyMatch([
        x.partyName, x.paymentSenderName, x.category, x.description, x.receiptNo, x.voucherNo, x.cashBookNo, x.transactionNo,
        x.externalReference, x.member?.memberNo, x.member?.fullName, x.handledByName, x.handledByRole, x.issuedByName,
      ], q);
    });
    res.json(filtered);
  } catch (error) { next(error); }
});

// ─── Funds custody / internal transfers ───────────────────────────────────────
router.get("/custodians", requireFinanceAdmin, async (_req, res, next) => {
  try {
    const rows = await prisma.financeCustodian.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }] });
    res.json(rows);
  } catch (error) { next(error); }
});

// GOV-04/05/09/11: immutable account ID; no silent upsert or deletion.
router.post("/custodians", requireFinanceAdmin, async (req,res,next)=>{
  try {
    const data=CustodianSchema.parse(req.body),who=await actor(req);
    if(data.isActive===false)return void res.status(400).json({error:"Create active accounts; use audited archive for existing records."});
    const row=await prisma.$transaction(async tx=>{
      const created=await tx.financeCustodian.create({data:{name:data.name,kind:data.kind,accountLabel:data.accountLabel||null,notes:data.notes||null,isActive:true}});
      await tx.financeAuditLog.create({data:{action:"custodian_created",actorAdminId:who.id,actorName:who.name,afterData:created as any}});
      return created;
    });
    res.status(201).json(row);
  }catch(error:any){if(error?.code==="P2002")return void res.status(409).json({error:"Account name already exists. Open the existing account instead."});next(error);}
});
const CustodianChange=z.discriminatedUnion("action",[
  z.object({action:z.literal("edit"),name:z.string().trim().min(2).max(180),kind:z.enum(["person","organization_account","cash","wallet","other"]),accountLabel:z.string().trim().max(180).nullable(),reason:z.string().trim().min(5).max(500),expectedUpdatedAt:z.string().datetime()}).strict(),
  z.object({action:z.enum(["archive","restore"]),reason:z.string().trim().min(5).max(500),expectedUpdatedAt:z.string().datetime()}).strict()
]);
router.patch("/custodians/:id",requireSuperAdmin,async(req,res,next)=>{
  try{
    const id=z.string().uuid().parse(req.params.id),input=CustodianChange.parse(req.body),who=await actor(req);
    const conflict=(message:string)=>Object.assign(new Error(message),{status:409,statusCode:409});
    const row=await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM "FinanceCustodian" WHERE id=${id} FOR UPDATE`;
      const before=await tx.financeCustodian.findUnique({where:{id}});
      if(!before)throw Object.assign(new Error("Account not found."),{status:404,statusCode:404});
      if(before.updatedAt.toISOString()!==input.expectedUpdatedAt)throw conflict("Account changed. Refresh the record before continuing.");
      if(input.action==="archive"){
        // Conservative initial archive gate: retain accounts with any linked historical records until reconciliation and concurrency acceptance.
        const [linked,transfers]=await Promise.all([tx.financeTransaction.count({where:{custodianId:id}}),tx.financeInternalTransfer.count({where:{OR:[{fromCustodianId:id},{toCustodianId:id}]}})]);
        if(linked||transfers)throw conflict("Account has linked transactions or transfers. Keep it active until historical-account reconciliation is verified.");
      }
      if(input.action==="archive"&&!before.isActive||input.action==="restore"&&before.isActive)throw conflict("Account already has the requested status.");
      const after=await tx.financeCustodian.update({where:{id},data:input.action==="edit"?{name:input.name,kind:input.kind,accountLabel:input.accountLabel||null}:{isActive:input.action==="restore"}});
      await tx.financeAuditLog.create({data:{action:"custodian_"+(input.action==="edit"?"edited":input.action==="archive"?"archived":"restored"),actorAdminId:who.id,actorName:who.name,beforeData:before as any,afterData:{...after,reason:input.reason} as any}});
      return after;
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    res.json(row);
  }catch(error:any){if(error?.code==="P2002")return void res.status(409).json({error:"Account name already exists."});if(error?.code==="P2034")return void res.status(409).json({error:"Concurrent account change. Refresh and review."});if(error?.status===409||error?.status===404)return void res.status(error.status).json({error:error.message});next(error);}
});

router.get("/custody-summary", requireFinanceAdmin, async (_req, res, next) => {
  try {
    const [custodians, transactions, transfers] = await Promise.all([
      prisma.financeCustodian.findMany({ orderBy: [{ isActive:"desc" },{ name:"asc" }] }),
      prisma.financeTransaction.findMany({
        where: { status: "posted" },
        select: { id: true, serialNo: true, status: true, transactionDate: true, custodianId: true, direction: true, amount: true },
      }),
      prisma.financeInternalTransfer.findMany({
        where: { status: "confirmed" },
        select: { id: true, transferNo: true, status: true, transferDate: true, fromCustodianId: true, toCustodianId: true, amount: true },
      }),
    ]);

    // GOV-04: account balances come from the shared calculation layer, added in whole paisa.
    const totals = accountTotals(custodians, transactions as any[], transfers as any[]);
    const closing = new Map(totals.map((x) => [x.id, x.closing]));
    const unassigned = fromPaisa(closing.get(null) || 0);
    const rows = custodians.map((x) => ({ ...x, balance: fromPaisa(closing.get(x.id) || 0) }));
    res.json({ rows, unassigned, total: fromPaisa(totals.reduce((sum, x) => sum + x.closing, 0)) });
  } catch (error) { next(error); }
});

router.get("/internal-transfers", requireFinanceAdmin, async (req, res, next) => {
  try {
    const requested = String(req.query.status || "all");
    const status = ["pending", "confirmed", "cancelled"].includes(requested) ? requested : null;
    const rows = await prisma.financeInternalTransfer.findMany({
      where: status ? { status } : undefined,
      include: {
        fromCustodian: { select: { id: true, name: true, kind: true, accountLabel: true } },
        toCustodian: { select: { id: true, name: true, kind: true, accountLabel: true } },
      },
      orderBy: [{ transferDate: "desc" }, { createdAt: "desc" }],
      take: 500,
    });
    res.json(rows);
  } catch (error) { next(error); }
});

router.post("/internal-transfers", requireFinanceAdmin, async (req, res, next) => {
  try {
    const data = InternalTransferSchema.parse(req.body);
    if (data.fromCustodianId === data.toCustodianId) return void res.status(400).json({ error: "Transfer source and destination must be different." });
    const [from, to] = await Promise.all([
      prisma.financeCustodian.findUnique({ where: { id: data.fromCustodianId } }),
      prisma.financeCustodian.findUnique({ where: { id: data.toCustodianId } }),
    ]);
    if (!from?.isActive || !to?.isActive) return void res.status(400).json({ error: "Select active source and destination accounts/custodians." });

    const summaryTransactions = await prisma.financeTransaction.findMany({
      where: { status: "posted", custodianId: data.fromCustodianId },
      select: { id: true, serialNo: true, status: true, transactionDate: true, custodianId: true, direction: true, amount: true },
    });
    const summaryTransfers = await prisma.financeInternalTransfer.findMany({
      where: { status: "confirmed", OR: [{ fromCustodianId: data.fromCustodianId }, { toCustodianId: data.fromCustodianId }] },
      select: { id: true, transferNo: true, status: true, transferDate: true, fromCustodianId: true, toCustodianId: true, amount: true },
    });
    const available = buildStatement(summaryTransactions as any[], summaryTransfers as any[], { accountIds: [data.fromCustodianId] }).closing;
    if (toPaisa(data.amount) > available) return void res.status(400).json({ error: `Transfer exceeds available balance of Rs. ${fromPaisa(available).toLocaleString("en-PK")} with this custodian/account.` });

    const who = await actor(req);
    const row = await prisma.financeInternalTransfer.create({
      data: {
        transferNo: `TRF-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomUUID().slice(0, 8).toUpperCase()}`,
        fromCustodianId: data.fromCustodianId,
        toCustodianId: data.toCustodianId,
        amount: data.amount,
        paymentMethod: data.paymentMethod || null,
        externalReference: data.externalReference || null,
        proofUrl: data.proofUrl || null,
        remarks: data.remarks || null,
        status: "pending",
        initiatedByAdminId: who.id,
        initiatedByName: who.name,
        initiatedByRole: who.role,
        transferDate: data.transferDate || new Date(),
      },
      include: { fromCustodian: true, toCustodian: true },
    });
    await prisma.financeAuditLog.create({
      data: { action: "internal_transfer_initiated", actorAdminId: who.id, actorName: who.name, afterData: row as any },
    });
    res.status(201).json(row);
  } catch (error) { next(error); }
});

router.patch("/internal-transfers/:id/confirm", requireFinanceAdmin, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const who = await actor(req);
    const existing = await prisma.financeInternalTransfer.findUnique({ where: { id }, include: { fromCustodian: true, toCustodian: true } });
    if (!existing) return void res.status(404).json({ error: "Internal transfer not found." });
    if (existing.status === "confirmed") return void res.json(existing);
    if (existing.status !== "pending") return void res.status(409).json({ error: "Only pending transfers can be confirmed." });

    const updated = await prisma.financeInternalTransfer.update({
      where: { id },
      data: {
        status: "confirmed",
        confirmedByAdminId: who.id,
        confirmedByName: who.name,
        confirmedByRole: who.role,
        confirmedAt: new Date(),
      },
      include: { fromCustodian: true, toCustodian: true },
    });
    await prisma.financeAuditLog.create({
      data: { action: "internal_transfer_confirmed", actorAdminId: who.id, actorName: who.name, beforeData: existing as any, afterData: updated as any },
    });
    res.json(updated);
  } catch (error) { next(error); }
});

router.patch("/internal-transfers/:id/cancel", requireSuperAdmin, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const who = await actor(req);
    const existing = await prisma.financeInternalTransfer.findUnique({ where: { id } });
    if (!existing) return void res.status(404).json({ error: "Internal transfer not found." });
    if (existing.status !== "pending") return void res.status(409).json({ error: "Only pending transfers can be cancelled." });
    const reason = z.string().trim().min(3).max(500).parse(req.body?.reason || "Cancelled by Super Admin");
    const updated = await prisma.financeInternalTransfer.update({ where: { id }, data: { status: "cancelled", remarks: [existing.remarks, `Cancellation: ${reason}`].filter(Boolean).join("\n") } });
    await prisma.financeAuditLog.create({ data: { action: "internal_transfer_cancelled", actorAdminId: who.id, actorName: who.name, beforeData: existing as any, afterData: updated as any } });
    res.json(updated);
  } catch (error) { next(error); }
});

// ─── Payment Verification Queue ──────────────────────────────────────────────
// These records are intentionally outside FinanceTransaction. They do not affect
// revenue, balance or receipts until a finance-authorized reviewer approves them.
router.get("/payment-submissions", requireFinanceAdmin, async (req, res, next) => {
  try {
    if(req.query.view==="single_super_admin_mode"){const who=await actor(req);return void res.set("Cache-Control","private, no-store").json({enabled:singleSuperAdminMode()&&who.role==="super_admin"});}
    if(req.query.view==="matrimonial_fee_policy"){const state=await feePolicyState(prisma,await actor(req));return void res.set("Cache-Control","private, no-store").json(state);}
    const requested = String(req.query.status || "pending").toLowerCase();
    const status = ["pending", "approved", "rejected", "all"].includes(requested) ? requested : "pending";
    const q = String(req.query.q || "").trim();
    const rows = status === "all"
      ? await prisma.$queryRaw<PaymentSubmissionRow[]>`
          SELECT ps.*, m."memberNo", m."fullName" AS "memberFullName"
          FROM "PaymentSubmission" ps
          LEFT JOIN "Member" m ON m."id" = ps."memberId"
          ORDER BY ps."createdAt" DESC
        `
      : await prisma.$queryRaw<PaymentSubmissionRow[]>`
          SELECT ps.*, m."memberNo", m."fullName" AS "memberFullName"
          FROM "PaymentSubmission" ps
          LEFT JOIN "Member" m ON m."id" = ps."memberId"
          WHERE ps."status" = ${status}
          ORDER BY ps."createdAt" DESC
        `;
    const filtered = rows.filter((row) => fuzzyMatch([
      row.payerName, row.senderName, row.category, row.transactionReference, row.sourceType, row.memberNo, row.memberFullName, row.sourceRecordId,
    ], q));
    res.json(filtered.map(paymentView));
  } catch (error) { next(error); }
});

router.get("/payment-submissions/:id/audit", requireFinanceAdmin, async (req, res, next) => {
  try {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT "id", "submissionId", "action", "actorAdminId", "actorName", "actorRole", "beforeData", "afterData", "createdAt"
      FROM "PaymentSubmissionAuditLog"
      WHERE "submissionId" = ${String(req.params.id)}
      ORDER BY "createdAt" ASC
    `;
    res.json(rows);
  } catch (error) { next(error); }
});

router.post("/payment-submissions", requireFinanceAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if(["matrimonial_fee_propose","matrimonial_fee_approve"].includes(req.body?.action)){
      const schema=z.discriminatedUnion("action",[
        z.object({action:z.literal("matrimonial_fee_propose"),member:z.number().int().nonnegative().max(1000000000),nonMember:z.number().int().nonnegative().max(1000000000),freeUntil:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),freeScope:z.enum(["members","non_members","all"]).optional(),mandatoryAdvance:z.boolean().optional(),advanceStage:z.enum(["document_review","office_processing","contact_closure"]).optional(),reason:z.string().trim().min(5).max(500),baseVersion:z.string().max(100)}).strict(),
        z.object({action:z.literal("matrimonial_fee_approve"),proposalId:z.string().uuid(),baseVersion:z.string().max(100),singleOfficerReason:z.string().trim().min(10).max(500).optional()}).strict()
      ]);
      const parsed=schema.safeParse(req.body);
      if(!parsed.success)return void res.status(400).json({error:"Invalid fee policy request."});
      const who=await actor(req);
      const state=await prisma.$transaction(tx=>writeFeePolicy(tx,who,parsed.data));
      return void res.set("Cache-Control","private, no-store").json(state);
    }
    if(req.body?.action==="matrimonial_cash_intake"){
      const parsed=z.object({action:z.literal("matrimonial_cash_intake"),profileId:z.string().uuid(),amount:z.number().int().positive().max(1000000000),senderName:z.string().trim().min(2).max(180),proofUrl:StoredFileUrl,remarks:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
      if(!parsed.success)return void res.status(400).json({error:"Provide the case ID, actual cash amount, payer and supporting evidence."});
      const data=parsed.data,who=await actor(req);
      if(!who.id)return void res.status(403).json({error:"An authorized officer account is required."});
      const fileId=data.proofUrl.startsWith("/api/files/")?data.proofUrl.slice("/api/files/".length):"";
      if(!z.string().uuid().safeParse(fileId).success)return void res.status(400).json({error:"Upload private finance evidence using the existing office uploader."});
      const proof=await prisma.storedFile.findUnique({where:{id:fileId},select:{category:true,mimeType:true}});
      if(proof?.category!=="finance-payment-proof"||!["image/jpeg","image/png","image/webp","application/pdf"].includes(proof.mimeType))return void res.status(400).json({error:"Private finance evidence is missing or invalid."});
      const slip=await prisma.$transaction(async tx=>{
        const [profile]=await tx.$queryRaw<any[]>`SELECT id,name,"feeAmount","paymentStatus" FROM "Matrimonial" WHERE id=${data.profileId} FOR UPDATE`;
        if(!profile)throw Object.assign(new Error("Case not found."),{status:404});
        const balance=await account(tx,profile);
        if(!canPost(profile.feeAmount,balance.paid,data.amount,"PKR")||profile.paymentStatus==="recorded")
          throw Object.assign(new Error("Enter a positive payment within the outstanding balance."),{status:409});
        const key=`matrimonial-cash:${data.profileId}:${balance.paid}`;
        const [existing]=await tx.$queryRaw<PaymentSubmissionRow[]>`SELECT * FROM "PaymentSubmission" WHERE "sourceKey"=${key} LIMIT 1`;
        if(existing){
          if(existing.status==="pending"&&existing.amount===data.amount&&existing.senderName===data.senderName&&existing.proofUrl===data.proofUrl&&existing.submittedByAdminId===who.id)return {row:existing,created:false};
          throw Object.assign(new Error("An office cash slip already exists. Review the existing submission before further action."),{status:409});
        }
        const [other]=await tx.$queryRaw<any[]>`SELECT id FROM "PaymentSubmission" WHERE "sourceType"='matrimonial' AND "sourceRecordId"=${data.profileId} AND (status='pending' OR (status='approved' AND "proofUrl"=${data.proofUrl})) LIMIT 1`;
        if(other)throw Object.assign(new Error("A pending payment or previously posted proof exists for this case. Use the existing verification queue."),{status:409});
        const slipId=randomUUID(),reference=`CASH-PENDING-${slipId.toUpperCase()}`;
        const [row]=await tx.$queryRaw<PaymentSubmissionRow[]>`INSERT INTO "PaymentSubmission" ("id","sourceType","sourceRecordId","sourceKey","payerName","senderName","category","amount","currency","paymentMethod","transactionReference","proofUrl","supportingDocuments","description","status","submittedByAdminId","submittedByName","submittedByRole") VALUES (${slipId},'matrimonial',${data.profileId},${key},${profile.name},${data.senderName},'Matrimonial Application Fee',${data.amount},'PKR','cash',${reference},${data.proofUrl},'[]',${data.remarks},'pending',${who.id},${who.name},${who.role}) RETURNING *`;
        await tx.$executeRaw`INSERT INTO "PaymentSubmissionAuditLog" ("submissionId","action","actorAdminId","actorName","actorRole","afterData") VALUES (${row.id},'office_cash_intake_pending',${who.id},${who.name},${who.role},${JSON.stringify({caseId:data.profileId,amount:data.amount,reference})}::jsonb)`;
        return {row,created:true};
      });
      if(slip.created)await notifyFinanceReview(slip.row.id);
      return void res.status(201).json(paymentView(slip.row));
    }
    const data = PaymentSubmissionSchema.parse(req.body);
    if(data.sourceType==="manual_revenue"&&/^matrimonial(?:\s|$)/i.test(data.category.trim()))return void res.status(400).json({error:"Use the existing case-linked matrimonial payment workflow, not general revenue."});
    await validateLinkedMember(data.memberId);
    const who = await actor(req);
    const sourceKey = data.sourceKey || `manual-payment:${randomUUID()}`;
    const documents = serializeDocuments(data.supportingDocuments);
    const rows = await prisma.$queryRaw<PaymentSubmissionRow[]>`
      INSERT INTO "PaymentSubmission" (
        "sourceType", "sourceRecordId", "sourceKey", "memberId", "payerName", "senderName", "category", "amount", "currency",
        "paymentMethod", "transactionReference", "proofUrl", "supportingDocuments", "description", "status",
        "submittedByAdminId", "submittedByName", "submittedByRole"
      ) VALUES (
        ${data.sourceType}, ${data.sourceRecordId || null}, ${sourceKey}, ${data.memberId || null}, ${data.payerName}, ${data.senderName}, ${data.category}, ${data.amount}, ${data.currency.toUpperCase()},
        ${data.paymentMethod || null}, ${data.transactionReference || null}, ${data.proofUrl}, ${documents}, ${data.description || null}, 'pending',
        ${who.id}, ${who.name}, ${who.role}
      )
      RETURNING *
    `;
    await notifyFinanceReview(rows[0].id);
    res.status(201).json(paymentView(rows[0]));
  } catch (error: any) {
    if (error?.code === "P2010" || /unique|duplicate/i.test(String(error?.message || ""))) return void res.status(409).json({ error: "This payment proof is already in the verification queue." });
    next(error);
  }
});

router.patch("/payment-submissions/:id/review", requireFinanceAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const review = PaymentReviewSchema.parse(req.body);
    const who = await actor(req);
    const found = await prisma.$queryRaw<PaymentSubmissionRow[]>`SELECT * FROM "PaymentSubmission" WHERE "id" = ${id} LIMIT 1`;
    const submission = found[0];
    if (!submission) return void res.status(404).json({ error: "Payment submission not found." });
    if (submission.status !== "pending") return void res.status(409).json({ error: `This payment has already been ${submission.status}.` });

    if (review.action === "reject") {
      const rejectedCount=await prisma.$executeRaw`
        UPDATE "PaymentSubmission"
        SET "status" = 'rejected', "reviewedByAdminId" = ${who.id}, "reviewedByName" = ${who.name}, "reviewedByRole" = ${who.role},
            "reviewedAt" = CURRENT_TIMESTAMP, "reviewNote" = ${review.reviewNote || "Payment proof did not match accounts."}, "updatedAt" = CURRENT_TIMESTAMP
        WHERE "id" = ${id} AND "status" = 'pending'
      `;
      if(rejectedCount!==1)return void res.status(409).json({error:"Payment changed during review. Refresh the queue."});
      await prisma.$executeRaw`
        INSERT INTO "PaymentSubmissionAuditLog" ("submissionId", "action", "actorAdminId", "actorName", "actorRole", "beforeData")
        VALUES (${id}, 'rejected_by_finance', ${who.id}, ${who.name}, ${who.role}, ${JSON.stringify(submission)}::jsonb)
      `;
      // A rejected duplicate is not authority to undo an already-cleared matrimonial case.
      if(submission.sourceType==="matrimonial"&&submission.sourceRecordId){
        await prisma.matrimonial.updateMany({where:{id:submission.sourceRecordId,paymentStatus:{notIn:["received","verified","recorded"]}},data:{paymentStatus:"rejected"}});
      }else{try { await updateSourcePaymentStatus(submission.sourceType, submission.sourceRecordId, "rejected"); } catch {}}
      const rejected = await prisma.$queryRaw<PaymentSubmissionRow[]>`SELECT * FROM "PaymentSubmission" WHERE "id" = ${id} LIMIT 1`;

      let emailResult: any = { sent: false, reason: "No recipient email found" };
      try {
        const recipient = await resolvePaymentRecipient(rejected[0] || submission);
        if (recipient?.email) {
          const message = paymentRejectedEmail({
            recipientName: recipient.name,
            amount: Number(submission.amount || 0),
            currency: submission.currency,
            category: submission.category,
            paymentMethod: submission.paymentMethod,
            transactionReference: submission.transactionReference,
            paymentDate: submission.submittedAt,
            memberNo: recipient.memberNo,
            reviewNote: review.reviewNote || "Payment proof did not match accounts.",
          });
          emailResult = await sendEmail(recipient.email, message.subject, message.html);
          await recordPaymentEmailAudit(id, emailResult.sent ? "payment_rejection_email_sent" : "payment_rejection_email_skipped", {
            email: recipient.email,
            reason: emailResult.reason || null,
          });
        } else {
          await recordPaymentEmailAudit(id, "payment_rejection_email_skipped", { reason: "No recipient email found" });
        }
      } catch (emailError: any) {
        emailResult = { sent: false, reason: emailError?.message || "Email delivery failed" };
        await recordPaymentEmailAudit(id, "payment_rejection_email_failed", { reason: emailResult.reason });
        console.error("Payment rejection email failed", emailError);
      }

      return void res.json({ submission: paymentView(rejected[0]), notification: emailResult });
    }

    const currency = String(submission.currency || "PKR").toUpperCase();
    if (currency !== "PKR" && !review.ledgerAmount) {
      return void res.status(400).json({ error: `This proof is in ${currency}. Enter the verified PKR-equivalent amount before approval so the rupee ledger is not distorted.` });
    }
    const ledgerAmount = Number(review.ledgerAmount || submission.amount);
    if (!Number.isFinite(ledgerAmount) || ledgerAmount <= 0) return void res.status(400).json({ error: "Enter a valid verified ledger amount." });

    if (!review.custodianId && who.role !== "super_admin") {
      return void res.status(400).json({ error: "Select where this money was received / held before approval. Only Super Admin may bypass this requirement." });
    }
    try { await validateActiveCustodian(review.custodianId); }
    catch (error: any) { return void res.status(400).json({ error: error.message }); }

    const created = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      let finalPayment=false;
      let singleOfficer=false;
      if(submission.sourceType==="matrimonial"){
        if(!submission.sourceRecordId)throw Object.assign(new Error("Missing case."),{status:409});
        const [profile]=await tx.$queryRaw<any[]>`SELECT id,"feeAmount","paymentStatus" FROM "Matrimonial" WHERE id=${submission.sourceRecordId} FOR UPDATE`;
        if(!profile||profile.paymentStatus==="recorded")throw Object.assign(new Error("Check case status."),{status:409});
        const balance=await account(tx,profile);
        if(!canPost(profile.feeAmount,balance.paid,ledgerAmount,currency)||
          (submission.paymentMethod==="cash"&&Number(submission.amount)!==ledgerAmount))
          throw Object.assign(new Error("Verify PKR amount against proof and outstanding balance."),{status:409});
        finalPayment=balance.due===ledgerAmount;
        if(submission.submittedByAdminId===who.id){
          singleOfficer=canSingleOfficerReview(who.id,who.role,submission.submittedByAdminId,review.singleOfficerReason);
          if(!singleOfficer)throw Object.assign(new Error("A different authorized finance officer must review this payment, unless enabled single-Super-Admin mode is used with an official reason."),{status:409});
        }
      }
      const [locked]=await tx.$queryRaw<PaymentSubmissionRow[]>`SELECT * FROM "PaymentSubmission" WHERE id=${id} FOR UPDATE`;
      if(!locked||locked.status!=="pending"||new Date(locked.updatedAt).getTime()!==new Date(submission.updatedAt).getTime())throw Object.assign(new Error("Payment changed during review. Refresh the queue."),{status:409});
      const row = await createPostedTransaction(tx, {
        type: "revenue",
        direction: "credit",
        memberId: submission.memberId,
        partyName: submission.payerName,
        category: submission.category,
        amount: ledgerAmount,
        paymentMethod: submission.paymentMethod,
        cashBookNo: review.cashBookNo || null,
        externalReference: submission.transactionReference,
        description: [submission.description, `Verified payment sender: ${submission.senderName}`, `Source: ${submission.sourceType}`].filter(Boolean).join("\n"),
        transactionDate: submission.submittedAt || new Date(),
        paymentSenderName: submission.senderName,
        proofUrl: submission.proofUrl,
        supportingDocuments: parseDocuments(submission.supportingDocuments),
        custodianId: review.custodianId || null,
      }, who, { memberId: null, name: who.name, role: who.role });

      const updatedCount=await tx.$executeRaw`
        UPDATE "PaymentSubmission"
        SET "status" = 'approved', "reviewedByAdminId" = ${who.id}, "reviewedByName" = ${who.name}, "reviewedByRole" = ${who.role},
            "reviewedAt" = CURRENT_TIMESTAMP, "reviewNote" = ${review.reviewNote || "Payment proof matched and verified."},
            "cashBookNo" = ${review.cashBookNo || null}, "financeTransactionId" = ${row.id}, "updatedAt" = CURRENT_TIMESTAMP
        WHERE "id" = ${id} AND "status" = 'pending'
      `;
      if(updatedCount!==1)throw Object.assign(new Error("Payment changed during approval."),{status:409});
      await tx.$executeRaw`
        INSERT INTO "PaymentSubmissionAuditLog" ("submissionId", "action", "actorAdminId", "actorName", "actorRole", "beforeData", "afterData")
        VALUES (${id}, 'approved_by_finance', ${who.id}, ${who.name}, ${who.role}, ${JSON.stringify(submission)}::jsonb, ${JSON.stringify({ financeTransactionId: row.id, ledgerAmount, reviewMode:singleOfficer?"single_super_admin":"independent", ...(singleOfficer?{singleOfficerReason:review.singleOfficerReason}: {}) })}::jsonb)
      `;
      if(submission.sourceType==="matrimonial"&&submission.sourceRecordId){
        const profile=await tx.matrimonial.update({where:{id:submission.sourceRecordId},data:{paymentStatus:finalPayment?"verified":"partial"},select:{authUserId:true}});
        if(profile.authUserId)await tx.formDraft.updateMany({where:{authUserId:profile.authUserId,formType:`matrimonial:${submission.sourceRecordId}`},data:{paymentStatus:finalPayment?"verified":"partial"}});
      }
      // The paid months of a bazaar seller start with this approval, in the same step.
      if(submission.sourceType==="bazaar"&&submission.sourceRecordId)await startPaidListing(tx,submission.sourceRecordId);
      return row;
    });

    try { if(submission.sourceType!=="matrimonial")await updateSourcePaymentStatus(submission.sourceType, submission.sourceRecordId, "verified"); } catch (sourceError) { console.error("Payment source status sync failed", sourceError); }
    const approved = await prisma.$queryRaw<PaymentSubmissionRow[]>`SELECT * FROM "PaymentSubmission" WHERE "id" = ${id} LIMIT 1`;

    let emailResult: any = { sent: false, reason: "No recipient email found" };
    try {
      const recipient = await resolvePaymentRecipient(approved[0] || submission);
      if (recipient?.email) {
        const transaction = await prisma.financeTransaction.findUnique({
          where: { id: created.id },
          include: { member: { select: { memberNo: true, fullName: true } } },
        });
        if (!transaction) throw new Error("Verified transaction could not be reloaded for receipt email.");

        const message = paymentApprovedEmail({
          recipientName: recipient.name,
          amount: Number(transaction.amount || ledgerAmount),
          currency: "PKR",
          category: transaction.category,
          paymentMethod: transaction.paymentMethod,
          transactionReference: transaction.externalReference,
          receiptNo: transaction.receiptNo,
          transactionNo: transaction.transactionNo,
          paymentDate: transaction.transactionDate,
          memberNo: recipient.memberNo || transaction.member?.memberNo || null,
          reviewNote: review.reviewNote || null,
        });
        const receiptPdf = createFinanceDocumentPdf(transaction as any);
        const receiptName = `${transaction.receiptNo || transaction.transactionNo || "payment-receipt"}.pdf`;
        const receiptAttachment = [{ filename: receiptName, content: receiptPdf, contentType: "application/pdf" }];
        emailResult = await sendEmail(recipient.email, message.subject, message.html, receiptAttachment);
        const adminPaymentEmail = await sendEmail(
          MASTER_EMAIL,
          `Payment verified · ${submission.payerName} · ${transaction.receiptNo || transaction.transactionNo}`,
          emailFrame("Payment verification recorded", `<p><strong>${submission.payerName}</strong>'s payment has been verified and posted.</p><p>Source: <strong>${submission.sourceType}</strong><br>Category: <strong>${transaction.category}</strong><br>Amount: <strong>PKR ${Number(transaction.amount || ledgerAmount).toLocaleString("en-PK")}</strong><br>Receipt: <strong>${transaction.receiptNo || transaction.transactionNo}</strong><br>Verified by: <strong>${who.name}</strong></p><p>The official receipt is attached for the Anjuman record.</p>`),
          receiptAttachment,
        );
        await recordPaymentEmailAudit(id, adminPaymentEmail.sent ? "payment_admin_copy_sent" : "payment_admin_copy_skipped", {
          email: MASTER_EMAIL,
          receiptNo: transaction.receiptNo || null,
          transactionId: transaction.id,
          reason: adminPaymentEmail.reason || null,
        });
        await recordPaymentEmailAudit(id, emailResult.sent ? "payment_receipt_email_sent" : "payment_receipt_email_skipped", {
          email: recipient.email,
          receiptNo: transaction.receiptNo || null,
          transactionId: transaction.id,
          reason: emailResult.reason || null,
        });
      } else {
        await recordPaymentEmailAudit(id, "payment_receipt_email_skipped", { reason: "No recipient email found", transactionId: created.id });
      }
    } catch (emailError: any) {
      emailResult = { sent: false, reason: emailError?.message || "Email delivery failed" };
      await recordPaymentEmailAudit(id, "payment_receipt_email_failed", { reason: emailResult.reason, transactionId: created.id });
      console.error("Payment receipt email failed", emailError);
    }

    res.json({ submission: paymentView(approved[0]), transaction: created, notification: emailResult });
  } catch (error: any) {
    if (error?.code === "P2002") return void res.status(409).json({ error: "Receipt, voucher or transaction number already exists." });
    next(error);
  }
});

// Manual revenue is never posted directly. Even an accounts-entered payment first
// becomes a pending submission so its sender/proof can be matched before approval.
router.post("/transactions", requireFinanceAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = TransactionSchema.parse(req.body);
    if (data.type === "revenue") {
      return void res.status(409).json({ error: "Revenue cannot be posted directly. Submit it to Payment Verification first, then approve the matched proof to create the ledger receipt." });
    }
    await validateLinkedMember(data.memberId);
    if (requiresPurpose(data.category) && !String(data.description || "").trim()) return void res.status(400).json({ error: "Please enter the purpose / remarks for this contribution." });
    if (data.type === "expense" && !data.proofUrl) return void res.status(400).json({ error: "Expense proof / voucher image or PDF is required before posting the expense." });
    const who = await actor(req);
    if (!data.custodianId && who.role !== "super_admin") {
      return void res.status(400).json({ error: "Select the account / custodian from which this money was paid. Only Super Admin may bypass this requirement." });
    }
    try { await validateActiveCustodian(data.custodianId); }
    catch (error: any) { return void res.status(400).json({ error: error.message }); }
    let handler;
    try { handler = await resolveFinanceHandler(data.handledByAssignmentId); }
    catch (error: any) { return void res.status(400).json({ error: error.message }); }
    const created = await prisma.$transaction((tx: any) => createPostedTransaction(tx, data, who, handler));
    res.status(201).json(created);
  } catch (error: any) {
    if (error?.code === "P2002") return void res.status(409).json({ error: "Receipt, voucher or transaction number already exists." });
    next(error);
  }
});

// Posted financial records are locked. Only Super Admin may correct a posted
// transaction, and every correction is retained in FinanceAuditLog.
router.patch("/transactions/:id", requireSuperAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const data = TransactionSchema.parse(req.body);
    const correctionReason = z.string().trim().min(3).max(500).parse(req.body?.correctionReason || "");
    const reconcileMembership = z.boolean().optional().parse(req.body?.reconcileMembership) === true;
    const existing = await prisma.financeTransaction.findUnique({ where: { id } });
    if (!existing) return void res.status(404).json({ error: "Transaction not found." });
    if (existing.status === "void") return void res.status(400).json({ error: "An archived transaction cannot be edited. Restore it first." });
    const nextDirection = lineDirection(data.type, data.direction);
    if (data.type !== existing.type || nextDirection !== existing.direction) return void res.status(400).json({ error: "Transaction type/direction cannot be changed after posting. Archive the entry and create a corrected transaction instead." });
    // Super Admin correction must be able to repair historical ledger rows even
    // when the linked member is still pending. Preserve the existing link without
    // re-validating approval status; if Super Admin explicitly changes the member
    // link, only require that the target member actually exists.
    if (data.memberId && data.memberId !== existing.memberId) {
      const targetMember = await prisma.member.findUnique({ where: { id: data.memberId }, select: { id: true } });
      if (!targetMember) return void res.status(400).json({ error: "Selected member record was not found." });
    }
    if (requiresPurpose(data.category) && !String(data.description || "").trim()) return void res.status(400).json({ error: "Please enter the purpose / remarks for this contribution." });
    const who = await actor(req);
    // Super Admin correction may repair historical records even when old proof or
    // custodian metadata was never collected. Every correction is still audited.
    if (Object.prototype.hasOwnProperty.call(req.body || {}, "custodianId")) {
      try { await validateActiveCustodian(data.custodianId); }
      catch (error: any) { return void res.status(400).json({ error: error.message }); }
    }
    let handler;
    try { handler = await resolveFinanceHandler(data.handledByAssignmentId); }
    catch (error: any) { return void res.status(400).json({ error: error.message }); }
    const updated = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const feeHeads=receiptCategories(await currentMembershipFees(tx));
      const memberType=Object.prototype.hasOwnProperty.call(feeHeads,data.category)?feeHeads[data.category]:null;
      let member=null;
      if(reconcileMembership){
        if(!who.id||who.role!=="super_admin"||!memberType||!data.memberId||data.memberId!==existing.memberId||data.type!=="revenue"||nextDirection!=="credit")
          throw Object.assign(new Error("Only a confirmed membership receipt with its original member link may be reconciled."),{status:409});
        const role=await tx.admin.findUnique({where:{id:who.id},select:{role:true}});
        if(role?.role!=="super_admin")throw Object.assign(new Error("Super Admin access required."),{status:403});
        const [lock]=await tx.$queryRaw<Array<{isArchived:boolean}>>`SELECT "isArchived" FROM "Member" WHERE id=${data.memberId} FOR UPDATE`;
        member=await tx.member.findUnique({where:{id:data.memberId}});
        if(!lock||lock.isArchived||!member)throw Object.assign(new Error("Active member not found."),{status:409});
      }
      const [lockedReceipt]=await tx.$queryRaw<Array<{status:string;updatedAt:Date}>>`SELECT status,"updatedAt" FROM "FinanceTransaction" WHERE id=${id} FOR UPDATE`;
      if(!lockedReceipt||lockedReceipt.status!=="posted"||lockedReceipt.updatedAt.getTime()!==existing.updatedAt.getTime())
        throw Object.assign(new Error("Ledger entry changed. Refresh before correcting."),{status:409});
      const row = await tx.financeTransaction.update({
        where: { id },
        data: {
          memberId: data.memberId || null,
          partyName: data.partyName,
          category: data.category,
          amount: data.amount,
          paymentMethod: data.paymentMethod || null,
          cashBookNo: data.cashBookNo || null,
          externalReference: data.externalReference || null,
          description: data.description || null,
          handledByMemberId: handler ? handler.memberId : existing.handledByMemberId,
          handledByName: handler ? handler.name : existing.handledByName,
          handledByRole: handler ? handler.role : existing.handledByRole,
          custodianId: Object.prototype.hasOwnProperty.call(req.body || {}, "custodianId")
            ? (data.custodianId || null)
            : existing.custodianId,
          transactionDate: data.transactionDate || existing.transactionDate,
        },
      });
      await tx.$executeRaw`
        UPDATE "FinanceTransaction"
        SET "paymentSenderName" = ${data.paymentSenderName || null}, "proofUrl" = ${data.proofUrl || null}, "supportingDocuments" = ${serializeDocuments(data.supportingDocuments)}
        WHERE "id" = ${id}
      `;
      await tx.financeAuditLog.create({
        data: {
          transactionId: id,
          action: "edited_by_super_admin",
          actorAdminId: who.id,
          actorName: who.name,
          beforeData: existing as any,
          afterData: { ...(row as any), correctionReason } as any,
        },
      });
      const membershipSynced=member&&memberType?await applyPostedReceiptCorrection(tx,member,memberType,id,who,correctionReason):false;
      return {...row,membershipSynced};
    },{isolationLevel:"Serializable"});
    res.json(updated);
  } catch (error: any) {
    if(error?.status===409||error?.status===403)return void res.status(error.status).json({error:error.message});
    if(error?.code==="P2034")return void res.status(409).json({error:"Concurrent change. Refresh and review; no changes saved."});
    if (error?.code === "P2002") return void res.status(409).json({ error: "Receipt, voucher or transaction number already exists." });
    next(error);
  }
});

// Archive rather than delete. The row and complete audit trail stay in the DB.
router.patch("/transactions/:id/void", requireSuperAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = z.string().trim().min(3).max(500).parse(req.body?.reason || "Archived by Super Admin");
    const who = await actor(req);
    const existing = await prisma.financeTransaction.findUnique({ where: { id } });
    if (!existing) return void res.status(404).json({ error: "Transaction not found." });
    if (existing.status === "void") return void res.json(existing);
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.financeTransaction.update({ where: { id }, data: { status: "void", description: `${existing.description || ""}\nArchive reason: ${reason}`.trim() } });
      await tx.financeAuditLog.create({ data: { transactionId: id, action: "archived_by_super_admin", actorAdminId: who.id, actorName: who.name, beforeData: existing as any, afterData: row as any } });
      return row;
    });
    res.json(updated);
  } catch (error) { next(error); }
});

router.patch("/transactions/:id/restore", requireSuperAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const reason = z.string().trim().min(3).max(500).parse(req.body?.reason || "Restored by Super Admin");
    const who = await actor(req);
    const existing = await prisma.financeTransaction.findUnique({ where: { id } });
    if (!existing) return void res.status(404).json({ error: "Transaction not found." });
    if (existing.status !== "void") return void res.json(existing);
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.financeTransaction.update({ where: { id }, data: { status: "posted", description: `${existing.description || ""}\nRestore note: ${reason}`.trim() } });
      await tx.financeAuditLog.create({ data: { transactionId: id, action: "restored_by_super_admin", actorAdminId: who.id, actorName: who.name, beforeData: existing as any, afterData: row as any } });
      return row;
    });
    res.json(updated);
  } catch (error) { next(error); }
});

router.get("/transactions/:id/audit", requireFinanceAdmin, async (req, res, next) => {
  try {
    const rows = await prisma.financeAuditLog.findMany({ where: { transactionId: String(req.params.id) }, orderBy: { createdAt: "asc" } });
    res.json(rows);
  } catch (error) { next(error); }
});

router.get("/transactions/:id/receipt.pdf", requireFinanceAdmin, async (req, res, next) => {
  try {
    const row = await prisma.financeTransaction.findUnique({
      where: { id: String(req.params.id) },
      include: { member: { select: { memberNo: true, fullName: true } } },
    });
    if (!row) return void res.status(404).json({ error: "Transaction not found." });
    const documentNo = row.direction === "debit" ? row.voucherNo : row.receiptNo;
    const buffer = createFinanceDocumentPdf(row as any);
    const safe = (documentNo || row.transactionNo).replace(/[^a-zA-Z0-9_-]/g, "-");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=\"${safe}.pdf\"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(buffer);
  } catch (error) { next(error); }
});

registerFinanceReportRoutes(router, { financeRows, fuzzyMatch, actor, reportDay });

export default router;
