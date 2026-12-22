// GOV-01/03/09/14: the office compares the present and requested value before the record changes.
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { loadDocumentPreview, openDocument } from "../../lib/openDocument";
import { changeFieldLabels, fetchAdminChanges, isDocumentField, reviewChange, type AdminChange } from "../../lib/memberChangeStore";
import "../../../styles/member-self-service.css";

function DocumentPreview({ url, label }: { url: string; label: string }) {
  const [state, setState] = useState<{ src: string; image: boolean } | "loading" | "failed">("loading");
  useEffect(() => {
    let live = true, src = "";
    setState("loading");
    loadDocumentPreview(url).then((preview) => { src = preview.src; if (live) setState(preview); else if (src.startsWith("blob:")) URL.revokeObjectURL(src); }).catch(() => { if (live) setState("failed"); });
    return () => { live = false; if (src.startsWith("blob:")) URL.revokeObjectURL(src); };
  }, [url]);
  return <div>
    <div className="aea-self__preview">{state === "loading" ? "Loading…" : state === "failed" ? "Could not be loaded" : state.image ? <img src={state.src} alt={label} /> : "PDF file"}</div>
    <button type="button" className="aea-self__button aea-self__button--plain" style={{ marginTop: 10 }} onClick={() => void openDocument(url)}>Open full size</button>
  </div>;
}

export function MemberChangeReviewPanel({ onApplied, onOpenProfile }: { onApplied: () => void; onOpenProfile: (memberId: string) => void }) {
  const [params] = useSearchParams();
  const wanted = params.get("request") || "";
  const focused = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const [items, setItems] = useState<AdminChange[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [rejecting, setRejecting] = useState("");
  const [note, setNote] = useState("");
  const load = async () => { try { setItems(await fetchAdminChanges()); setLoaded(true); } catch (e: any) { setError(e?.message || "Change requests could not be loaded."); } };
  useEffect(() => { void load(); }, []);
  // The email link names one request: bring it into view once.
  useEffect(() => {
    if (!wanted || focused.current || !items.some((item) => item.id === wanted)) return;
    focused.current = true;
    const card = document.getElementById(`change-${wanted}`);
    card?.scrollIntoView({ block: "center" }); card?.focus({ preventScroll: true });
  }, [items, wanted]);
  const review = async (item: AdminChange, decision: "approved" | "rejected") => {
    if (busy) return;
    if (decision === "rejected" && note.trim().length < 3) return setError("Write a short reason for the member.");
    if (decision === "approved" && !window.confirm(`Change ${changeFieldLabels[item.field]} for ${item.fullName}? The present version stays in the audit history.`)) return;
    setBusy(item.id); setError("");
    try { await reviewChange(item.id, decision, decision === "rejected" ? note.trim() : ""); setRejecting(""); setNote(""); if (decision === "approved") onApplied(); await load(); }
    catch (e: any) { setError(e?.message || "The request could not be updated."); }
    finally { setBusy(""); }
  };
  const version = (item: AdminChange, value: string, label: string) => <div><strong>{label}</strong><div style={{ marginTop: 6 }}>{!value ? "Nothing on record" : isDocumentField(item.field) ? <DocumentPreview url={value} label={`${changeFieldLabels[item.field]}, ${label.toLowerCase()}`} /> : value}</div></div>;
  const decided = loaded && !!wanted && !focused.current && !items.some((item) => item.id === wanted);
  if (!items.length && !error && !decided) return null;
  return <section className="aea-self aea-self__card" style={{ margin: "0 0 20px" }}>
    <h3>Member change requests ({items.length})</h3>
    <p>Nothing changes on the member's record until you approve.</p>
    {decided && <p role="status" className="aea-self__notice">The request from your email is already decided or withdrawn.</p>}
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    <div className="aea-self__list">{items.map((item) => <article className="aea-self__card" key={item.id} id={`change-${item.id}`} tabIndex={-1} style={item.id === wanted ? { borderColor: "#c8a04a", borderWidth: 3 } : undefined}>
      <h4>{changeFieldLabels[item.field]}</h4>
      <p><strong>{item.fullName}</strong> ({item.memberNo}), {new Date(item.createdAt).toLocaleDateString("en-GB")}</p>
      <p>Reason: {item.reason}</p>
      <div className="aea-self__grid">{version(item, item.oldValue, "Old, on record now")}{version(item, item.newValue, isDocumentField(item.field) ? "New, uploaded by the member" : "New, asked by the member")}</div>
      {rejecting === item.id && <label style={{ marginTop: 14 }}>Reason for the member<input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>}
      <div className="aea-self__actions" style={{ marginTop: 14 }}>{rejecting === item.id
        ? <><button type="button" className="aea-self__button" disabled={!!busy} onClick={() => void review(item, "rejected")}>Confirm</button><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => { setRejecting(""); setNote(""); setError(""); }}>Cancel</button></>
        : <><button type="button" className="aea-self__button" disabled={!!busy} onClick={() => void review(item, "approved")}>Approve change</button><button type="button" className="aea-self__button aea-self__button--plain" disabled={!!busy} onClick={() => { setRejecting(item.id); setNote(""); }}>Do not approve</button><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => onOpenProfile(item.memberId)}>Open member profile</button></>}</div>
    </article>)}</div>
  </section>;
}
