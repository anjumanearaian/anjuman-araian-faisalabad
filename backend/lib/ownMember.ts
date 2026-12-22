import { Request } from "express";
import prisma from "./prisma";

export type OwnMember = { id: string; fullName: string; memberNo: string; status: string; email: string };
/** The signed-in person's own, unarchived member record; null for administrators and unlinked accounts. */
export async function ownMember(req: Request): Promise<OwnMember | null> {
  const user = (req as any).user || {};
  if (!["member", "applicant"].includes(String(user.role))) return null;
  const rows: OwnMember[] = user.role === "member"
    ? await prisma.$queryRaw`SELECT id, "fullName", "memberNo", status, email FROM "Member" WHERE id = ${String(user.id)} AND NOT COALESCE("isArchived", false)`
    : await prisma.$queryRaw`SELECT id, "fullName", "memberNo", status, email FROM "Member" WHERE "authUserId" = ${String(user.id)} AND NOT COALESCE("isArchived", false) LIMIT 1`;
  return rows[0] || null;
}
