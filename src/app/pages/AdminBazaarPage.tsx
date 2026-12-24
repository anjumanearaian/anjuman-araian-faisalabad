// GOV-02/03/05: the Araian Bazaar has its own office page, apart from the business directory.
import { useState } from "react";
import { Link, Navigate } from "react-router";
import { BazaarOffice, BusinessItems } from "../components/admin/BusinessShops";
import { PartSwitch } from "../components/admin/SitePartsPanel";
import { useAdmin } from "../context/AdminContext";

export function AdminBazaarPage() {
  const { isAdmin, role } = useAdmin(), [shop, setShop] = useState<{ id: string; name: string } | null>(null), [version, setVersion] = useState(0);
  if (!isAdmin || !["super_admin", "admin", "welfare_manager"].includes(role || "")) return <Navigate to="/admin" replace />;
  return <div style={{ minHeight: "100vh", background: "#f8f5ef", padding: "28px 20px 70px", fontFamily: "Lato, sans-serif" }}><div style={{ maxWidth: 1240, margin: "0 auto", display: "grid", gap: 20 }}>
    <header className="aea-self" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 16 }}><div><h1 style={{ color: "#1a4d2e", fontFamily: "'Playfair Display', serif", margin: 0, fontSize: 32 }}>Araian Bazaar</h1><p style={{ margin: "6px 0 0", fontSize: 16 }}>Products and sellers. Companies are in the Business Directory.</p></div>
      <nav aria-label="Bazaar office" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>{[["/admin", "Admin home"], ["/admin/businesses", "Business Directory"], ["/admin/settings?part=fees", "Bazaar fees"], ["/admin/finance", "Payments"]].map(([to, text]) => <Link key={to} to={to} className="aea-self__button aea-self__button--plain">{text}</Link>)}</nav></header>
    <div className="aea-self"><PartSwitch part="bazaar" /></div>
    <BazaarOffice version={version} onOpen={(id, name) => { setShop({ id, name }); window.setTimeout(() => document.getElementById("shop-items")?.scrollIntoView({ block: "start" }), 60); }} />
    {shop && <section id="shop-items" className="aea-self aea-self__card" style={{ scrollMarginTop: 20 }}><div className="aea-self__head"><h3 dir="auto">{shop.name}</h3><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => setShop(null)}>Close</button></div><BusinessItems key={shop.id} businessId={shop.id} onChange={() => setVersion((n) => n + 1)} /></section>}
  </div></div>;
}
