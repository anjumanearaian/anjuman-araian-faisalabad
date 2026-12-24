// GOV-03/14: where anyone starts to sell in the Araian Bazaar. Members list free, others pay a listing fee.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import type { BazaarTerms } from "../../../backend/lib/membershipFees";
import { PageHeader } from "../components/PageHeader";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { BazaarRates, SellerDesk } from "../components/shop/SellerDesk";
import { fetchShopFront } from "../lib/shopStore";
import { setPageMeta } from "../lib/pageMeta";

export function BazaarSellPage() {
  const [signedIn, setSignedIn] = useState(() => Boolean(localStorage.getItem("araian_member_token"))), [terms, setTerms] = useState<BazaarTerms | null>(null), out = useCallback(() => setSignedIn(false), []);
  useEffect(() => { setPageMeta({ title: "Sell in the Araian Bazaar", description: "Show your products to the Araian community. Buyers message you directly.", path: "/bazaar/sell", index: false }); fetchShopFront().then((r) => setTerms(r.bazaar)).catch(() => {}); }, []);
  return <div><PageHeader title="Sell in the Araian Bazaar" subtitle="Add photos, a price and a few lines. Buyers message you directly" breadcrumb={["Home", "Araian Bazaar", "Sell"]} />
    <section style={{ maxWidth: signedIn ? 1000 : 640, margin: "0 auto", padding: "36px 20px 70px" }}>
      {terms && <BazaarRates terms={terms} />}
      <p style={{ margin: "0 0 24px", fontSize: 17, lineHeight: 1.7 }}>Do you have a company? See <Link to="/business#packages" style={{ color: "#1a4d2e", fontWeight: 700 }}>company packages</Link>, or open <Link to="/business/my-shop" style={{ color: "#1a4d2e", fontWeight: 700 }}>My business</Link>.</p>
      {signedIn ? <SellerDesk onSignedOut={out} /> : <div className="aea-self aea-self__card"><h3>Sign in</h3><p style={{ marginBottom: 18 }}>Members use the email of their membership. Everyone else can use any email of their own.</p><PasswordlessSignIn compact onAuthenticated={() => setSignedIn(true)} /></div>}
    </section></div>;
}
