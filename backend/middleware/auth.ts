import prisma from "../lib/prisma";
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { officeSessionValid } from "../lib/officeAccess";
import type { Access } from "../lib/officeAreas";

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured");
  return secret;
}

// GOV-03/09: a signed token must not outlive its administrative grant.
export async function hasCurrentRole(user: { id?: string; role?: string }) {
  if (!user.id || !user.role) return false;
  if (["applicant", "member"].includes(user.role)) return true;
  const account = await prisma.admin.findUnique({ where: { id: user.id }, select: { role: true } });
  // Also false after the account was switched off or signed out everywhere.
  return Boolean(account && account.role === user.role) && officeSessionValid(user);
}

function requireRoles(allowedRoles: string[], errorMessage: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }

    try {
      const decoded = jwt.verify(token, getJwtSecret()) as any;
      if (!allowedRoles.includes(String(decoded.role || "")) || !(await hasCurrentRole(decoded))) {
        res.status(403).json({ error: errorMessage });
        return;
      }
      (req as any).user = decoded;
      next();
    } catch {
      res.status(401).json({ error: "Invalid or expired token" });
    }
  };
}

// GOV-03/09: this is the existing fixed role policy; the authority chart reports
// the very same role lists consumed by the server guards, not invented UI permissions.
export const ADMIN_ROLE_OPTIONS = ["super_admin", "admin", "content_manager", "welfare_manager", "matrimonial_manager", "finance_secretary", "assistant_finance_secretary"] as const;
const ROLE_GATES = {
  admin: ["admin", "super_admin"],
  content: ["admin", "super_admin", "content_manager"],
  welfare: ["admin", "super_admin", "welfare_manager"],
  matrimonial: ["admin", "super_admin", "welfare_manager", "matrimonial_manager"],
  superAdmin: ["super_admin"],
  finance: ["admin", "super_admin", "finance_secretary", "assistant_finance_secretary"],
};
export const requireAdmin = requireRoles(ROLE_GATES.admin, "Admin access required");
export const requireContentAdmin = requireRoles(ROLE_GATES.content, "Content manager access required");
export const requireWelfareAdmin = requireRoles(ROLE_GATES.welfare, "Welfare manager access required");
export const requireMatrimonialAdmin = requireRoles(ROLE_GATES.matrimonial, "Matrimonial manager access required");
export const requireSuperAdmin = requireRoles(ROLE_GATES.superAdmin, "Super Admin access required");
export const requireFinanceAdmin = requireRoles(ROLE_GATES.finance, "Finance access required");

export function adminAuthorityOverview() {
  const row = (action: string, gate: keyof typeof ROLE_GATES, conditions: string) =>
    ({ action, roles: [...ROLE_GATES[gate]], conditions });
  return {
    roles: [...ADMIN_ROLE_OPTIONS],
    rows: [
      row("Membership approval / correction; saved forms and business review", "welfare", "Additional record, payment and privacy checks apply."),
      row("Confirm evidenced historical Pending membership payment", "admin", "No online conflict or new ledger receipt."),
      row("Correct orphan Submitted historical membership payment", "superAdmin", "Individual review, actual historic payment, database migration and audit required."),
      row("Member archive / restore, historical batch and audit", "superAdmin", "Reversible archive only; batch remains Pending-only."),
      row("Content / media create, edit and remove", "content", "Module validation applies."),
      row("Matrimonial case review and office processing", "matrimonial", "Identity, consent, fee and case policies apply."),
      row("Finance records and payment review", "finance", "Finance evidence and segregation controls still apply."),
      row("Finance void / restore and protected correction", "superAdmin", "Preserve receipts and immutable history."),
      row("Governance, leadership, office messages and overseas administration", "admin", "Organizational designations are not account grants."),
      row("Manage admin accounts and access roles", "superAdmin", "Last Super Admin cannot be demoted."),
    ],
  };
}

// Any signed-in applicant/member token. Ownership checks remain the
// responsibility of the route that consumes this middleware.
export const requireMember = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const decoded = jwt.verify(authHeader.slice(7).trim(), getJwtSecret()) as any;
    if (!(await hasCurrentRole(decoded))) return void res.status(403).json({ error: "Access denied" });
    (req as any).user = decoded;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
};

/** The signed-in officer with the limits of the account, or null. */
export async function currentOfficer(req: Request): Promise<{ id: string; role: string; access?: Access | null } | null> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  let decoded: any;
  try { decoded = jwt.verify(header.slice(7).trim(), getJwtSecret()); } catch { return null; }
  return (ADMIN_ROLE_OPTIONS as readonly string[]).includes(decoded?.role) && (await hasCurrentRole(decoded)) ? decoded : null;
}
/** True for a signed-in officer on a public route, so the office can look at a closed part of the website. */
export const signedInOffice = async (req: Request): Promise<boolean> => Boolean(await currentOfficer(req));

/** The signed-in account on a public route, or null. A missing or expired session is not an error there. */
export async function signedInMember(req: Request): Promise<{ id: string; role: string } | null> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  try {
    const decoded = jwt.verify(header.slice(7).trim(), getJwtSecret()) as any;
    return decoded?.id && !(ADMIN_ROLE_OPTIONS as readonly string[]).includes(decoded.role) && (await hasCurrentRole(decoded)) ? { id: String(decoded.id), role: String(decoded.role) } : null;
  } catch { return null; }
}
