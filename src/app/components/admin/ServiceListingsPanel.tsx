// GOV-03/09/14: office review of member service listings.
import { useEffect, useState } from "react";
import { fetchAdminServices, reviewService, serviceStatusLabel, type AdminService } from "../../lib/serviceListingStore";
import "../../../styles/member-self-service.css";

export function ServiceListingsPanel() {
  const [items, setItems] = useState<AdminService[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [rejecting, setRejecting] = useState("");
  const [note, setNote] = useState("");
  const load = () => fetchAdminServices().then((rows) => { setItems(rows); setError(""); }).catch((e) => { setItems([]); setError(e?.message || "Service listings could not be loaded."); });
  useEffect(() => { void load(); }, []);
  const review = async (id: string, status: "approved" | "rejected") => {
    if (busy) return;
    if (status === "rejected" && note.trim().length < 3) return setError("Write a short reason for the member.");
    setBusy(id); setError("");
    try { await reviewService(id, status, status === "rejected" ? note.trim() : ""); setRejecting(""); setNote(""); await load(); }
    catch (e: any) { setError(e?.message || "The listing could not be updated."); }
    finally { setBusy(""); }
  };
  const pending = items?.filter((item) => item.status === "pending").length || 0;
  return <section id="services" className="aea-self aea-self__card" style={{ margin: "0 0 20px" }}>
    <div className="aea-self__head" style={{ marginBottom: 0 }}><h3>Services Directory</h3><span>{items === null ? "Loading…" : pending ? `${pending} waiting for review` : "Nothing waiting for review"}</span></div>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    {!!items?.length && <details open={pending > 0}><summary style={{ marginTop: 12, minHeight: 44, cursor: "pointer", color: "#1a4d2e", fontWeight: 700 }}>All services ({items.length})</summary>
      <div className="aea-self__list">{items.map((item) => { const status = serviceStatusLabel[item.status]; return <article className="aea-self__card" key={item.id}>
        <span className="aea-self__status" style={{ background: status.bg, color: status.color }}>{status.text}</span>
        <h4 style={{ marginTop: 10 }}>{item.title}</h4>
        <p><strong>{item.memberName}</strong> ({item.memberNo})</p>
        <p>{item.category}, {item.area ? `${item.area}, ` : ""}{item.city}</p>
        <p style={{ whiteSpace: "pre-line" }}>{item.description}</p>
        <p>Phone {item.phone}{item.whatsapp ? `, WhatsApp ${item.whatsapp}` : ""}</p>
        {item.memberOffer && <p>Offer for members: {item.memberOffer}</p>}
        {item.reviewNote && <p>Reason given: {item.reviewNote}</p>}
        {rejecting === item.id && <label style={{ marginTop: 12 }}>Reason for the member<input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>}
        <div className="aea-self__actions" style={{ marginTop: 14 }}>
          {item.status !== "approved" && rejecting !== item.id && <button type="button" className="aea-self__button" disabled={!!busy} onClick={() => void review(item.id, "approved")}>Approve</button>}
          {rejecting === item.id
            ? <><button type="button" className="aea-self__button" disabled={!!busy} onClick={() => void review(item.id, "rejected")}>Confirm</button><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => { setRejecting(""); setNote(""); setError(""); }}>Cancel</button></>
            : item.status !== "rejected" && <button type="button" className="aea-self__button aea-self__button--plain" disabled={!!busy} onClick={() => { setRejecting(item.id); setNote(""); }}>{item.status === "approved" ? "Take off the website" : "Do not approve"}</button>}
        </div>
      </article>; })}</div></details>}
  </section>;
}
