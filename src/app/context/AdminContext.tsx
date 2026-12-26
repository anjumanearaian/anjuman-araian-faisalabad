import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { can as allowed, type Access, type AreaKey, type Power } from "../../../backend/lib/officeAreas";

export type AdminRole = "admin" | "super_admin" | "content_manager" | "welfare_manager" | "matrimonial_manager" | "finance_secretary" | "assistant_finance_secretary";

interface AdminContextType {
  isAdmin: boolean;
  role: AdminRole | null;
  /** Null: everything the role allows. Otherwise only the chosen parts. */ access: Access | null;
  /** For the menu and the pages. The server checks every request again. */ can: (area: AreaKey, power?: Power | "work") => boolean;
  /** Null when it worked, otherwise what to tell the officer. */ login: (email: string, password: string) => Promise<string | null>;
  loginWithGoogle: (credential: string) => Promise<string | null>;
  logout: () => void;
}

const AdminContext = createContext<AdminContextType>({
  isAdmin: false,
  role: null,
  access: null,
  can: () => false,
  login: async () => "Not ready",
  loginWithGoogle: async () => "Not ready",
  logout: () => {},
});

const ADMIN_ROLES: AdminRole[] = ["admin", "super_admin", "content_manager", "welfare_manager", "matrimonial_manager", "finance_secretary", "assistant_finance_secretary"];

function clearStoredAdminSession() {
  sessionStorage.removeItem("araian_admin_role");
  sessionStorage.removeItem("araian_admin_token");
  sessionStorage.removeItem("araian_admin_access");
  sessionStorage.removeItem("araian_admin_business_draft");
  sessionStorage.removeItem("araian_admin_matrimonial_draft");
}

function decodeJwtPayload(token: string): any | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

function restoreAdminRole(): AdminRole | null {
  if (typeof window === "undefined") return null;
  const token = sessionStorage.getItem("araian_admin_token");
  const saved = sessionStorage.getItem("araian_admin_role") as AdminRole | null;
  if (!token || !saved || !ADMIN_ROLES.includes(saved)) {
    clearStoredAdminSession();
    return null;
  }

  const payload = decodeJwtPayload(token);
  const expiresAt = Number(payload?.exp || 0) * 1000;
  if (!payload || !expiresAt || expiresAt <= Date.now() || !ADMIN_ROLES.includes(String(payload.role || "") as AdminRole)) {
    clearStoredAdminSession();
    return null;
  }
  return saved;
}

function savedAccess(): Access | null { try { return JSON.parse(sessionStorage.getItem("araian_admin_access") || "null"); } catch { return null; } }
/** The fixed parts of the other roles, the same as the server gates. */
const ROLE_AREAS: Partial<Record<AdminRole, AreaKey[]>> = {
  content_manager: ["content"], welfare_manager: ["members", "matrimonial", "business", "bazaar"], matrimonial_manager: ["matrimonial"],
  finance_secretary: ["finance"], assistant_finance_secretary: ["finance"],
};

export function AdminProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<AdminRole | null>(() => restoreAdminRole());
  const [access, setAccess] = useState<Access | null>(savedAccess);
  const isAdmin = !!role;
  const can = useCallback((area: AreaKey, power?: Power | "work") => Boolean(role) && (ROLE_AREAS[role!] ? ROLE_AREAS[role!]!.includes(area) : allowed(access, area, power)), [role, access]);

  // A change of rights, a switched-off account or an ended sign-in shows on the next page load or when the officer comes back to the window.
  useEffect(() => {
    if (!role) return;
    let live = true;
    const check = async () => {
      const token = sessionStorage.getItem("araian_admin_token");
      try {
        const res = await fetch("/api/__proxy__office-accounts__me", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        if (!live || token !== sessionStorage.getItem("araian_admin_token")) return;
        if (res.status === 401) { clearStoredAdminSession(); setAccess(null); return setRole(null); }
        if (!res.ok) return;
        const next = ((await res.json()).access || null) as Access | null;
        sessionStorage.setItem("araian_admin_access", JSON.stringify(next));
        if (live) setAccess((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      } catch { /* No connection now: the server still checks every request. */ }
    };
    void check(); window.addEventListener("focus", check);
    return () => { live = false; window.removeEventListener("focus", check); };
  }, [role]);

  useEffect(() => {
    const expire = () => {
      clearStoredAdminSession();
      setRole(null);
    };
    window.addEventListener("araian-admin-session-expired", expire);
    return () => window.removeEventListener("araian-admin-session-expired", expire);
  }, []);

  const login = (email: string, password: string) => signIn("/api/auth/admin/login", { username: email.trim().toLowerCase(), password });
  const loginWithGoogle = (credential: string) => signIn("/api/__proxy__auth__admin__google", { credential });
  const signIn = async (address: string, body: Record<string, string>) => {
    try {
      const res = await fetch(address, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.ok) {
        const data = await res.json();
        const nextRole = String(data?.user?.role || "") as AdminRole;
        if (!data?.token || !ADMIN_ROLES.includes(nextRole)) {
          clearStoredAdminSession();
          return "Could not sign in. Please try again.";
        }
        // The parts are asked for before the first page, so a limited officer never sees a closed door flash open.
        const rights = await fetch("/api/__proxy__office-accounts__me", { headers: { Authorization: `Bearer ${data.token}` }, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        sessionStorage.setItem("araian_admin_access", JSON.stringify(rights?.access || null)); setAccess(rights?.access || null);
        sessionStorage.setItem("araian_admin_token", data.token);
        sessionStorage.setItem("araian_admin_role", nextRole);
        setRole(nextRole);
        return null;
      }
      if (res.status === 403 || res.status === 429 || "credential" in body) return (await res.json().catch(() => null))?.error || "Could not sign in. Please try again.";
    } catch (e) {
      console.error("Backend login failed:", e);
    }

    return "Wrong email or password. Please try again.";
  };

  const logout = () => {
    setRole(null); setAccess(null);
    clearStoredAdminSession();
  };

  return <AdminContext.Provider value={{ isAdmin, role, access, can, login, loginWithGoogle, logout }}>{children}</AdminContext.Provider>;
}

export const useAdmin = () => useContext(AdminContext);
