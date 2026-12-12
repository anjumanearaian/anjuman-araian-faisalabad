import prisma from "../lib/prisma";
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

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
  return account?.role === user.role;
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

export const requireAdmin = requireRoles(["admin", "super_admin"], "Admin access required");
export const requireContentAdmin = requireRoles(["admin", "super_admin", "content_manager"], "Content manager access required");
export const requireWelfareAdmin = requireRoles(["admin", "super_admin", "welfare_manager"], "Welfare manager access required");
export const requireMatrimonialAdmin = requireRoles(["admin", "super_admin", "welfare_manager", "matrimonial_manager"], "Matrimonial manager access required");
export const requireSuperAdmin = requireRoles(["super_admin"], "Super Admin access required");
export const requireFinanceAdmin = requireRoles(["admin", "super_admin", "finance_secretary", "assistant_finance_secretary"], "Finance access required");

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
