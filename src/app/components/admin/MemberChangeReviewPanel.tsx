// GOV-01/03/09/14: the office compares the present and requested value before the record changes.
import { useEffect, useState } from "react";
import { openDocument } from "../../lib/openDocument";
import { changeFieldLabels, fetchAdminChanges, isDocumentField, reviewChange, type AdminChange } from "../../lib/memberChangeStore";
import "../../../styles/member-self-service.css";

export function MemberChangeReviewPanel({ onApplied }: { onApplied: () => void }) {
  const [items, setItems] = useState<AdminChange[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [rejecting, setRejecting] = useState("");
  const [note, setNote] = useState("");
  const load = async () => { try { setItems(await fetchAdminChanges()); } catch (e: any) { setError(e?.message || "Change requests could not be loaded."); } };
  useEffect(() => { void load(); }, []);
  const review = async (item: AdminChange, decision: "approved" | "rejected") => {
    if (busy) return;
    if (decision === "rejected" && note.trim().length < 3) return setError("Write a short reason for the member.");
    if (decision === "approved" && !window.confirm(`Change ${changeFieldLabels[item.field]} for ${item.fullName}? The present version stays in the audit history.`)) return;
    setBusy(item.id); setError("");
    try { await reviewChange(item.id, decision, decision === "rejected" ? note.trim() : ""); setRejecting(""); setNote(""); if (decision === "approved") onApplied(); await load(); }
    catch (e: any) { setError(e?.message || "The request could not be updated."); }
    finally { setBusy(""); }
  };
  const version = (item: AdminChange, value: string, label: string) => <div><strong>{label}</strong><p style={{ marginTop: 4 }}>{!value ? "Nothing on record" : isDocumentField(item.field) ? <button type="button" className="aea-self__button aea-self__button--plain" onClick={() => void openDocument(value)}>Open {label.toLowerCase()} file</button> : value}</p></div>;
  if (!items.length && !error) return null;
  return <section className="aea-self aea-self__card" style={{ margin: "0 0 20px" }}>
    <h3>Member change requests ({items.length})</h3>
    <p>Nothing changes on the member's record until you approve.</p>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    <div className="aea-self__list">{items.map((item) => <article className="aea-self__card" key={item.id}>
      <h4>{changeFieldLabels[item.field]}</h4>
      <p><strong>{item.fullName}</strong> ({item.memberNo}), {new Date(item.createdAt).toLocaleDateString("en-GB")}</p>
      <p>Reason: {item.reason}</p>
      <div className="aea-self__grid">{version(item, item.oldValue, "Present")}{version(item, item.newValue, "Requested")}</div>
      {rejecting === item.id && <label style={{ marginTop: 14 }}>Reason for the member<input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>}
      <div className="aea-self__actions" style={{ marginTop: 14 }}>{rejecting === item.id
        ? <><button type="button" className="aea-self__button" disabled={!!busy} onClick={() => void review(item, "rejected")}>Confirm</button><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => { setRejecting(""); setNote(""); setError(""); }}>Cancel</button></>
        : <><button type="button" className="aea-self__button" disabled={!!busy} onClick={() => void review(item, "approved")}>Approve change</button><button type="button" className="aea-self__button aea-self__button--plain" disabled={!!busy} onClick={() => { setRejecting(item.id); setNote(""); }}>Do not approve</button></>}</div>
    </article>)}</div>
  </section>;
}
