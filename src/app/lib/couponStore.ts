import { apiClient } from "./apiClient";
import type { CouponDesk, TicketView } from "../../../backend/lib/couponTypes";

/** "desk" for the owner, "office" for the admin; both use the same screen. */
export type DeskSide = "desk" | "office";
type One = { ticket: TicketView };
const post = <T,>(path: string, body: unknown = {}) => apiClient<T>(path, { method: "POST", body: JSON.stringify(body) }), fresh = { cache: "no-store" } as const;
const at = (side: DeskSide, id: string) => `/coupons/${side}/${id}`;

export const myCoupon = (code: string) => apiClient<{ member: boolean; ticket: TicketView | null }>(`/coupons/mine/${encodeURIComponent(code)}`, fresh);
export const getCoupon = (code: string) => post<One>(`/coupons/mine/${encodeURIComponent(code)}`);
export const lookNumber = (serial: string) => apiClient<One>(`/coupons/number/${encodeURIComponent(serial)}`, fresh);
export const closeNumber = (serial: string) => post<One>(`/coupons/number/${encodeURIComponent(serial)}/use`);
export const fetchDesk = (side: DeskSide, id: string) => apiClient<CouponDesk>(at(side, id), fresh);
export const deskLook = (side: DeskSide, id: string, serial: string) => apiClient<One>(`${at(side, id)}/number/${encodeURIComponent(serial)}`, fresh);
export const deskClose = (side: DeskSide, id: string, serial: string) => post<One>(`${at(side, id)}/number/${encodeURIComponent(serial)}/use`);
export const deskGive = (side: DeskSide, id: string, code: string, who: string) => post<One>(`${at(side, id)}/give`, { code, who });
