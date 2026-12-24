// GOV-03/09/14: a customer gets an own coupon number here. The same person always gets the same number back.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import type { PublicOffer } from "../../../../backend/lib/businessExtras";
import type { TicketView } from "../../../../backend/lib/couponTypes";
import { getCoupon, myCoupon } from "../../lib/couponStore";
import { CouponPicture } from "../BusinessPictures";
import { PasswordlessSignIn } from "../PasswordlessSignIn";
import { usedText } from "./CouponResult";
import "../../../styles/member-self-service.css";
import "../../../styles/coupons.css";

export function GetCoupon({ offer }: { offer: PublicOffer }) {
  const [step, setStep] = useState<"ready" | "sign" | "loading">(() => (localStorage.getItem("araian_member_token") ? "loading" : "ready")), [ticket, setTicket] = useState<TicketView | null>(null), [member, setMember] = useState<boolean | null>(null), [error, setError] = useState("");
  const look = useCallback(() => myCoupon(offer.code).then((r) => { setMember(r.member); setTicket(r.ticket); setStep("ready"); return r; }).catch((e) => { setStep(e?.status === 401 ? "sign" : "ready"); if (e?.status !== 401) setError(e?.message || "This did not work. Please try again."); return null; }), [offer.code]);
  useEffect(() => { if (localStorage.getItem("araian_member_token")) void look(); }, [look]);
  const take = async () => {
    if (!localStorage.getItem("araian_member_token")) return setStep("sign");
    setStep("loading"); setError("");
    try { setTicket((await getCoupon(offer.code)).ticket); setStep("ready"); } catch (e: any) { if (e?.status === 401) return setStep("sign"); setError(e?.message || "This did not work. Please try again."); setStep("ready"); }
  };
  if (ticket) return <div className="aea-self coupon-get">{ticket.state === "used" ? <p className="aea-self__notice">You used your coupon {ticket.serial} on {usedText(ticket.usedAt!)}. One person can use this offer once.</p>
    : <><h2>Your own coupon</h2><p>Save this picture and show it at the shop. The number works once.</p><CouponPicture c={offer} business={offer.business} ticket={{ serial: ticket.serial, name: ticket.holderName || "" }} /></>}</div>;
  const stop = offer.membersOnly && member === false;
  return <div className="aea-self aea-self__card coupon-get"><h2>Get your own coupon number</h2>
    <p>The shop accepts only your own number, not a copy of the offer picture. One person gets one number, and it works once.</p>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    {step === "sign" ? <><p>{offer.membersOnly ? "Sign in with the email of your membership." : "Sign in with your email. You do not need to be a member."}</p><PasswordlessSignIn compact onAuthenticated={() => { setStep("loading"); void look().then((r) => { if (r && !r.ticket && (r.member || !offer.membersOnly)) void take(); }); }} /></>
      : stop ? <><p className="aea-self__notice aea-self__notice--error">This coupon is only for approved members of the Anjuman.</p><p>No email in your membership? The shop can also give you a number with your member card.</p><Link className="aea-self__button" to="/member/register">Become a member</Link></>
      : <button type="button" className="aea-self__button" disabled={step === "loading"} onClick={() => void take()}>{step === "loading" ? "Please wait..." : "Get my coupon"}</button>}</div>;
}
