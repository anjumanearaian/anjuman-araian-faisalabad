// GOV-03/09: shapes and the number rule of numbered coupons, shared by the server and the screens.
import type { CouponState, PublicOffer } from "./businessExtras";

/** "AEA-F5HFKR-0007-K7M2": coupon, running number, and four letters nobody can guess. */
export const COUPON_SERIAL = /^AEA-[A-Z0-9]{6}-\d{4,6}-[A-Z0-9]{4}$/;
/** Reads what a person typed or scanned: small letters, missing dashes, spaces or the whole link. */
export function readSerial(value: unknown): string | null {
  const text = String(value ?? "").trim().replace(/^.*\/coupon\//i, "").split(/[?#]/)[0].toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^(?:AEA)?([A-Z0-9]{6})(\d{4,6})([A-Z0-9]{4})$/.exec(text);
  return m ? `AEA-${m[1]}-${m[2]}-${m[3]}` : null;
}
export type TicketState = CouponState | "used";
/** What everybody who has the number sees. The name is sent only to the holder, the shop and the office. */
export type TicketView = { serial: string; number: number; state: TicketState; givenOn: string; usedAt: string | null; offer: PublicOffer; holderName?: string; memberNo?: string | null; /** This person may mark it as used. */ canUse: boolean };
export type TicketRow = { serial: string; number: number; holderName: string; memberNo: string | null; givenBy: "self" | "shop" | "office"; givenOn: string; usedAt: string | null };
export type DeskCoupon = { id: string; code: string; discount: string; title: string; membersOnly: boolean; endsOn: string; state: CouponState; given: number; used: number };
export type CouponDesk = { ready: boolean; coupons: DeskCoupon[]; tickets: Array<TicketRow & { couponId: string }> };
