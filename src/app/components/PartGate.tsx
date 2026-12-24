// GOV-02/14: a closed part shows one friendly page. An officer still sees the real page, with a line that visitors do not.
import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { EyeOff } from "lucide-react";
import { partOfPage } from "../../../backend/lib/sitePartList";
import { useAdmin } from "../context/AdminContext";
import { partInfo, useParts } from "../lib/siteParts";
import { setPageMeta } from "../lib/pageMeta";

export function PartGate({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation(), { isAdmin } = useAdmin(), { known, open } = useParts(), key = partOfPage(pathname), closed = Boolean(key && known && !open(key));
  // Search engines do not list a closed part.
  useEffect(() => { if (closed) return setPageMeta({ title: `${partInfo(key!).name} is not open now`, description: "This part of the website is closed for now.", path: pathname, index: false }); }, [closed, key, pathname]);
  if (!key || open(key)) return <>{children}</>;
  if (!known) return <p role="status" style={{ minHeight: 320, display: "grid", placeItems: "center", color: "#4a584f", fontSize: 17 }}>Loading...</p>;
  if (isAdmin) return <><p role="status" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 10, margin: 0, padding: "12px 20px", background: "#fdeccd", color: "#5c3500", fontSize: 16, fontWeight: 700 }}><EyeOff size={20} aria-hidden />{partInfo(key).name} is closed. Only the office sees this page. <Link to="/admin/settings?part=parts" style={{ color: "#5c3500" }}>Open or close parts</Link></p>{children}</>;
  return <section style={{ maxWidth: 620, margin: "0 auto", padding: "72px 20px 96px", textAlign: "center" }}><h1 style={{ color: "#1a4d2e", fontFamily: "'Playfair Display', serif", fontSize: 32, margin: 0 }}>{partInfo(key).name} is not open now</h1>
    <p style={{ fontSize: 18, lineHeight: 1.7, color: "#26332b", margin: "14px 0 0" }}>This part of the website is closed for now. Please come back later.</p><p lang="ur" dir="rtl" style={{ fontSize: 19, lineHeight: 2, color: "#26332b", margin: "4px 0 24px" }}>ویب سائٹ کا یہ حصہ فی الحال بند ہے۔ براہِ کرم بعد میں دیکھیں۔</p>
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10 }}>{[["/", "Home page"], ["/contact", "Contact the office"]].map(([to, text], i) => <Link key={to} to={to} style={{ display: "inline-flex", alignItems: "center", minHeight: 48, padding: "0 20px", borderRadius: 9, border: "1px solid #1a4d2e", background: i ? "white" : "#1a4d2e", color: i ? "#1a4d2e" : "white", fontWeight: 700, fontSize: 16, textDecoration: "none" }}>{text}</Link>)}</div></section>;
}
