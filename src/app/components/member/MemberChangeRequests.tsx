// GOV-01/03/09: documents and identity details of a decided record are read-only for the member.
// A change is a request; the office compares old and new before anything on the record changes.
import { useEffect, useState } from "react";
import type { Member } from "../../lib/memberStore";
import { apiClient } from "../../lib/apiClient";
import { openDocument } from "../../lib/openDocument";
import { uploadFile } from "../../lib/upload";
import { OtherChoice, unresolvedOther } from "../ui/OtherChoice";
import { changeFieldLabels, fetchMyChanges, isDocumentField, sendChange, withdrawChange, type ChangeField, type OwnChange } from "../../lib/memberChangeStore";
import "../../../styles/member-self-service.css";

const DOCUMENTS: ChangeField[] = ["photoUrl", "cnicFrontUrl", "cnicBackUrl"];
const DETAILS: ChangeField[] = ["fullName", "fatherName", "cnic", "dob"];
const REASONS = { photo: ["New photo", "Present photo is old or unclear"], cnic: ["CNIC expired, new card issued", "Present copy is unclear", "Wrong file was uploaded"] };
const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

function useChanges() {
  const [changes, setChanges] = useState<OwnChange[]>([]);
  const [error, setError] = useState("");
  const load = async () => { try { setChanges(await fetchMyChanges()); } catch (e: any) { setError(e?.message || "Your requests could not be loaded."); } };
  useEffect(() => { void load(); }, []);
  return { changes, load, error, setError };
}

function RequestState({ change, busy, onWithdraw }: { change?: OwnChange; busy: boolean; onWithdraw: (id: string) => void }) {
  if (change?.status === "pending") return <div style={{ marginTop: 12 }}>
    <span className="aea-self__status" style={{ background: "#fef9c3", color: "#854d0e" }}>Change waiting for approval</span>
    <div className="aea-self__actions" style={{ marginTop: 10 }}>
      {isDocumentField(change.field) && <button type="button" className="aea-self__button aea-self__button--plain" onClick={() => void openDocument(change.newValue)}>View new file</button>}
      <button type="button" className="aea-self__button aea-self__button--plain" disabled={busy} onClick={() => onWithdraw(change.id)}>Withdraw</button>
    </div>
  </div>;
  if (change?.status === "rejected") return <p style={{ color: "#991b1b" }}>Last request not approved{change.reviewNote ? `: ${change.reviewNote}` : "."}</p>;
  return null;
}

export function ApprovedDocuments({ member, onChanged }: { member: Member; onChanged: () => Promise<void> | void }) {
  const { changes, load, error, setError } = useChanges();
  const [editing, setEditing] = useState<ChangeField | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const extra = member.additionalPhotos || [];
  const receiptSettled = ["received", "verified", "recorded"].includes(member.paymentStatus || "");

  const run = async (work: () => Promise<void>, done: string) => {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try { await work(); setMessage(done); } catch (e: any) { setError(e?.message || "This could not be saved. Please try again."); }
    finally { setBusy(false); }
  };
  const submit = () => {
    if (!editing) return;
    if (!file) return setError("Choose the new file first.");
    if (unresolvedOther(reason) || reason.trim().length < 5) return setError("Select or write the reason for the change.");
    void run(async () => { await sendChange(editing, await uploadFile(file, `member-${editing}`), reason.trim()); setEditing(null); await load(); }, "Sent to the office. Your present document stays until they approve the new one.");
  };
  const withdraw = (id: string) => void run(async () => { await withdrawChange(id); await load(); }, "Request withdrawn.");
  const savePatch = (body: object) => apiClient(`/members/${member.id}`, { method: "PATCH", body: JSON.stringify(body) });
  const addMore = (chosen?: File) => { if (chosen) void run(async () => { await savePatch({ additionalPhotos: [...extra, await uploadFile(chosen, "member-additional-document")] }); await onChanged(); }, "Document added."); };
  const addReceipt = (chosen?: File) => { if (chosen) void run(async () => { await savePatch({ paymentProofUrl: await uploadFile(chosen, "member-paymentProofUrl") }); await onChanged(); }, "Receipt sent to Finance for checking."); };

  return <div className="aea-self">
    <p style={{ margin: "0 0 16px" }}>Your membership is approved, so these documents are locked. If your CNIC has expired or you have a new photo, upload the new one here. The old one stays until the office checks and approves the new one.</p>
    {message && <p role="status" className="aea-self__notice">{message}</p>}
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    <div className="aea-self__grid">
      {DOCUMENTS.map((field) => { const url = String(member[field as keyof Member] || ""); const change = changes.find((c) => c.field === field); return <section className={`aea-self__card${editing === field ? " aea-self__wide" : ""}`} key={field}>
        <h4>{changeFieldLabels[field]}</h4>
        {!url && <p className="aea-self__muted">Not on record yet.</p>}
        {editing === field ? <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div className="aea-self__grid"><label>New file<input type="file" accept={field === "photoUrl" ? "image/jpeg,image/png,image/webp" : ACCEPT} onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
            <div><span style={{ display: "block", color: "#1a4d2e", fontWeight: 700 }}>Reason for the change</span><OtherChoice label="Reason for the change" value={reason} options={field === "photoUrl" ? REASONS.photo : REASONS.cnic} maxLength={300} onChange={setReason} /></div></div>
          <div className="aea-self__actions"><button className="aea-self__button" disabled={busy}>{busy ? "Sending…" : "Send request"}</button><button type="button" className="aea-self__button aea-self__button--plain" disabled={busy} onClick={() => setEditing(null)}>Cancel</button></div>
        </form> : <>
          <RequestState change={change} busy={busy} onWithdraw={withdraw} />
          <div className="aea-self__actions" style={{ marginTop: 12 }}>
            {url && <button type="button" className="aea-self__button aea-self__button--plain" onClick={() => void openDocument(url)}>{change?.status === "pending" ? "View present file" : "View"}</button>}
            {change?.status !== "pending" && <button type="button" className="aea-self__button aea-self__button--plain" disabled={busy} onClick={() => { setEditing(field); setFile(null); setReason(""); setError(""); setMessage(""); }}>{url ? "Upload a new one" : "Upload"}</button>}
          </div>
        </>}
      </section>; })}
      <section className="aea-self__card">
        <h4>Payment receipt</h4>
        <p className="aea-self__muted">{receiptSettled ? "Payment is settled, so the receipt is locked." : "Finance checks each receipt you send."}</p>
        <div className="aea-self__actions" style={{ marginTop: 12 }}>
          {member.paymentProofUrl && <button type="button" className="aea-self__button aea-self__button--plain" onClick={() => void openDocument(member.paymentProofUrl!)}>View</button>}
          {!receiptSettled && <label className="aea-self__button aea-self__button--plain aea-self__file">Send a receipt<input type="file" accept={ACCEPT} disabled={busy} onChange={(e) => { addReceipt(e.target.files?.[0]); e.target.value = ""; }} /></label>}
        </div>
      </section>
    </div>
    <section className="aea-self__section">
      <h4>More documents</h4>
      <p>Add another supporting document. It is kept along with the ones above and replaces nothing.</p>
      <div className="aea-self__actions" style={{ marginTop: 12 }}>
        {extra.map((url, index) => <button type="button" key={url} className="aea-self__button aea-self__button--plain" onClick={() => void openDocument(url)}>View document {index + 1}</button>)}
        {extra.length < 20 && <label className="aea-self__button aea-self__file">{busy ? "Please wait…" : "Add a document"}<input type="file" accept={ACCEPT} disabled={busy} onChange={(e) => { addMore(e.target.files?.[0]); e.target.value = ""; }} /></label>}
      </div>
    </section>
  </div>;
}

export function DetailCorrection({ member }: { member: Member }) {
  const { changes, load, error, setError } = useChanges();
  const [field, setField] = useState<ChangeField>("fullName");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const waiting = changes.filter((c) => !isDocumentField(c.field) && c.status === "pending");
  const act = async (work: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try { await work(); setMessage(done); await load(); } catch (e: any) { setError(e?.message || "The request could not be sent. Please try again."); }
    finally { setBusy(false); }
  };
  return <details className="aea-self aea-self__card" style={{ marginTop: 28 }} open={waiting.length > 0 || undefined}>
    <summary style={{ minHeight: 32, cursor: "pointer", color: "#1a4d2e", fontWeight: 700 }}>Correct your name, CNIC number or date of birth</summary>
    <p>These are locked after approval. Send the correct detail and the office will check it.</p>
    {waiting.map((change) => <div key={change.id} className="aea-self__card" style={{ marginTop: 12 }}><strong>{changeFieldLabels[change.field]}:</strong> {change.newValue}<RequestState change={change} busy={busy} onWithdraw={(id) => void act(() => withdrawChange(id), "Request withdrawn.")} /></div>)}
    <form onSubmit={(e) => { e.preventDefault(); void act(async () => { await sendChange(field, value.trim(), reason.trim()); setValue(""); setReason(""); }, "Request sent. Your record stays as it is until the office approves."); }}>
      <div className="aea-self__grid">
        <label>What needs correcting?<select value={field} onChange={(e) => { setField(e.target.value as ChangeField); setValue(""); }}>{DETAILS.map((key) => <option key={key} value={key}>{changeFieldLabels[key]}</option>)}</select></label>
        <label>Correct {changeFieldLabels[field].replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}<input required type={field === "dob" ? "date" : "text"} value={value} maxLength={100} placeholder={field === "cnic" ? "12345-1234567-1" : ""} onChange={(e) => setValue(e.target.value)} /></label>
        <label className="aea-self__wide">Reason<input required minLength={5} maxLength={500} value={reason} placeholder="For example: spelling is wrong" onChange={(e) => setReason(e.target.value)} /></label>
      </div>
      <p className="aea-self__muted">On record now: {String(member[field as keyof Member] || "nothing")}</p>
      <div className="aea-self__actions"><button className="aea-self__button" disabled={busy}>{busy ? "Sending…" : "Send request"}</button></div>
    </form>
    {message && <p role="status" className="aea-self__notice">{message}</p>}
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
  </details>;
}
