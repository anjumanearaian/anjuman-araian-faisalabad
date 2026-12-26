import { useEffect, useState, useSyncExternalStore } from "react";
import { readBusinessFees, readPromoRates, type BusinessFee, type PromoRate } from "../../../backend/lib/membershipFees";
import type { Coupon, CouponState, PublicOffer } from "../../../backend/lib/businessExtras";
import type { PublicItem } from "../../../backend/lib/shopTypes";
import { fetchSiteSettings, getSiteSettings, subscribeSiteSettings } from "./settingsStore";
export type BusinessStatus = "pending" | "approved" | "rejected" | "archived";
export type PaymentStatus = "pending" | "submitted" | "received" | "verified" | "rejected" | "not_required";
export type SponsorshipPackage = string;

export interface Business {
  id: string;
  businessName: string;
  ownerName: string;
  category: string;
  city: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  socialLinks: string;
  logoUrl: string;
  /** Small round mark without the long name; optional. */ iconUrl?: string | null;
  description: string;
  productsServices: string;
  discountOffer: string;
  sponsorshipPackage: SponsorshipPackage;
  paymentProofUrl: string;
  additionalPhotos?: string[];
  status: BusinessStatus;
  paymentStatus: PaymentStatus;
  /** Part of the public address of its page. */ slug?: string;
  establishedYear?: number | null;
  history?: string;
  createdAt: string;
  updatedAt: string;
  adminNote?: string;
  /** The last time the owner changed the listing. */ ownerChangedAt?: string | null;
}

export interface BusinessAuditRow {
  id: string;
  businessId: string;
  action: string;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  beforeData?: Record<string, any> | null;
  afterData?: Record<string, any> | null;
  createdAt: string;
}

import { apiClient } from "./apiClient";
import { DEFAULT_CATEGORIES } from "../../../backend/lib/businessCategories";

/** The list the office keeps in Admin, Business Directory. The built-in list shows until it arrives. */
export const businessCategories = [...DEFAULT_CATEGORIES, "Other"];
let categoryLoad: Promise<string[]> | null = null;
export function useBusinessCategories() {
  const [list, setList] = useState(businessCategories);
  useEffect(() => {
    let live = true;
    categoryLoad ||= apiClient<{ categories: string[] }>("/businesses/categories").then((r) => [...r.categories, "Other"]).catch(() => { categoryLoad = null; return businessCategories; });
    void categoryLoad.then((r) => { if (live) setList(r); });
    return () => { live = false; };
  }, []);
  return list;
}
export const forgetCategories = () => { categoryLoad = null; };

type PackageView = Record<SponsorshipPackage, BusinessFee>;
const packageView = (list: BusinessFee[]): PackageView => Object.fromEntries(list.map((p) => [p.key, p]));
/** Listing packages with the approved yearly fee (GOV-04); the same record Finance uses. */
export const sponsorshipPackages = () => packageView(getSiteSettings().businessPackages || readBusinessFees());
/** The same list for a screen; it updates by itself when an approved fee arrives. */
export function useSponsorshipPackages() {
  const settings = useSyncExternalStore(subscribeSiteSettings, getSiteSettings, getSiteSettings);
  useEffect(() => { void fetchSiteSettings(); }, []);
  return packageView(settings.businessPackages || readBusinessFees());
}

/** The promotion rate card, from the same approved record. */
export function usePromoRates(): PromoRate[] {
  const settings = useSyncExternalStore(subscribeSiteSettings, getSiteSettings, getSiteSettings);
  return settings.promoRates || readPromoRates();
}

export const businessStatusColors: Record<BusinessStatus, { bg: string; text: string; label: string }> = {
  pending:  { bg: "#fef9c3", text: "#854d0e", label: "Pending Review" },
  approved: { bg: "#dcfce7", text: "#15803d", label: "Approved" },
  rejected: { bg: "#fee2e2", text: "#b91c1c", label: "Rejected" },
  archived: { bg: "#e5e7eb", text: "#374151", label: "Archived" }
};

export const paymentStatusColors: Record<PaymentStatus, { bg: string; text: string; label: string }> = {
  pending:  { bg: "#fef9c3", text: "#854d0e", label: "Pending Receipt" },
  submitted: { bg: "#fff7ed", text: "#9a3412", label: "Receipt Submitted" },
  received: { bg: "#dbeafe", text: "#1e40af", label: "Received / Admin Checked" },
  verified: { bg: "#dcfce7", text: "#15803d", label: "Finance Verified" },
  rejected: { bg: "#fee2e2", text: "#b91c1c", label: "Payment Rejected" },
  not_required: { bg: "#dcfce7", text: "#15803d", label: "Free, no payment" }
};

function cleanOptionalFields<T extends Record<string, any>>(data: T): T {
  const copy: Record<string, any> = { ...data };
  for (const key of ["logoUrl", "iconUrl", "paymentProofUrl", "paymentSenderName", "paymentMethod", "paymentReference", "website", "email", "whatsapp", "socialLinks"]) {
    if (typeof copy[key] === "string" && !copy[key].trim()) {
      if (key === "website" || key === "email" || key === "whatsapp" || key === "socialLinks") copy[key] = "";
      else delete copy[key];
    }
  }
  return copy as T;
}

export async function fetchAllBusinesses(page: number = 1, limit: number = 10, includePending: boolean = false) {
  const endpoint = includePending ? `/businesses?page=${page}&limit=${limit}` : `/businesses/published?page=${page}&limit=${limit}`;
  const res = (await apiClient(endpoint)) as any;
  return { data: res.businesses as Business[], total: res.pagination.total, totalPages: res.pagination.totalPages };
}

/** All businesses for the office, page by page. */
export async function fetchEveryBusiness() {
  const first = await fetchAllBusinesses(1, 100, true), rest: Business[] = [];
  for (let page = 2; page <= Math.min(first.totalPages, 100); page++) rest.push(...(await fetchAllBusinesses(page, 100, true)).data);
  return { ...first, data: [...new Map([...first.data, ...rest].map((b) => [b.id, b])).values()] };
}

export async function createBusiness(data: Omit<Business, "id" | "createdAt" | "updatedAt" | "status" | "paymentStatus"> & {
  paymentSenderName?: string;
  paymentMethod?: string;
  paymentReference?: string;
}) {
  return apiClient<Business>("/businesses/submit", {
    method: "POST",
    body: JSON.stringify(cleanOptionalFields(data as any)),
  });
}

export async function createBusinessAdmin(data: Partial<Business> & Pick<Business, "businessName" | "ownerName" | "category" | "city" | "address" | "phone"> & {
  paymentSenderName?: string;
  paymentMethod?: string;
  paymentReference?: string;
}) {
  return apiClient<Business>("/businesses/admin", {
    method: "POST",
    body: JSON.stringify(cleanOptionalFields(data as any)),
  });
}

export async function updateBusinessStatus(id: string, status: BusinessStatus, paymentStatus?: PaymentStatus, adminNote?: string) {
  return apiClient<Business>(`/businesses/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, paymentStatus, adminNote }),
  });
}

export async function updateBusiness(id: string, partial: Partial<Business> & {
  paymentSenderName?: string;
  paymentMethod?: string;
  paymentReference?: string;
}) {
  return apiClient<Business>(`/businesses/${id}`, {
    method: "PUT",
    body: JSON.stringify(cleanOptionalFields(partial as any)),
  });
}

export async function fetchBusinessAudit(id: string) {
  return apiClient<BusinessAuditRow[]>(`/businesses/${id}/audit`);
}

/** Takes a business off the website and the bazaar, or brings it back. No record is deleted. */
export const archiveBusiness = (id: string, archive: boolean, reason = "") => apiClient<Business>(`/businesses/${encodeURIComponent(id)}/archive`, { method: "PATCH", body: JSON.stringify({ archive, reason }) });

export async function deleteBusiness(id: string) {
  return apiClient(`/businesses/${id}`, {
    method: "DELETE",
  });
}

export type CouponInput = Omit<Coupon, "id" | "code" | "opens">;
export const fetchBusinessProfile = (slug: string) => apiClient<{ business: Business; offers: PublicOffer[]; items: PublicItem[] }>(`/businesses/profile/${encodeURIComponent(slug)}`);
export const fetchOffers = () => apiClient<{ offers: PublicOffer[] }>("/businesses/offers");
export const fetchOffer = (code: string) => apiClient<{ offer: PublicOffer }>(`/businesses/offer/${encodeURIComponent(code)}`, { cache: "no-store" });
export const fetchCoupons = (id: string) => apiClient<{ ready: boolean; allowed: boolean; approved: boolean; coupons: Array<Coupon & { state: CouponState }> }>(`/businesses/${id}/coupons`, { cache: "no-store" });
export const deleteCoupon = (id: string, couponId: string) => apiClient(`/businesses/${id}/coupons/${couponId}`, { method: "DELETE" });
export const saveCoupon = (id: string, { id: couponId, ...body }: CouponInput & { id?: string }) => apiClient<Coupon>(`/businesses/${id}/coupons${couponId ? `/${couponId}` : ""}`, { method: couponId ? "PUT" : "POST", body: JSON.stringify(body) });
