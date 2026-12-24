import { apiClient } from "./apiClient";
import type { BazaarTerms, PromoRate } from "../../../backend/lib/membershipFees";
import type { ItemInput, OwnItem, PublicItem, SellerDetails, SellerView, ShopAccount, ShownItem } from "../../../backend/lib/shopTypes";

export type AccountRow = Omit<ShopAccount, "items" | "promotions" | "messages"> & { waiting: number; opens: number; contacts: number; daysLeft: number | null };
/** "mine" for the owner, "admin" for the office; both use the same screens. */
export type ShopSide = "mine" | "admin";
const send = <T,>(path: string, method: string, body?: unknown) => apiClient<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

export const fetchShopFront = () => apiClient<{ items: PublicItem[]; rates: PromoRate[]; bazaar: BazaarTerms }>("/shop/front");
export const fetchItem = (slug: string) => apiClient<{ item: ShownItem; more: PublicItem[] }>(`/shop/item/${encodeURIComponent(slug)}`, { cache: "no-store" });
export const countContact = (slug: string) => void send(`/shop/item/${encodeURIComponent(slug)}/contact`, "POST", {}).catch(() => {});

/** One press on Call, WhatsApp or Website of a company. Only a daily total is kept. */
export const countPress = (slug: string | undefined, kind: "call" | "whatsapp" | "website") => { if (slug) void send(`/shop/contact/${encodeURIComponent(slug)}`, "POST", { kind }).catch(() => {}); };

export const messageSeller = (slug: string, v: { name: string; phone: string; message: string; extra: string }) => send(`/shop/item/${encodeURIComponent(slug)}/message`, "POST", v);

export const fetchSeller = () => apiClient<SellerView>("/shop/seller", { cache: "no-store" });
export const saveSeller = (v: SellerDetails) => send<SellerView>("/shop/seller", "PUT", v);
export const paySeller = (v: { proofUrl: string; method: string; sender: string; reference: string }) => send<SellerView>("/shop/seller/payment", "POST", v);
export type SellerRow = { id: string; name: string; phone: string; city: string; blocked: boolean; endsOn: string | null; memberNo: string | null; member: boolean; items: number; paying: boolean };
export const closeSeller = (id: string, blocked: boolean) => send(`/shop/admin/sellers/${id}`, "PATCH", { blocked });
export const fetchMyShops = async () => (await apiClient<{ businesses: ShopAccount[] }>("/shop/mine", { cache: "no-store" })).businesses;
export const saveItem = (side: ShopSide, businessId: string, v: ItemInput, id?: string) => send<OwnItem>(id ? `/shop/${side}/items/${id}` : side === "mine" ? `/shop/mine/${businessId}/items` : `/shop/admin/business/${businessId}/items`, id ? "PUT" : "POST", v);
export const quickItem = (side: ShopSide, id: string, v: { price?: number | null; sold?: boolean; again?: true }) => send<OwnItem>(`/shop/${side}/items/${id}`, "PATCH", v);
export const removeItem = (side: ShopSide, id: string) => send(`/shop/${side}/items/${id}`, "DELETE");

export const fetchShopOffice = () => apiClient<{ ready: boolean; waiting: Array<OwnItem & { businessName: string }>; accounts: AccountRow[]; sellers: SellerRow[] }>("/shop/admin", { cache: "no-store" });
export const fetchShopAccount = (id: string) => apiClient<{ account: ShopAccount; owner: string; ownerName: string; rates: PromoRate[] }>(`/shop/admin/business/${id}`, { cache: "no-store" });
export const saveShopAccount = (id: string, v: { owner: string; startsOn: string | null; endsOn: string | null }) => send(`/shop/admin/business/${id}/account`, "PUT", v);
export const reviewItem = (id: string, status: "approved" | "rejected", note = "") => send(`/shop/admin/items/${id}/status`, "PATCH", { status, note });
export const addPromotion = (id: string, v: { kind: string; title: string; link: string; doneOn: string }) => send(`/shop/admin/business/${id}/promotions`, "POST", v);
export const removePromotion = (id: string) => send(`/shop/admin/promotions/${id}`, "DELETE");
