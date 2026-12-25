// GOV-02/03/09 (owner decision, 25 December 2026): a file sent by an Anjuman member needs no approval; a file of anyone else
// waits until the office approves it. The Super Admin can change both answers in Admin, Matrimonial, Overview.
// The rule is kept in the append-only audit table, so every change has a name and a time.
import type { Prisma } from "@prisma/client";
export type ApprovalRule = { member: boolean; nonMember: boolean };
export const APPROVAL_DEFAULT: ApprovalRule = { member: false, nonMember: true };
export const APPROVAL_ACTION = "approval_rule_v1";
type Tx = Pick<Prisma.TransactionClient, "$queryRaw">;
export async function readApprovalRule(tx: Tx): Promise<ApprovalRule> {
  const [row] = (await tx.$queryRaw<any[]>`SELECT details FROM "MatrimonialAuditLog" WHERE action=${APPROVAL_ACTION} ORDER BY "createdAt" DESC,id DESC LIMIT 1`) || [], d = row?.details;
  return typeof d?.member === "boolean" && typeof d?.nonMember === "boolean" ? { member: d.member, nonMember: d.nonMember } : { ...APPROVAL_DEFAULT };
}
/** Written by the server only (profileData.noApproval). It is not a claim that anyone checked the CNIC. */
export type NoApproval = { kind: "member" | "non_member"; memberId: string | null; at: string };
export function noApprovalFor(rule: ApprovalRule, memberId: string | null | undefined, at = new Date().toISOString()): NoApproval | null {
  return (memberId ? rule.member : rule.nonMember) ? null : { kind: memberId ? "member" : "non_member", memberId: memberId || null, at };
}
export const openedWithoutApproval = (p: any): boolean => ["member", "non_member"].includes(p?.profileData?.noApproval?.kind);
/** What the office compared with the CNIC. When it changes, an earlier "CNIC checked" no longer counts. */
export const sameIdentity = (a: any, b: any): boolean => ["name", "age", "gender", "photoUrl"].every((k) => String(a?.[k] ?? "") === String(b?.[k] ?? "")) &&
  ["cnicFrontUrl", "cnicBackUrl"].every((k) => String(a?.profileData?.[k] ?? "") === String(b?.profileData?.[k] ?? ""));
