// GOV-01/09: an office page opens only for accounts that have its part. The server refuses the data in any case.
import type { ComponentType } from "react";
import { Link } from "react-router";
import type { AreaKey } from "../../../../backend/lib/officeAreas";
import { useAdmin } from "../../context/AdminContext";

export function withArea(Page: ComponentType, areas: AreaKey[]): ComponentType {
  return function GuardedPage() {
    const { isAdmin, can } = useAdmin();
    if (!isAdmin || areas.some((a) => can(a, "work"))) return <Page />;
    if (areas.some((a) => can(a))) return <><p role="status" style={{ margin: 0, padding: "12px 20px", background: "#fdeccd", color: "#5c3500", fontSize: 16, fontWeight: 700, textAlign: "center" }}>You can see this part, but not change it.</p><Page /></>;
    return <section style={{ maxWidth: 560, margin: "0 auto", padding: "90px 20px", textAlign: "center", fontFamily: "Lato, sans-serif" }}><h1 style={{ color: "#1a4d2e", fontFamily: "'Playfair Display', serif", fontSize: 30, margin: 0 }}>This part is not in your account</h1><p style={{ fontSize: 17, lineHeight: 1.7 }}>Ask the Super Admin if you need it for your work.</p><Link to="/admin" style={{ display: "inline-flex", alignItems: "center", minHeight: 48, padding: "0 22px", borderRadius: 9, background: "#1a4d2e", color: "white", fontWeight: 700, textDecoration: "none" }}>Back to my work</Link></section>;
  };
}
