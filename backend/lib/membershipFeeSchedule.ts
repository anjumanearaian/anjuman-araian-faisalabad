import type { Prisma } from "@prisma/client";
import { canApproveMatrimonialRate, canSingleOfficerReview, singleSuperAdminMode } from "./matrimonialBaselinePolicy";
import { BAZAAR_HEAD, bazaarProblem, BUSINESS_HEADS, feeSummary, findFee, isBaseType, planBusinessFees, planMembershipFees, planPromoRates, readBazaarTerms, readBusinessFees, readMembershipFees, readPromoRates, type BazaarTerms, type PromoRate, type PromoRateInput, type BusinessFee, type BusinessFeeInput, type MembershipFee, type MembershipFeeInput } from "./membershipFees";
import { DEFAULT_EXECUTIVE_FEE, EXECUTIVE_FEE_HEAD } from "./executiveDues";
import { writeFinanceAudit } from "./feeAudit";
// GOV-02/04/05/09/14. Membership categories and fees have one current record: SiteSettings.membershipTiers, the record
// every form and approval already reads. It is written only here, when a different officer approves a proposal.
// Proposals, decisions and earlier versions are kept in the append-only FinanceAuditLog. No new table is needed.
type Officer = { id: string | null; name: string; role: string };
type Stored = { tiers: MembershipFee[]; executiveFee: number; business: BusinessFee[]; rates?: PromoRate[]; bazaar?: BazaarTerms; baseVersion: string; reason: string; assignedTo: string | null; actorRole: string };
type Row = { id: string; actorAdminId: string | null; actorName: string | null; createdAt: Date; afterData: any };
const conflict = (message: string, status = 409) => Object.assign(new Error(message), { status });
export const FIRST_VERSION = "current-settings";

export async function currentMembershipFees(db: any): Promise<MembershipFee[]> {
  const row = await db.siteSettings?.findUnique({ where: { id: "settings" }, select: { membershipTiers: true } });
  return readMembershipFees(row?.membershipTiers);
}
/** Listing packages and the promotion rate card, from the newest approved record. */
export async function currentBusinessRecord(db: any): Promise<{ packages: BusinessFee[]; rates: PromoRate[]; bazaar: BazaarTerms }> {
  const [heads, approved] = await Promise.all([
    db.financeHead.findMany({ where: { kind: "revenue", name: { in: BUSINESS_HEADS } }, select: { name: true, defaultAmount: true, notes: true } }),
    // Finance heads hold one amount. Both prices, names and benefits are in the newest approved record.
    db.financeAuditLog?.findFirst ? db.financeAuditLog.findFirst({ where: { action: "membership_fees_approved" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { afterData: true } }) : null,
  ]);
  const fees = (approved?.afterData as any)?.fees;
  return { packages: readBusinessFees(heads, fees?.business), rates: readPromoRates(fees?.rates), bazaar: readBazaarTerms(fees?.bazaar) };
}
export const currentBusinessFees = async (db: any): Promise<BusinessFee[]> => (await currentBusinessRecord(db)).packages;
/** Every fee that was in force for a category at any time since `since`, newest first, so a member who paid the fee of that day is not asked again after a change. */
export async function feesInForceSince(db: any, type: string, since: Date | null, current: MembershipFee | undefined): Promise<number[]> {
  const fees = current?.amount ? [current.amount] : [];
  if (!since || !db.financeAuditLog?.findMany) return fees;
  const changes = await db.financeAuditLog.findMany({ where: { action: "membership_fees_approved", createdAt: { gt: since } }, orderBy: { createdAt: "desc" }, select: { beforeData: true } });
  for (const change of changes) {
    const old = readMembershipFees((change.beforeData as any)?.fees?.tiers).find((t) => t.type === type);
    if (old?.amount && !fees.includes(old.amount)) fees.push(old.amount);
  }
  return fees;
}

export async function membershipFeeState(tx: Prisma.TransactionClient, who?: Officer) {
  const tiers = await currentMembershipFees(tx);
  const [head] = await tx.$queryRaw<Array<{ defaultAmount: number | null }>>`SELECT "defaultAmount" FROM "FinanceHead" WHERE name=${EXECUTIVE_FEE_HEAD} AND kind='revenue' LIMIT 1`;
  const executiveFee = head?.defaultAmount && head.defaultAmount > 0 ? Number(head.defaultAmount) : DEFAULT_EXECUTIVE_FEE;
  const { packages: business, rates, bazaar } = await currentBusinessRecord(tx);
  const [approved] = await tx.$queryRaw<Row[]>`SELECT id,"actorAdminId","actorName","createdAt","afterData" FROM "FinanceAuditLog" WHERE action='membership_fees_approved' ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
  const version = approved?.id || FIRST_VERSION;
  const [row] = await tx.$queryRaw<Row[]>`SELECT p.id,p."actorAdminId",p."actorName",p."createdAt",p."afterData" FROM "FinanceAuditLog" p WHERE p.action='membership_fees_proposed'
    AND NOT EXISTS(SELECT 1 FROM "FinanceAuditLog" x WHERE x.action IN ('membership_fees_withdrawn','membership_fees_rejected') AND x."afterData"->'fees'->>'proposalId'=p.id)
    AND p.id=(SELECT id FROM "FinanceAuditLog" WHERE action='membership_fees_proposed' ORDER BY "createdAt" DESC,id DESC LIMIT 1)`;
  const d: Stored | undefined = row?.afterData?.fees;
  const own = Boolean(who?.id && who.id === row?.actorAdminId);
  const single = Boolean(own && singleSuperAdminMode() && who!.role === "super_admin");
  const pending = row && d && d.baseVersion === version ? {
    id: row.id, tiers: readMembershipFees(d.tiers), executiveFee: Number(d.executiveFee), business: d.business ? readBusinessFees(null, d.business) : business, rates: d.rates ? readPromoRates(d.rates) : rates, bazaar: d.bazaar ? readBazaarTerms(d.bazaar) : bazaar, reason: String(d.reason || ""), baseVersion: d.baseVersion,
    submittedBy: row.actorName || "Officer", submittedRole: d.actorRole || "", submittedAt: row.createdAt, assignedTo: d.assignedTo || null, own,
    canApprove: single || canApproveMatrimonialRate(who?.id || "", who?.role || "", row.actorAdminId || "", d.baseVersion, version), requiresSingleOfficerReason: single,
  } : null;
  return { version, approvedBy: approved?.actorName || null, approvedAt: approved?.createdAt || null, tiers, executiveFee, business, rates, bazaar, pending };
}

export type MembershipFeeAction =
  | { action: "membership_fees_propose"; tiers: MembershipFeeInput[]; executiveFee: number; business?: BusinessFeeInput[]; rates?: PromoRateInput[]; bazaar?: BazaarTerms; reason: string; baseVersion: string; assignedTo?: string | null; applyNow?: boolean }
  | { action: "membership_fees_approve"; proposalId: string; baseVersion: string; singleOfficerReason?: string }
  | { action: "membership_fees_withdraw"; proposalId: string; baseVersion: string; reason: string }
  | { action: "membership_fees_reject"; proposalId: string; baseVersion: string; reason: string };

export async function writeMembershipFees(tx: Prisma.TransactionClient, who: Officer, input: MembershipFeeAction) {
  if (!who.id) throw conflict("An authorized officer account is required.", 403);
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(7261,1402)`;
  const state = await membershipFeeState(tx, who);
  if (state.version !== input.baseVersion) throw conflict("Fees changed. Refresh before acting.");
  // Readable "name: fee" pairs show in the audit trail; the full record is kept beside them under "fees".
  const view = (tiers: MembershipFee[], executiveFee: number, business: BusinessFee[], rates: PromoRate[], bazaar: BazaarTerms, fees: object) => ({ ...feeSummary(tiers, executiveFee, business, rates, bazaar), fees });
  const before = view(state.tiers, state.executiveFee, state.business, state.rates, state.bazaar, { tiers: state.tiers, executiveFee: state.executiveFee, business: state.business, rates: state.rates, bazaar: state.bazaar, version: state.version });
  if (input.action === "membership_fees_propose") {
    if (input.reason.trim().length < 5) throw conflict("Write the reason (at least 5 characters).");
    if (!Number.isSafeInteger(input.executiveFee) || input.executiveFee <= 0) throw conflict("Enter the Executive Member contribution in whole rupees.");
    const plan = planMembershipFees(state.tiers, input.tiers);
    if (!plan.ok) throw conflict(plan.error, 400);
    const work = input.rates ? planPromoRates(state.rates, input.rates) : { ok: true as const, rates: state.rates };
    if (!work.ok) throw conflict(work.error, 400);
    const rates = work.rates, shops = input.business ? planBusinessFees(state.business, input.business, rates) : { ok: true as const, packages: state.business };
    if (!shops.ok) throw conflict(shops.error, 400);
    const business = shops.packages, bazaar = input.bazaar ? readBazaarTerms(input.bazaar) : state.bazaar, wrong = input.bazaar && bazaarProblem(input.bazaar);
    if (wrong) throw conflict(wrong, 400);
    if (JSON.stringify(plan.tiers) === JSON.stringify(state.tiers) && JSON.stringify(business) === JSON.stringify(state.business) && JSON.stringify(rates) === JSON.stringify(state.rates) && JSON.stringify(bazaar) === JSON.stringify(state.bazaar) && input.executiveFee === state.executiveFee) throw conflict("Nothing was changed.", 400);
    if (state.pending && [plan.tiers, business, rates, bazaar, input.executiveFee].every((x, i) => JSON.stringify(x) === JSON.stringify([state.pending!.tiers, state.pending!.business, state.pending!.rates, state.pending!.bazaar, state.pending!.executiveFee][i])) && !input.applyNow) throw conflict("This same change is already waiting for approval.", 400);
    const fees: Stored = { tiers: plan.tiers, executiveFee: input.executiveFee, business, rates, bazaar, baseVersion: state.version, reason: input.reason.trim(), assignedTo: input.assignedTo ?? null, actorRole: who.role };
    await writeFinanceAudit(tx, who, "membership_fees_proposed", before, { ...view(plan.tiers, input.executiveFee, business, rates, bazaar, fees), reason: fees.reason });
    return membershipFeeState(tx, who);
  }
  const p = state.pending;
  if (!p || p.id !== input.proposalId) throw conflict("Proposal changed or has already been reviewed.");
  if (input.action === "membership_fees_withdraw") {
    if (!p.own && who.role !== "super_admin") throw conflict("Only the officer who submitted this proposal, or a Super Admin, can withdraw it.", 403);
    await writeFinanceAudit(tx, who, "membership_fees_withdrawn", before, { ...before, fees: { proposalId: p.id }, reason: input.reason.trim() });
    return membershipFeeState(tx, who);
  }
  if (input.action === "membership_fees_reject") {
    if (p.own || !p.canApprove) throw conflict("A different Finance Secretary or Super Admin must review this proposal.", 403);
    await writeFinanceAudit(tx, who, "membership_fees_rejected", before, { ...before, fees: { proposalId: p.id }, reason: input.reason.trim() });
    return membershipFeeState(tx, who);
  }
  if (!p.canApprove || (p.own && !canSingleOfficerReview(who.id, who.role, who.id, input.singleOfficerReason))) throw conflict("A different Finance Secretary or Super Admin must approve this proposal.", 403);
  const saved = await tx.siteSettings.updateMany({ where: { id: "settings" }, data: { membershipTiers: p.tiers as any } });
  if (saved.count !== 1) throw conflict("Site settings were not found. Save Site Settings once, then approve again.");
  // Finance income heads take their amount from the approved fee, so nobody types it a second time.
  const heads = p.tiers.filter((t) => t.currency === "PKR" && t.amount && (t.active || isBaseType(t.type))).map((t) => ({ name: t.incomeHead, amount: t.amount!, notes: undefined as string | undefined }));
  heads.push({ name: EXECUTIVE_FEE_HEAD, amount: p.executiveFee, notes: undefined }, { name: BAZAAR_HEAD, amount: p.bazaar.amount, notes: undefined }, ...p.business.filter((b) => b.active || BUSINESS_HEADS.includes(b.incomeHead)).map((b) => ({ name: b.incomeHead, amount: b.amount, notes: b.benefits })));
  for (const head of heads) await tx.financeHead.upsert({
    where: { name_kind: { name: head.name, kind: "revenue" } }, update: { defaultAmount: head.amount, notes: head.notes, isActive: true },
    create: { name: head.name, kind: "revenue", defaultAmount: head.amount, notes: head.notes, displayOrder: 60, isActive: true },
  });
  await writeFinanceAudit(tx, who, "membership_fees_approved", before, {
    ...view(p.tiers, p.executiveFee, p.business, p.rates, p.bazaar, { tiers: p.tiers, executiveFee: p.executiveFee, business: p.business, rates: p.rates, bazaar: p.bazaar, proposalId: p.id, reviewMode: p.own ? "single_super_admin" : "independent", ...(p.own ? { singleOfficerReason: input.singleOfficerReason } : {}) }), reason: p.reason,
  });
  return membershipFeeState(tx, who);
}

/** Finance heads whose amount follows the approved fee and so cannot be typed directly in Finance. */
export async function isFeeHead(db: any, name: string): Promise<boolean> {
  return name === EXECUTIVE_FEE_HEAD || name.trim().toLowerCase() === BAZAAR_HEAD.toLowerCase() || (await currentBusinessFees(db)).some((b) => b.incomeHead.toLowerCase() === name.trim().toLowerCase()) || (await currentMembershipFees(db)).some((t) => t.currency === "PKR" && t.incomeHead.toLowerCase() === name.trim().toLowerCase());
}

/** Category for a member the office adds: an active approved one, by code or by name; null when it is not in the list. */
export async function officeCategory(db: any, value: unknown): Promise<string | null> {
  const typed = String(value || "ordinary").trim(), fees = await currentMembershipFees(db);
  const tier = findFee(fees, typed) || fees.find((t) => t.name.toLowerCase() === typed.toLowerCase());
  return tier?.active ? tier.type : null;
}
