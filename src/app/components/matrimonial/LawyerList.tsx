// GOV-03/09: the Anjuman only shows the list of its lawyers. Fee, work and everything else are between the lawyer and the family.
import { useEffect, useState } from "react";
import { Phone, Scale } from "lucide-react";
import { apiClient } from "../../lib/apiClient";
type Lawyer = { id: string; name: string; phone?: string; city?: string; authority?: string };
export function LawyerList() {
  const [rows, setRows] = useState<Lawyer[] | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => { let live = true; apiClient<Lawyer[]>("/matrimonial/referral-options").then(r => live && setRows(Array.isArray(r) ? r : [])).catch(() => live && setFailed(true)); return () => { live = false; }; }, []);
  return <div>
    <p style={p}>The Anjuman only gives you this list. The fee, the work and everything else are between you and the lawyer.</p>
    <p lang="ur" dir="rtl" style={{ ...p, fontSize: 18, lineHeight: 1.9 }}>انجمن صرف وکلا کی فہرست دیتی ہے۔ فیس، کام اور ہر بات آپ کے اور وکیل کے درمیان ہے۔</p>
    {failed ? <p role="alert" style={p}>The list could not be loaded. Please try again later.</p> : !rows ? <p role="status" style={p}>Loading…</p> : !rows.length ? <p style={{ ...p, background: "#fff8e6", borderRadius: 9, padding: 12 }}>The list is being prepared. The office will send it to you. · فہرست تیار ہو رہی ہے، دفتر آپ کو بھیج دے گا۔</p>
      : <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "grid", gap: 10 }}>{rows.map(r => <li key={r.id} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", border: "1px solid #c9d8ce", borderRadius: 11, padding: 12, background: "white" }}><Scale size={22} color="#1a4d2e" aria-hidden="true"/><span style={{ flex: "1 1 160px", minWidth: 0 }}><strong style={{ fontSize: 17, color: "#1f2b24" }}>{r.name}</strong><span style={{ display: "block", fontSize: 16, color: "#3d4c44" }}>{[r.city, r.authority].filter(Boolean).join(" · ")}</span></span>{r.phone && <a dir="ltr" href={"tel:" + r.phone.replace(/[^\d+]/g, "")} style={{ display: "inline-flex", alignItems: "center", gap: 7, minHeight: 46, padding: "8px 14px", borderRadius: 9, background: "#1a4d2e", color: "white", textDecoration: "none", fontSize: 16, fontWeight: 700 }}><Phone size={17}/>{r.phone}</a>}</li>)}</ul>}
  </div>;
}
const p: React.CSSProperties = { fontSize: 16, lineHeight: 1.65, color: "#2f3d35", margin: "6px 0" };
