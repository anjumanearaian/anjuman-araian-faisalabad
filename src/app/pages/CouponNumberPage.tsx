// GOV-03/09/14: what opens when a customer's own coupon is scanned. The shop closes the number here; everyone else only sees if it is good.
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { TicketView } from "../../../backend/lib/couponTypes";
import { CouponPicture } from "../components/BusinessPictures";
import { CouponResult } from "../components/coupons/CouponResult";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { closeNumber, lookNumber } from "../lib/couponStore";
import { setPageMeta } from "../lib/pageMeta";
import "../../styles/member-self-service.css";
import "../../styles/coupons.css";

export function CouponNumberPage() {
  const { serial = "" } = useParams(), [t, setT] = useState<TicketView | null>(null), [error, setError] = useState(""), [closed, setClosed] = useState(false), [signedIn, setSignedIn] = useState(() => Boolean(localStorage.getItem("araian_member_token")));
  const load = useCallback(() => lookNumber(serial).then((r) => { setT(r.ticket); setError(""); }).catch((e) => setError(e?.message || "The number could not be checked.")), [serial]);
  useEffect(() => { setT(null); setClosed(false); void load(); }, [load]);
  useEffect(() => setPageMeta({ title: "Coupon number", description: "Check one coupon number.", path: `/coupon/${serial}`, index: false }), [serial]);
  return <section className="aea-self coupon-page"><h1>Coupon number</h1>
    {error && !t && <div className="aea-self__card"><p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p><div className="aea-self__actions"><button type="button" className="aea-self__button" onClick={() => void load()}>Check again</button><Link className="aea-self__button aea-self__button--plain" to="/updates?section=offers">Open offers</Link></div></div>}
    {!t && !error && <p role="status">Checking the number...</p>}
    {t && <><div className="aea-self__card"><p style={{ margin: "0 0 12px" }}><Link to={`/business/${t.offer.business.slug}`}>{t.offer.business.name}</Link>, {t.offer.business.city}</p>
      <CouponResult t={t} justClosed={closed} onClose={async () => { const r = await closeNumber(t.serial); setT(r.ticket); setClosed(true); }} /></div>
      {t.state === "open" && !t.canUse && t.holderName && <CouponPicture c={t.offer} business={t.offer.business} ticket={{ serial: t.serial, name: t.holderName }} />}
      {t.state === "open" && !t.canUse && !t.holderName && <details className="aea-self__card"><summary>I am the shop. Close this number</summary>{signedIn
        ? <p>The account on this phone is not connected to {t.offer.business.name}. Sign out, then sign in with the account of the business, or ask the office to connect it.</p>
        : <><p>Sign in with the email of your business. You do this once on this phone.</p><PasswordlessSignIn compact onAuthenticated={() => { setSignedIn(true); void load(); }} /></>}</details>}</>}
  </section>;
}
