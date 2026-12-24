import { apiClient } from "./apiClient";
import type { Access } from "../../../backend/lib/officeAreas";
import type { AdminRole } from "../context/AdminContext";

export type OfficeAccount = { id: string; username: string; role: AdminRole; createdAt: string; name: string; access: Access | null; active: boolean };
type Shown = Pick<OfficeAccount, "username" | "role" | "name" | "access" | "active">;
export type AccountChange = { accountId: string; action: string; actorName: string; createdAt: string; before: Shown | null; after: Shown | null };
export type Rights = { name: string; role: AdminRole; access: Access | null };
const send = <T,>(path: string, method: string, body: unknown = {}) => apiClient<T>("/office-accounts" + path, { method, body: JSON.stringify(body) });
export const fetchOfficeAccounts = () => apiClient<{ me: string; accounts: OfficeAccount[]; history: AccountChange[] }>("/office-accounts", { cache: "no-store" });
export const createOfficeAccount = (v: Rights & { username: string; password: string }) => send<OfficeAccount>("", "POST", v);
export const saveOfficeAccount = (id: string, v: Rights & { active: boolean }) => send<OfficeAccount>(`/${id}`, "PUT", v);
export const newOfficePassword = (id: string, password: string) => send(`/${id}/password`, "POST", { password });
export const signOutOffice = (id: string) => send(`/${id}/sign-out`, "POST");
