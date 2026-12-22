import { apiClient } from "./apiClient";

export type ServiceStatus = "pending" | "approved" | "rejected";
export interface ServiceForm { title: string; category: string; city: string; area: string; description: string; phone: string; whatsapp: string; memberOffer: string }
export interface PublicService extends ServiceForm { id: string; memberName: string }
export interface OwnService extends ServiceForm { id: string; status: ServiceStatus; reviewNote?: string | null; updatedAt: string }
export interface AdminService extends OwnService { memberName: string; memberNo: string; createdAt: string }

export const serviceCategories = [
  "Doctor / Healthcare", "Lawyer / Legal", "Teacher / Tuition", "Accounts and Tax", "Engineer / Architect", "Construction and Repairs",
  "Electrician / Plumber", "Computer and Mobile", "Transport and Travel", "Events and Catering", "Agriculture and Livestock", "Beauty and Tailoring", "Other",
];
export const serviceStatusLabel: Record<ServiceStatus, { text: string; bg: string; color: string }> = {
  pending: { text: "Waiting for office review", bg: "#fef9c3", color: "#854d0e" },
  approved: { text: "Shown in the directory", bg: "#dcfce7", color: "#15803d" },
  rejected: { text: "Not approved", bg: "#fee2e2", color: "#b91c1c" },
};
/** wa.me needs digits only with the country code; Pakistani local numbers get 92. */
export function whatsappLink(value: string) {
  let digits = String(value || "").replace(/\D/g, "").replace(/^00/, "");
  if (/^03\d{9}$/.test(digits)) digits = "92" + digits.slice(1);
  return digits.length >= 10 ? `https://wa.me/${digits}` : null;
}

export const fetchPublicServices = async () => (await apiClient<{ listings: PublicService[] }>("/service-listings/published")).listings || [];
export const fetchMyServices = () => apiClient<{ canSubmit: boolean; listings: OwnService[] }>("/service-listings/mine", { cache: "no-store" });
export const saveService = (form: ServiceForm, id?: string) => apiClient<{ id: string; status: ServiceStatus }>(id ? `/service-listings/${id}` : "/service-listings", { method: id ? "PUT" : "POST", body: JSON.stringify({ ...form, contactConsent: true }) });
export const removeService = (id: string) => apiClient<{ removed: boolean }>(`/service-listings/${id}`, { method: "DELETE" });
export const fetchAdminServices = async () => (await apiClient<{ listings: AdminService[] }>("/service-listings/admin", { cache: "no-store" })).listings || [];
export const reviewService = (id: string, status: "approved" | "rejected", note = "") => apiClient(`/service-listings/${id}/status`, { method: "PATCH", body: JSON.stringify({ status, note }) });
