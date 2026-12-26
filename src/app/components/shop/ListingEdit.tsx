// GOV-03/09/14: the owner sees the own listing with its state, and changes it. The same card stands in the portal, "My business" and above the form.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { BusinessLogo } from "../BusinessLogo";
import { apiClient } from "../../lib/apiClient";
import { uploadFile } from "../../lib/upload";
import { openDocument } from "../../lib/openDocument";
import { OtherChoice, unresolvedOther } from "../ui/OtherChoice";
import { openPackages } from "../PackageCards";
import { paymentStatusColors, useBusinessCategories, useSponsorshipPackages, type Business } from "../../lib/businessStore";
import "../../../styles/member-self-service.css";

export type OwnListing = Business & { free: boolean };
export const fetchMyListings = async () => (await apiClient<{ businesses: OwnListing[] }>("/businesses/mine", { cache: "no-store" })).businesses;
const STATE = {
  pending: { text: "Waiting for office approval · دفتر کی منظوری کا انتظار", bg: "#fef9c3", color: "#713f12" }, approved: { text: "On the website · ویب سائٹ پر ہے", bg: "#dcfce7", color: "#166534" },
  rejected: { text: "Not approved, please correct it · درستگی کریں", bg: "#fee2e2", color: "#991b1b" }, archived: { text: "Taken off the website · ہٹا دیا گیا", bg: "#e8ebe9", color: "#33413a" },
} as const;
const TEXTS = [["ownerName", "Contact person", 100], ["phone", "Phone", 20], ["whatsapp", "WhatsApp", 20], ["email", "Email", 120], ["city", "City", 100], ["website", "Website", 200], ["address", "Address", 300], ["socialLinks", "Social media links", 500], ["discountOffer", "Offer for Anjuman members", 500]] as const;

export function ListingCard({ b, onSaved, brief }: { b: OwnListing; onSaved: () => void; /** Only the state and the way to edit. */ brief?: boolean }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState(""), state = STATE[b.status] || STATE.pending, pay = paymentStatusColors[b.paymentStatus];
  return <section className="aea-self__card" aria-label={b.businessName}>
    <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}><BusinessLogo name={b.businessName} logo={b.logoUrl} icon={b.iconUrl} size={56} max={110} label={false} />
      <div style={{ flex: "1 1 200px", minWidth: 0 }}><h3 dir="auto" style={{ margin: 0 }}>{b.businessName}</h3><p style={{ margin: "4px 0 0" }}>{[b.category, b.city].filter(Boolean).join(", ")}</p></div></div>
    <p style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}><span className="aea-self__status" style={{ background: state.bg, color: state.color }}>{state.text}</span>{b.status !== "archived" && pay && <span className="aea-self__status" style={{ background: pay.bg, color: pay.text }}>{b.free ? "Free package" : `Payment: ${pay.label}`}</span>}</p>
    {b.status === "rejected" && b.adminNote && <p><strong>Reason:</strong> {b.adminNote}</p>}
    {b.status === "archived" && <p>Please contact the office to bring it back. Your products and results are kept.</p>}
    {note && <p role="status" className="aea-self__notice">{note}</p>}
    {!open && <div className="aea-self__actions">{b.status !== "archived" && !brief && <button type="button" className="aea-self__button" onClick={() => { setOpen(true); setNote(""); }}>Edit · تبدیلی کریں</button>}
      {b.status === "approved" && b.slug && <Link className="aea-self__button aea-self__button--plain" to={"/business/" + b.slug}>See its page</Link>}
      {brief && <Link className="aea-self__button" to="/business/my-shop">Open and edit · کھولیں</Link>}
      {!brief && b.paymentProofUrl && <button type="button" className="aea-self__button aea-self__button--plain" onClick={() => void openDocument(b.paymentProofUrl)}>See my payment slip</button>}</div>}
    {open && <EditForm b={b} onClose={() => setOpen(false)} onSaved={(text) => { setOpen(false); setNote(text); onSaved(); }} />}
  </section>;
}
function EditForm({ b, onClose, onSaved }: { b: OwnListing; onClose: () => void; onSaved: (note: string) => void }) {
  const waiting = b.status !== "approved", categories = useBusinessCategories(), packages = openPackages(useSponsorshipPackages());
  const [f, setF] = useState(() => ({ businessName: b.businessName, category: b.category, sponsorshipPackage: b.sponsorshipPackage, ownerName: b.ownerName, phone: b.phone, whatsapp: b.whatsapp || "", email: b.email || "", city: b.city, website: b.website || "", address: b.address, socialLinks: b.socialLinks || "", discountOffer: b.discountOffer || "", description: b.description || "", productsServices: b.productsServices || "", history: b.history || "", logoUrl: b.logoUrl || "", iconUrl: b.iconUrl || "", paymentProofUrl: b.paymentProofUrl || "" }));
  const [busy, setBusy] = useState(""), [error, setError] = useState(""), set = (key: keyof typeof f, value: string) => { setF((o) => ({ ...o, [key]: value })); setError(""); };
  const upload = (key: "logoUrl" | "iconUrl" | "paymentProofUrl", label: string) => <label>{label}<input type="file" accept={key === "paymentProofUrl" ? "image/*,.pdf,application/pdf" : "image/*"} disabled={Boolean(busy)} onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; setBusy(key); setError(""); try { set(key, await uploadFile(file, key === "paymentProofUrl" ? "business-payment-proof" : "business-logo")); } catch (x: any) { setError(x?.message || "The file could not be uploaded."); } finally { setBusy(""); } }} />
    <small role="status" style={{ fontWeight: 400 }}>{busy === key ? "Uploading…" : f[key] ? (f[key] !== ((b as any)[key] || "") ? "New file is ready. Press Save." : "A file is saved. Choose another only to replace it.") : "No file yet."}</small></label>;
  const save = async () => {
    if (unresolvedOther(f.category)) return setError("Choose the category, or write it.");
    // Only what was changed is sent, so nothing else can move.
    const change: Record<string, unknown> = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()] as const).filter(([k, v]) => v !== String((b as any)[k] ?? "").trim()));
    if (!Object.keys(change).length) return onClose();
    setBusy("save"); setError("");
    try { await apiClient(`/businesses/mine/${b.id}`, { method: "PUT", body: JSON.stringify(change) }); onSaved(waiting ? "Saved. The office will look at it." : "Saved. It shows on the website now."); }
    catch (e: any) { const d = e?.details && typeof e.details === "object" ? Object.entries(e.details).map(([k, m]: any) => `${k}: ${[].concat(m).join(" ")}`).join(". ") : ""; setError(d || e?.message || "The change could not be saved. Please try again."); }
    finally { setBusy(""); }
  };
  return <form onSubmit={(e) => { e.preventDefault(); void save(); }} style={{ borderTop: "1px solid #dfe6e1", paddingTop: 16, marginTop: 8 }}>
    <div className="aea-self__grid">
      {waiting ? <>
        <label>Business name<input required minLength={2} maxLength={150} value={f.businessName} onChange={(e) => set("businessName", e.target.value)} /></label>
        <div><span style={{ display: "block", color: "#1a4d2e", fontWeight: 700 }}>Category</span><OtherChoice label="Business category" value={f.category} options={categories} maxLength={100} onChange={(v) => set("category", v)} /></div>
        <label>Package<select value={f.sponsorshipPackage} onChange={(e) => set("sponsorshipPackage", e.target.value)}>{!packages.some((p) => p.key === f.sponsorshipPackage) && <option value={f.sponsorshipPackage}>Your present package</option>}{packages.map((p) => <option key={p.key} value={p.key}>{p.name}: member {p.memberPrice}, others {p.price}</option>)}</select></label>
        {upload("paymentProofUrl", "Payment slip (not needed for a free package)")}
      </> : <p className="aea-self__wide aea-self__muted" style={{ margin: 0 }}>To change the business name, category or package, please contact the office. · نام، شعبہ یا پیکیج بدلنے کے لیے دفتر سے رابطہ کریں۔</p>}
      {TEXTS.map(([key, label, max]) => <label key={key} className={max >= 300 ? "aea-self__wide" : undefined}>{label}<input required={["ownerName", "phone", "city", "address"].includes(key)} maxLength={max} type={key === "email" ? "email" : "text"} value={f[key]} onChange={(e) => set(key, e.target.value)} /></label>)}
      <label className="aea-self__wide">What does the business do?<textarea required rows={4} maxLength={2000} value={f.description} onChange={(e) => set("description", e.target.value)} /></label>
      <label className="aea-self__wide">Products or services<textarea rows={3} maxLength={1000} value={f.productsServices} onChange={(e) => set("productsServices", e.target.value)} /></label>
      <label className="aea-self__wide">History of the business<textarea rows={3} maxLength={4000} value={f.history} onChange={(e) => set("history", e.target.value)} /></label>
      {upload("logoUrl", "Logo")}{upload("iconUrl", "Round icon (optional)")}
    </div>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    <div className="aea-self__actions"><button className="aea-self__button" disabled={Boolean(busy)}>{busy === "save" ? "Saving…" : waiting ? "Save and send to the office" : "Save"}</button><button type="button" className="aea-self__button aea-self__button--plain" disabled={Boolean(busy)} onClick={onClose}>Cancel</button></div>
  </form>;
}
/** Above the form: what this account has already sent, so nobody fills it a second time. */
export function AlreadySent() {
  const [list, setList] = useState<OwnListing[]>([]), load = useCallback(() => { if (localStorage.getItem("araian_member_token")) fetchMyListings().then(setList).catch(() => { /* the form still works */ }); }, []);
  useEffect(load, [load]);
  if (!list.length) return null;
  return <div className="aea-self" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14, marginBottom: 22 }}><h2 style={{ color: "#1a4d2e", fontSize: 22, margin: 0 }}>Your business is already here · آپ کا بزنس پہلے سے موجود ہے</h2>
    {list.map((b) => <ListingCard key={b.id} b={b} onSaved={load} brief />)}
    <p style={{ margin: 0, fontSize: 16 }}>Fill the form below only for another business. · نیچے کا فارم صرف کسی دوسرے بزنس کے لیے بھریں۔</p></div>;
}
