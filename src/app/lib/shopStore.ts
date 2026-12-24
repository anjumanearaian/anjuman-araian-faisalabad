import { apiClient } from "./apiClient";
import type { PromoRate } from "../../../backend/lib/membershipFees";
import type { ItemInput, ItemPage, OwnItem, PublicItem, ShopAccount } from "../../../backend/lib/shopTypes";

export type AccountRow = Omit<ShopAccount, "items" | "promotions"> & { waiting: number; opens: number; contacts: number; daysLeft: number | null };
/** "mine" for the owner, "admin" for the office; both use the same screens. */
export type ShopSide = "mine" | "admin";
const send = <T,>(path: string, method: string, body?: unknown) => apiClient<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

export const fetchShopFront = () => apiClient<{ items: PublicItem[]; rates: PromoRate[] }>("/shop/front");
export const fetchItem = (slug: string) => apiClient<{ item: ItemPage; more: PublicItem[] }>(`/shop/item/${encodeURIComponent(slug)}`, { cache: "no-store" });
export const countContact = (slug: string) => void send(`/shop/item/${encodeURIComponent(slug)}/contact`, "POST", {}).catch(() => {});

/** One press on Call, WhatsApp or Website of a company. Only a daily total is kept. */
export const countPress = (slug: string | undefined, kind: "call" | "whatsapp" | "website") => { if (slug) void send(`/shop/contact/${encodeURIComponent(slug)}`, "POST", { kind }).catch(() => {}); };

export const fetchMyShops = async () => (await apiClient<{ businesses: ShopAccount[] }>("/shop/mine", { cache: "no-store" })).businesses;
export const saveItem = (side: ShopSide, businessId: string, v: ItemInput, id?: string) => send<OwnItem>(id ? `/shop/${side}/items/${id}` : side === "mine" ? `/shop/mine/${businessId}/items` : `/shop/admin/business/${businessId}/items`, id ? "PUT" : "POST", v);
export const quickItem = (side: ShopSide, id: string, v: { price?: number | null; sold?: boolean }) => send<OwnItem>(`/shop/${side}/items/${id}`, "PATCH", v);
export const removeItem = (side: ShopSide, id: string) => send(`/shop/${side}/items/${id}`, "DELETE");

export const fetchShopOffice = () => apiClient<{ ready: boolean; waiting: Array<OwnItem & { businessName: string }>; accounts: AccountRow[] }>("/shop/admin", { cache: "no-store" });
export const fetchShopAccount = (id: string) => apiClient<{ account: ShopAccount; owner: string; ownerName: string; rates: PromoRate[] }>(`/shop/admin/business/${id}`, { cache: "no-store" });
export const saveShopAccount = (id: string, v: { owner: string; startsOn: string | null; endsOn: string | null }) => send(`/shop/admin/business/${id}/account`, "PUT", v);
export const reviewItem = (id: string, status: "approved" | "rejected", note = "") => send(`/shop/admin/items/${id}/status`, "PATCH", { status, note });
export const addPromotion = (id: string, v: { kind: string; title: string; link: string; doneOn: string }) => send(`/shop/admin/business/${id}/promotions`, "POST", v);
export const removePromotion = (id: string) => send(`/shop/admin/promotions/${id}`, "DELETE");
