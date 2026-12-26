import { apiClient } from "./apiClient";

export const changeFieldLabels = {
  photoUrl: "Passport size photo", cnicFrontUrl: "CNIC front", cnicBackUrl: "CNIC back", fullName: "Full name", fatherName: "Father's name", cnic: "CNIC number", dob: "Date of birth",
} as const;
export type ChangeField = keyof typeof changeFieldLabels;
export const isDocumentField = (field: ChangeField) => field.endsWith("Url");
export interface OwnChange { id: string; field: ChangeField; newValue: string; reason: string; status: "pending" | "approved" | "rejected" | "withdrawn"; reviewNote?: string | null; createdAt: string }
export interface AdminChange { id: string; memberId: string; field: ChangeField; oldValue: string; newValue: string; reason: string; createdAt: string; fullName: string; memberNo: string }

export const fetchMyChanges = async () => (await apiClient<{ requests: OwnChange[] }>("/member-changes/mine", { cache: "no-store" })).requests || [];
export const sendChange = (field: ChangeField, newValue: string, reason: string) => apiClient("/member-changes", { method: "POST", body: JSON.stringify({ field, newValue, reason }) });
export const withdrawChange = (id: string) => apiClient(`/member-changes/${id}`, { method: "DELETE" });
export const fetchAdminChanges = async () => (await apiClient<{ requests: AdminChange[] }>("/member-changes/admin", { cache: "no-store" })).requests || [];
export const reviewChange = (id: string, decision: "approved" | "rejected", note = "") => apiClient(`/member-changes/${id}/review`, { method: "PATCH", body: JSON.stringify({ decision, note }) });
