// GOV-01/09: the saved rights of one office account, and the gate in front of every address.
import type { NextFunction, Request, Response } from "express";
import prisma from "./prisma";
import { addressOf, can, cleanAccess, decides, editedRecord, officeDecision, powerFor, REFUSED, type Access } from "./officeAreas";

export type OfficeRow = { access: unknown; active: boolean; signedOutAt: Date | null; name: string };
export async function officeRow(id: string): Promise<OfficeRow | null> {
  const [row]: OfficeRow[] = await prisma.$queryRaw`SELECT access, active, "signedOutAt", name FROM "OfficeAccess" WHERE "adminId" = ${id}`;
  return row || null;
}
/** False when the account is switched off or this sign-in was ended. Puts the limits of the account on the user. */
export async function officeSessionValid(user: { id?: string; role?: string; iat?: number; access?: Access | null }): Promise<boolean> {
  const row = await officeRow(String(user.id));
  if (row?.active === false) return false;
  if (row?.signedOutAt && Number(user.iat || 0) < Math.floor(new Date(row.signedOutAt).getTime() / 1000)) return false;
  // Limits belong to the role "admin" only. Every other role has its own fixed rights, and a Super Admin is never limited.
  user.access = user.role === "admin" && row?.access ? cleanAccess(row.access) : null;
  return true;
}
/** An ordinary form may carry a decision (for example a new status); then the power to approve is needed too. */
async function decision(access: Access, method: string, path: string, body: any): Promise<ReturnType<typeof officeDecision>> {
  const first = officeDecision(access, method, path, body), p = addressOf(path), area = ({ members: "members", matrimonial: "matrimonial", businesses: "business" } as const)[p.split("/")[0] as "members"];
  if (first !== "yes" || !area || can(access, area, "approve") || powerFor(method, p, body) !== "edit") return first;
  const rec = editedRecord(method, p);
  if (rec) {
    const [row]: any[] = rec.table === "Member" ? await prisma.$queryRaw`SELECT to_jsonb(t) AS r FROM "Member" t WHERE id = ${rec.id}` : rec.table === "Business" ? await prisma.$queryRaw`SELECT to_jsonb(t) AS r FROM "Business" t WHERE id = ${rec.id}` : await prisma.$queryRaw`SELECT to_jsonb(t) AS r FROM "Matrimonial" t WHERE id = ${rec.id}`;
    return row && decides(body, row.r) ? "see_only" : "yes";
  }
  return decides(body, null) ? "see_only" : "yes";
}
/** For the few handlers that run before the website server. Null means allowed. */
export async function officeRefusal(user: { access?: Access | null }, method: string, path: string, body?: any): Promise<string | null> {
  if (!user.access) return null;
  const d = await decision(user.access, method, path, body);
  return d === "yes" ? null : d === "see_only" ? REFUSED.see_only : REFUSED.no;
}
export function officeGate(readOfficer: (req: Request) => Promise<any | null>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.headers.authorization) return next();
      const user = await readOfficer(req);
      if (!user?.access) return next();
      const d = await decision(user.access, req.method, req.path, req.body);
      if (d === "yes") return next();
      if (d === "visitor") { delete req.headers.authorization; return next(); }
      res.set("Cache-Control", "private, no-store").status(403).json({ error: REFUSED[d], limited: true });
    } catch (error) { next(error); }
  };
}
