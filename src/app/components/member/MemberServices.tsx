// GOV-03/09/14: one place in the member portal for a member's business and service listings.
import { HeardAbout } from "../HeardAbout";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { Member } from "../../lib/memberStore";
import { OtherChoice, unresolvedOther } from "../ui/OtherChoice";
import { fetchMyServices, removeService, saveService, serviceCategories, serviceStatusLabel, type OwnService, type ServiceForm } from "../../lib/serviceListingStore";
import { SellerDesk } from "../shop/SellerDesk";
import { MyShops } from "../../pages/MyShopPage";
import { useParts } from "../../lib/siteParts";
import "../../../styles/member-self-service.css";

export function MemberServices({ member }: { member: Member }) {
  const { open: isOpen } = useParts();
  const [listings, setListings] = useState<OwnService[] | null>(null);
  const [canSubmit, setCanSubmit] = useState(false);
  const [form, setForm] = useState<ServiceForm | null>(null);
  const [editId, setEditId] = useState<string>();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = async () => {
    try { const data = await fetchMyServices(); setListings(data.listings); setCanSubmit(data.canSubmit); setError(""); }
    catch (e: any) { setListings([]); setError(e?.message || "Your services could not be loaded. Please try again."); }
  };
  useEffect(() => { void load(); }, []);

  const open = (item?: OwnService) => {
    setEditId(item?.id); setConsent(false); setError(""); setMessage("");
    setForm(item ? { title: item.title, category: item.category, city: item.city, area: item.area, description: item.description, phone: item.phone, whatsapp: item.whatsapp, memberOffer: item.memberOffer }
      : { title: "", category: "", city: member.city || "", area: "", description: "", phone: member.phone || "", whatsapp: member.whatsapp || "", memberOffer: "" });
  };
  const set = (key: keyof ServiceForm, value: string) => setForm((old) => (old ? { ...old, [key]: value } : old));
  const submit = async () => {
    if (!form || busy) return;
    if (!form.category || unresolvedOther(form.category)) return setError("Select a category, or write it if it is not in the list.");
    if (!consent) return setError("Tick the box to agree that this contact number is shown publicly.");
    setBusy(true); setError("");
    try { await saveService(form, editId); setForm(null); setMessage("Saved. The office will review it before it appears in the Services Directory."); await load(); }
    catch (e: any) { setError(e?.message || "The service could not be saved. Please try again."); }
    finally { setBusy(false); }
  };
  const remove = async (item: OwnService) => {
    if (busy || !window.confirm(`Remove "${item.title}" from the directory?`)) return;
    setBusy(true); setError(""); setMessage("");
    try { await removeService(item.id); setMessage("Service removed."); await load(); }
    catch (e: any) { setError(e?.message || "The service could not be removed. Please try again."); }
    finally { setBusy(false); }
  };

  return <div className="aea-self">
    <div className="aea-self__head"><h3>My Business and Services</h3></div>
    {isOpen("business") && <section className="aea-self__card">
      <h4>Business Directory</h4>
      <p>List your shop, company or factory with its logo, products and an offer for members.</p>
      <div className="aea-self__actions"><Link className="aea-self__button" to="/business/submit">Add my business</Link><Link className="aea-self__button aea-self__button--plain" to="/business">Open Business Directory</Link></div>
    </section>}

    {isOpen("bazaar") && <section className="aea-self__section"><h3 style={{ marginBottom: 16 }}>Sell in the Araian Bazaar</h3><SellerDesk /></section>}

    {isOpen("business") && <section className="aea-self__section"><h3 style={{ marginBottom: 16 }}>My business on the website</h3><MyShops /></section>}

    {isOpen("services") && <section className="aea-self__section">
      <div className="aea-self__head"><h4>Services Directory</h4><Link to="/services" style={{ color: "#1a4d2e", fontWeight: 700 }}>Open Services Directory</Link></div>
      <p style={{ margin: 0 }}>Doctor, lawyer, teacher, technician or any other service: list it so members can find you.</p>
      {message && <p role="status" className="aea-self__notice">{message}</p>}
      {listings === null && <p>Loading your services…</p>}
      {!form && listings && <>
        <div className="aea-self__list">{listings.map((item) => { const status = serviceStatusLabel[item.status]; return <article className="aea-self__card" key={item.id}>
          <span className="aea-self__status" style={{ background: status.bg, color: status.color }}>{status.text}</span>
          <h4 style={{ marginTop: 10 }}>{item.title}</h4>
          <p>{item.category}, {item.area ? `${item.area}, ` : ""}{item.city}</p>
          {item.status === "rejected" && item.reviewNote && <p><strong>Reason:</strong> {item.reviewNote}</p>}
          <div className="aea-self__actions" style={{ marginTop: 14 }}><button type="button" className="aea-self__button aea-self__button--plain" disabled={busy || !canSubmit} onClick={() => open(item)}>Edit</button><button type="button" className="aea-self__button aea-self__button--plain" disabled={busy} onClick={() => void remove(item)}>Remove</button></div>
        </article>; })}</div>
        {canSubmit ? <div className="aea-self__actions"><button type="button" className="aea-self__button" onClick={() => open()}>Add a service</button></div>
          : !error && <p className="aea-self__muted">You can add a service after your membership is approved.</p>}
      </>}
      {form && <form className="aea-self__card" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <h4>{editId ? "Edit service" : "Add a service"}</h4>
        <div className="aea-self__grid">
          <label className="aea-self__wide">Service name<input required minLength={3} maxLength={120} value={form.title} placeholder="For example: Child specialist clinic" onChange={(e) => set("title", e.target.value)} /></label>
          <div><span style={{ display: "block", color: "#1a4d2e", fontWeight: 700 }}>Category</span><OtherChoice label="Category" value={form.category} options={serviceCategories} maxLength={80} onChange={(value) => set("category", value)} /></div>
          <label>City<input required minLength={2} maxLength={100} value={form.city} onChange={(e) => set("city", e.target.value)} /></label>
          <label className="aea-self__wide">Area or address (optional)<input maxLength={150} value={form.area} onChange={(e) => set("area", e.target.value)} /></label>
          <label className="aea-self__wide">What do you offer?<textarea required minLength={10} maxLength={1000} rows={4} value={form.description} onChange={(e) => set("description", e.target.value)} /></label>
          <label>Phone number<input required type="tel" maxLength={20} value={form.phone} onChange={(e) => set("phone", e.target.value)} /></label>
          <label>WhatsApp number (optional)<input type="tel" maxLength={20} value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} /></label>
          <label className="aea-self__wide">Offer for Anjuman members (optional)<input maxLength={300} value={form.memberOffer} onChange={(e) => set("memberOffer", e.target.value)} /></label>
          <label className="aea-self__check aea-self__wide"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>I agree that my name, this service and these contact numbers are shown publicly on the website.</span></label>
        </div>
        {!editId && <HeardAbout/>}
        <div className="aea-self__actions"><button className="aea-self__button" disabled={busy}>{busy ? "Saving…" : "Send for review"}</button><button type="button" className="aea-self__button aea-self__button--plain" disabled={busy} onClick={() => { setForm(null); setError(""); }}>Cancel</button></div>
      </form>}
      {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    </section>}
  </div>;
}
