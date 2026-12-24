// GOV-03/09/14: the answer for one coupon number. Green: accept it. Red: do not accept it.
import { useState } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import type { TicketView } from "../../../../backend/lib/couponTypes";
import { offerDay } from "../Offers";

export const usedText = (at: string) => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" });
export function CouponResult({ t, justClosed, onClose }: { t: TicketView; /** It was closed on this screen a moment ago. */ justClosed?: boolean; onClose?: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), good = t.state === "open" || Boolean(justClosed), Mark = good ? CircleCheck : CircleX;
  const text = justClosed ? "Done. This number is closed now" : t.state === "used" ? `Already used on ${usedText(t.usedAt!)}. Do not accept it again` : { open: "This number is good. It is not used yet", not_started: `This coupon starts on ${offerDay(t.offer.startsOn)}`, ended: `This coupon ended on ${offerDay(t.offer.endsOn)}`, closed: "This coupon is closed" }[t.state];
  const press = async () => { setBusy(true); setError(""); try { await onClose!(); } catch (e: any) { setError(e?.message || "This did not work. Please try again."); } finally { setBusy(false); } };
  return <div className="coupon-result">
    <p role="status" className={good ? "coupon-result__state coupon-result__state--good" : "coupon-result__state"}><Mark size={26} aria-hidden />{text}</p>
    <p className="coupon-result__offer" dir="auto">{t.offer.discount}, {t.offer.title}</p>
    <dl><dt>Number</dt><dd className="coupon-serial">{t.serial}</dd>{t.holderName && <><dt>Customer</dt><dd dir="auto">{t.holderName}{t.memberNo ? `, member ${t.memberNo}` : ""}</dd></>}<dt>Last day</dt><dd>{offerDay(t.offer.endsOn)}</dd>{t.offer.terms && <><dt>Conditions</dt><dd dir="auto" style={{ whiteSpace: "pre-line" }}>{t.offer.terms}</dd></>}</dl>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    {t.canUse && onClose && <>{t.offer.membersOnly && <p>Look at the member card first. The name must be the same.</p>}<button type="button" className="aea-self__button" disabled={busy} onClick={() => void press()}>{busy ? "Saving..." : "Give the discount and close this number"}</button></>}
  </div>;
}
