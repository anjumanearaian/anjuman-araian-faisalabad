// GOV-03/09: the office sees the photos and the CNIC at the top of the file. The private-file route checks the officer's role.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { MatrimonialProfile } from "../../lib/matrimonialStore";
import { galleryOf } from "../matrimonial/CandidatePhotos";
import { SecureMatrimonialImage } from "../SecureMatrimonialImage";
const GREEN = "#1a4d2e";
export function CasePhotos({ profile }: { profile: MatrimonialProfile }) {
  const [big, setBig] = useState<{ url: string; label: string } | null>(null), d = profile.profileData || {};
  useEffect(() => { if (!big) return; const close = (e: KeyboardEvent) => { if (e.key === "Escape") setBig(null); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [big]);
  const items = [{ url: profile.photoUrl, label: "Main photo · تصویر" }, ...galleryOf(d).map((g, i) => ({ url: g.url, label: `Photo ${i + 2}` })), { url: d.cnicFrontUrl, label: "CNIC front · سامنے" }, { url: d.cnicBackUrl, label: "CNIC back · پیچھے" }, { url: d.cvUrl, label: "CV · سی وی" }].filter((x): x is { url: string; label: string } => typeof x.url === "string" && x.url !== "");
  const missing = [!profile.photoUrl && "photo", !(d.cnicFrontUrl && d.cnicBackUrl) && "CNIC (front and back)"].filter(Boolean).join(" and ");
  const rule = profile.privacyData?.photoVisibility;
  return <section aria-label="Photos and CNIC" style={{ background: "white", border: "1px solid #c9d8ce", borderRadius: 12, padding: 16, marginBottom: 14 }}>
    <h2 style={{ fontSize: 19, color: GREEN, margin: "0 0 10px" }}>Photo and CNIC · تصویر اور شناختی کارڈ</h2>
    {items.length > 0 && <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>{items.map(x => <button key={x.url + x.label} type="button" aria-label={`Open ${x.label}`} onClick={() => setBig(x)} style={{ border: "1px solid #c9d8ce", borderRadius: 10, background: "#fbfdfb", padding: 8, cursor: "zoom-in", width: 136 }}><SecureMatrimonialImage src={x.url} alt={x.label} style={{ width: 118, height: 134, objectFit: "cover", borderRadius: 7 }}/><span style={{ display: "block", fontSize: 15, color: "#1f2b24", marginTop: 5 }}>{x.label}</span></button>)}</div>}
    {missing && <p style={note}>Not added yet: <strong>{missing}</strong>. Needed before you can approve. <a href="#case-verification" style={{ color: GREEN, fontWeight: 800 }}>Add here · یہاں لگائیں</a></p>}
    {profile.photoUrl && <p style={note}>{rule === "mutual_interest" ? "The family shows the photos to every family it approves." : rule === "ask_each" ? "The family decides for each family whether to show the photos." : "Only the office can see the photos."}</p>}
    {big && createPortal(<div role="dialog" aria-modal="true" aria-label={big.label} onClick={() => setBig(null)} style={{ position: "fixed", inset: 0, zIndex: 2147483000, background: "rgba(0,0,0,.82)", display: "grid", placeItems: "center", padding: 16 }}><div style={{ textAlign: "center" }}><SecureMatrimonialImage src={big.url} alt={big.label} style={{ maxWidth: "94vw", maxHeight: "80vh", objectFit: "contain", background: "white", borderRadius: 8 }}/><div style={{ marginTop: 12 }}><button type="button" autoFocus onClick={() => setBig(null)} style={{ minHeight: 46, padding: "10px 22px", borderRadius: 9, border: 0, background: "white", color: GREEN, fontWeight: 800, fontSize: 16, cursor: "pointer" }}>Close · بند کریں</button></div></div></div>, document.body)}
  </section>;
}
const note: React.CSSProperties = { fontSize: 16, lineHeight: 1.6, color: "#2f3d35", margin: "10px 0 0" };
