// GOV-03/09/14: the owner of a directory business signs in here and looks after the shop. No membership is needed.
import { fetchMyListings, ListingCard, type OwnListing } from "../components/shop/ListingEdit";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import type { ShopAccount } from "../../../backend/lib/shopTypes";
import { PageHeader } from "../components/PageHeader";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { ShopManager } from "../components/shop/ShopManager";
import { fetchMyShops } from "../lib/shopStore";
import { setPageMeta } from "../lib/pageMeta";
import "../../styles/member-self-service.css";

/** The shops of the signed-in person; also shown inside the member portal. */
export function MyShops({ onSignedOut }: { onSignedOut?: () => void }) {
  const [list, setList] = useState<ShopAccount[] | null>(null), [listings, setListings] = useState<OwnListing[]>([]), [error, setError] = useState("");
  const load = useCallback(() => Promise.all([fetchMyShops(), fetchMyListings()]).then(([x, mine]) => { setList(x); setListings(mine); setError(""); }).catch((e) => { if (e?.status === 401 && onSignedOut) return onSignedOut(); setList((old) => old || []); setError(e?.message || "Your shop could not be loaded."); }), [onSignedOut]);
  useEffect(() => { void load(); }, [load]);
  if (!list) return <p role="status">Loading your business...</p>;
  return <div className="aea-self" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 36 }}>{error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    {[...list].sort((a, b) => listings.findIndex((x) => x.id === a.id) - listings.findIndex((x) => x.id === b.id)).map((a) => { const mine = listings.find((x) => x.id === a.id); return <div key={a.id} role="region" aria-label={a.name} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 16 }}>{mine && <ListingCard b={mine} onSaved={() => void load()} />}<ShopManager a={a} side="mine" reload={load} listed={Boolean(mine)} /></div>; })}
    {!list.length && !error && <section className="aea-self__card"><h3>No business is connected to this account</h3><p>If your business is already listed, ask the office to connect it to your email or member number. If it is new, register it first.</p><div className="aea-self__actions"><Link className="aea-self__button" to="/business/submit">Register your business</Link><Link className="aea-self__button aea-self__button--plain" to="/contact">Contact the office</Link></div></section>}</div>;
}
export function MyShopPage() {
  const [signedIn, setSignedIn] = useState(() => Boolean(localStorage.getItem("araian_member_token"))), out = useCallback(() => setSignedIn(false), []);
  useEffect(() => setPageMeta({ title: "My business", description: "Results, promotion and products of your business.", path: "/business/my-shop", index: false }), []);
  return <div><PageHeader title="My business" subtitle="See what the website brought you, your promotion and your products" breadcrumb={["Home", "Business Directory", "My business"]} />
    <section style={{ maxWidth: signedIn ? 1000 : 520, margin: "0 auto", padding: "36px 20px 70px" }}>{signedIn ? <MyShops onSignedOut={out} /> : <div className="aea-self aea-self__card"><h3>Sign in</h3><p style={{ marginBottom: 18 }}>Use the email that is connected to your business.</p><PasswordlessSignIn compact onAuthenticated={() => setSignedIn(true)} /></div>}</section></div>;
}
