// GOV-03/04/09: one guided list for the office, from the first phone call to closing the file.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { apiClient } from "../../lib/apiClient";
import { MatrimonialProfile, updateMatrimonial, updateMatrimonialStatus } from "../../lib/matrimonialStore";
import { ReferenceCheckPanel } from "./ReferenceCheckPanel";
import { Stars } from "../matrimonial/OutcomeForm";

const GREEN = "#1a4d2e";
const REFERENCE_DONE = ["verified", "partially_verified", "unable_to_verify", "discrepancy_identified"];
export const REPORTS: Record<string, string> = { married_anjuman: "Marriage through the Anjuman · انجمن کے ذریعے شادی", married_other: "Marriage from another source · کسی اور ذریعے سے شادی", stop_searching: "No longer looking · اب رشتہ نہیں دیکھ رہے" };
const CLOSINGS = [
  { value: "married_anjuman", label: "Marriage through the Anjuman · انجمن کے ذریعے شادی", outcome: "married_reported", source: "anjuman" },
  { value: "married_other", label: "Marriage from another source · کسی اور ذریعے سے شادی", outcome: "married_reported", source: "other" },
  { value: "withdrawn", label: "Family withdrew · خاندان نے فائل واپس لی", outcome: "withdrawn" },
  { value: "no_suitable_match", label: "No suitable match · مناسب رشتہ نہیں ملا", outcome: "no_suitable_match" },
  { value: "other", label: "Other reason · کوئی اور وجہ", outcome: "other" },
];

export function MatrimonialOfficeSteps({ profile, role, unsaved }: { profile: MatrimonialProfile; role: string; unsaved: boolean }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const data = profile.profileData || {}, consent = data.officeConsent, guardian = profile.applicationSource === "guardian_service";
  const refs: any[] = Array.isArray(data.references) ? data.references : [], checked = refs.filter(r => REFERENCE_DONE.includes(r?.verificationStatus)).length;
  const identity = ["identity_checked", "committee_verified"].includes(profile.verificationStatus || "");
  const consentOk = guardian ? consent?.agreed === true && profile.candidateConsent === true : profile.applicationSource === "self_service" && profile.candidateConsent === true;
  const paid = profile.feeAmount === 0 || ["verified", "received"].includes(profile.paymentStatus || ""), approved = profile.status === "approved";
  const run = async (work: () => Promise<unknown>) => {
    if (unsaved) { setError("Save your changes first. · پہلے تبدیلیاں محفوظ کریں۔"); return; }
    setBusy(true); setError("");
    try { await work(); window.location.reload(); } catch (e: any) { setError(e?.message || "Could not save. Please try again."); setBusy(false); }
  };
  return <section aria-label="Office steps" style={{ background: "white", border: "1px solid #c9d8ce", borderRadius: 12, padding: 18, marginBottom: 14 }}>
    <h2 style={{ fontSize: 21, color: GREEN, margin: 0 }}>What to do with this file · اس فائل پر کیا کرنا ہے</h2>
    <p lang="ur" dir="rtl" style={ur}>اوپر سے نیچے ایک ایک قدم مکمل کریں۔ فیس کا معاملہ الگ ہے، اسے فنانس دیکھتا ہے۔</p>
    {error && <p role="alert" style={{ ...text, background: "#fee2e2", color: "#8f1d12", padding: 12, borderRadius: 8 }}>{error}</p>}
    {data.outcomeReport && profile.isActive !== false && <div role="status" style={{ ...text, background: "#fff8e6", border: "1px solid #e0c476", padding: 12, borderRadius: 8 }}><strong>The family sent an update:</strong> {REPORTS[data.outcomeReport.result]}{data.outcomeReport.rating ? <> <Stars value={data.outcomeReport.rating}/></> : null}{data.outcomeReport.comment ? <><br/>“{String(data.outcomeReport.comment)}”</> : null}<br/>Please check it and close the file in step 7.</div>}

    <Step n={1} done={consentOk} title="Candidate agrees · امیدوار کی رضامندی">
      {!guardian ? <p style={text}>{consentOk ? "The candidate filled and agreed to this form personally." : "The candidate's own consent is not recorded. See the approval checklist below."}</p>
        : consent && consentOk ? <p style={text}>The office spoke to the candidate {consent.method === "phone" ? "by phone" : "in person"} on {new Date(consent.at).toLocaleDateString("en-GB")}. Short introduction may be shared: <strong>{consent.shareIntroduction ? "Yes" : "No"}</strong>.</p>
        : <ConsentCall profile={profile} busy={busy} onSave={body => run(() => apiClient("/matrimonial/" + encodeURIComponent(profile.id) + "/candidate-consent", { method: "POST", body: JSON.stringify({ ...body, expectedUpdatedAt: profile.updatedAt }) }))}/>}
    </Step>

    <Step n={2} done={refs.length >= 2 && checked === refs.length} title={`References checked: ${checked} of ${refs.length} · حوالہ جات`}>
      <p lang="ur" dir="rtl" style={ur}>ہر حوالے کو فون کریں، پوچھیں کہ وہ خاندان کو کیسے جانتے ہیں، پھر نتیجہ درج کریں۔</p>
      {refs.length < 2 && <p style={text}>Two references are not saved yet. Ask the family to open the form and add them.</p>}
      {refs.map((r, i) => <p key={i} style={{ ...text, overflowWrap: "anywhere" }}><strong>{r.name}</strong> · {r.profession} · {r.city || r.address} · <a href={"tel:" + String(r.phone || "").replace(/[^\d+]/g, "")} style={{ color: GREEN, fontWeight: 700 }}>{r.phone}</a></p>)}
      <ReferenceCheckPanel profileId={profile.id} updatedAt={String(profile.updatedAt)} references={refs}/>
    </Step>

    <Step n={3} done={identity} title="CNIC and details checked · شناختی کارڈ اور معلومات">
      {identity ? <p style={text}>Recorded: {String(profile.verificationStatus).replace(/_/g, " ")}.</p> : <>
        <p style={text}>Open the office file. Compare the photo, name and age with the CNIC. <Link to={`/admin/matrimonial/print/${profile.id}`} style={{ color: GREEN, fontWeight: 700 }}>Open office file</Link></p>
        <NoteAction label="What did you check? · کیا دیکھا؟" button="Details are correct · معلومات درست ہیں" disabled={busy || !consentOk} hint={consentOk ? "" : "Complete step 1 first."}
          onRun={note => run(() => updateMatrimonialStatus(profile.id, profile.status || "pending", undefined, note, "identity_checked", profile.updatedAt))}/></>}
    </Step>

    <Step n={4} done={paid} title="Fee (separate) · فیس الگ معاملہ ہے">
      <p style={text}>{profile.feeAmount === 0 ? "This file is free." : <>PKR {Number(profile.feeAmount || 0).toLocaleString("en-PK")} · {profile.paymentStatus || "pending"} · family chose: {data.declaration?.timing === "later" ? "pay later" : data.declaration?.timing === "now" ? "pay now" : "not recorded"}.</>} An unpaid fee does not stop steps 1 to 6 unless the approved fee policy asks for payment first. It must be settled before closing.</p>
    </Step>

    <Step n={5} done={approved} title="Approve · منظوری">
      {approved ? <p style={text}>The file is approved.</p> : <>
        {(profile.approvalBlockers || []).length > 0 && <ul style={{ ...text, paddingInlineStart: 22, listStyle: "disc" }}>{profile.approvalBlockers!.map(b => <li key={b}>{b}</li>)}</ul>}
        {refs.length >= 2 && checked < refs.length && <p style={{ ...text, color: "#7a4b00", fontWeight: 700 }}>Not all references are checked. Please finish step 2 before you approve.</p>}
        <NoteAction label="Reason for approval · منظوری کی وجہ" button="Approve file · منظور کریں" disabled={busy || !Array.isArray(profile.approvalBlockers) || profile.approvalBlockers.length > 0}
          onRun={note => run(() => updateMatrimonialStatus(profile.id, "approved", undefined, note, undefined, profile.updatedAt))}/></>}
    </Step>

    <Step n={6} done={approved && profile.showOnPortal === true} title="Show for matching · رشتوں میں شامل کریں">
      <p style={text}>{profile.showOnPortal ? "Families can now find this file as a small profile without name, photo or phone number." : "Until you press this button, no other family can find this file."} {profile.privacyData?.shareGroup === true ? "Sharing in WhatsApp groups and on the website is allowed." : "Sharing in groups and on the website is not allowed."}</p>
      {approved && profile.isActive !== false && <button type="button" disabled={busy} style={profile.showOnPortal ? plain : main} onClick={() => run(() => updateMatrimonial(profile.id, { showOnPortal: !profile.showOnPortal, expectedUpdatedAt: profile.updatedAt }))}>{profile.showOnPortal ? "Hide this file · چھپائیں" : "Show for matching · دکھائیں"}</button>}
    </Step>

    <Step n={7} done={profile.isActive === false} title="Close the file · فائل بند کریں">
      {profile.isActive === false ? <p style={text}>Closed{data.closure ? <>: <strong>{closingLabel(data.closure)}</strong> on {new Date(data.closure.at).toLocaleDateString("en-GB")}</> : null}. {data.outcomeReport?.rating ? <>Family rating: <Stars value={data.outcomeReport.rating}/></> : "The family can still give a rating from their Matrimonial page."}</p>
        : <CloseFile profile={profile} role={role} busy={busy} onRun={run}/>}
    </Step>
  </section>;
}
export const closingLabel = (c: any) => (CLOSINGS.find(x => x.outcome === c?.outcome && (x.source || null) === (c?.source || null)) || CLOSINGS.find(x => x.outcome === c?.outcome))?.label || String(c?.outcome || "Closed").replace(/_/g, " ");

function ConsentCall({ profile, busy, onSave }: { profile: MatrimonialProfile; busy: boolean; onSave: (b: Record<string, unknown>) => void }) {
  const [method, setMethod] = useState("phone"), [answer, setAnswer] = useState(""), [share, setShare] = useState(""), [note, setNote] = useState(""), [spoke, setSpoke] = useState(false);
  const phone = String(profile.profileData?.guardian?.candidatePhone || profile.contact || ""), ready = spoke && answer && (answer === "refused" || share) && note.trim().length >= 5;
  return <div>
    <p style={text}>A family member sent this form for: <strong>{profile.relationToCandidate}</strong>. Please speak to <strong>{profile.name}</strong> directly: <a href={"tel:" + phone.replace(/[^\d+]/g, "")} style={{ color: GREEN, fontWeight: 800 }}>{phone}</a></p>
    <p lang="ur" dir="rtl" style={ur}>یہ فارم گھر والوں نے بھیجا ہے۔ امیدوار سے خود بات کریں اور پوچھیں: کیا آپ کی عمر ۱۸ سال یا زیادہ ہے؟ کیا آپ اپنی مرضی سے یہ رشتہ تلاش کروانا چاہتے / چاہتی ہیں؟ کیا آپ کا مختصر تعارف، نام اور تصویر کے بغیر، گروپس اور ویب سائٹ پر دے سکتے ہیں؟</p>
    <Choice name="method" label="How did you speak? · بات کیسے ہوئی؟" value={method} onChange={setMethod} options={[["phone", "By phone · فون پر"], ["in_person", "In person · سامنے"]]}/>
    <Choice name="answer" label="Candidate's answer · امیدوار کا جواب" value={answer} onChange={setAnswer} options={[["agreed", "Agrees · راضی ہے"], ["refused", "Does not agree · راضی نہیں"]]}/>
    {answer === "agreed" && <Choice name="share" label="May we share the short introduction? · کیا مختصر تعارف دے سکتے ہیں؟" value={share} onChange={setShare} options={[["yes", "Yes · جی ہاں"], ["no", "No · جی نہیں"]]}/>}
    {answer === "refused" && <p style={{ ...text, color: "#8f1d12", fontWeight: 700 }}>The file will be rejected and will not be shown to anyone.</p>}
    <label style={lab}>Short note · مختصر نوٹ<input style={field} maxLength={500} value={note} onChange={e => setNote(e.target.value)}/></label>
    <label style={tick}><input type="checkbox" style={box} checked={spoke} onChange={e => setSpoke(e.target.checked)}/><span>I spoke to the candidate, not only to the family. · میں نے خود امیدوار سے بات کی ہے، صرف گھر والوں سے نہیں۔</span></label>
    <button type="button" disabled={busy || !ready} style={{ ...main, opacity: busy || !ready ? .5 : 1 }} onClick={() => onSave({ method, answer, spokeToCandidate: true, shareIntroduction: answer === "agreed" && share === "yes", note: note.trim() })}>Save answer · جواب محفوظ کریں</button>
  </div>;
}

function CloseFile({ profile, role, busy, onRun }: { profile: MatrimonialProfile; role: string; busy: boolean; onRun: (w: () => Promise<unknown>) => void }) {
  const reported = profile.profileData?.outcomeReport?.result;
  const [kind, setKind] = useState(reported === "stop_searching" ? "withdrawn" : reported || ""), [checked, setChecked] = useState(false), [reason, setReason] = useState("");
  const [due, setDue] = useState<number | null>(null);
  useEffect(() => { let live = true; apiClient<{ due: number }>("/matrimonial/" + encodeURIComponent(profile.id) + "/balance").then(b => live && setDue(b.due)).catch(() => {}); return () => { live = false; }; }, [profile.id]);
  const choice = CLOSINGS.find(c => c.value === kind), owes = Boolean(due), blocked = owes && role !== "super_admin", ready = choice && checked && !blocked && (!owes || reason.trim().length >= 5);
  const close = () => onRun(async () => {
    const office = await apiClient<{ reviews: { version: string }[] }>("/matrimonial/" + encodeURIComponent(profile.id) + "/office");
    await apiClient("/matrimonial/" + encodeURIComponent(profile.id) + "/reviews", { method: "POST", body: JSON.stringify({ outcome: choice!.outcome, nextStep: "closed", nextDate: "", evidence: reported ? "family-report" : "office-record", version: office.reviews?.[0]?.version || "", authorised: true, ...(choice!.source ? { marriageSource: choice!.source } : {}), ...(owes ? { debtOverride: true, overrideReason: reason.trim() } : {}) }) });
  });
  return <div>
    <p lang="ur" dir="rtl" style={ur}>شادی ہو جائے، یا خاندان رشتہ دیکھنا بند کر دے، تب فائل بند کریں۔ بند فائل ہر جگہ سے ہٹ جاتی ہے مگر ریکارڈ محفوظ رہتا ہے۔</p>
    <label style={lab}>How did it end? · نتیجہ کیا ہوا؟<select style={field} value={kind} onChange={e => setKind(e.target.value)}><option value="">Select · منتخب کریں</option>{CLOSINGS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
    {owes && <p style={{ ...text, color: "#7a4b00", fontWeight: 700 }}>PKR {due!.toLocaleString("en-PK")} is still unpaid. {blocked ? "Only the Super Admin can close it before payment." : "The balance stays due after closing. Write the reason."}</p>}
    {owes && !blocked && <label style={lab}>Reason · وجہ<input style={field} maxLength={200} value={reason} onChange={e => setReason(e.target.value)}/></label>}
    <label style={tick}><input type="checkbox" style={box} checked={checked} onChange={e => setChecked(e.target.checked)}/><span>I confirmed this with the family. · میں نے خاندان سے تصدیق کر لی ہے۔</span></label>
    <button type="button" disabled={busy || !ready} style={{ ...main, background: "#8f1d12", opacity: busy || !ready ? .5 : 1 }} onClick={close}>Close this file · فائل بند کریں</button>
  </div>;
}

function NoteAction({ label, button, disabled, hint, onRun }: { label: string; button: string; disabled: boolean; hint?: string; onRun: (note: string) => void }) {
  const [note, setNote] = useState(""), off = disabled || note.trim().length < 5;
  return <div><label style={lab}>{label}<input style={field} maxLength={1500} value={note} onChange={e => setNote(e.target.value)}/></label>{hint && <p style={{ ...text, color: "#7a4b00" }}>{hint}</p>}<button type="button" disabled={off} style={{ ...main, opacity: off ? .5 : 1 }} onClick={() => onRun(note.trim())}>{button}</button></div>;
}
function Choice({ name, label, value, onChange, options }: { name: string; label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return <fieldset style={{ border: 0, padding: 0, margin: "12px 0 0", minWidth: 0 }}><legend style={{ ...lab, margin: 0 }}>{label}</legend><div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>{options.map(([v, l]) => <label key={v} style={{ display: "flex", gap: 9, alignItems: "center", border: `1px solid ${value === v ? GREEN : "#8fa698"}`, background: value === v ? "#e6f1ea" : "white", borderRadius: 9, padding: "10px 14px", minHeight: 48, boxSizing: "border-box", fontSize: 16, cursor: "pointer" }}><input type="radio" name={name} style={{ width: 20, height: 20 }} checked={value === v} onChange={() => onChange(v)}/>{l}</label>)}</div></fieldset>;
}
function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children: React.ReactNode }) {
  return <details open={!done} style={{ borderTop: "1px solid #dfe8e2", padding: "4px 0" }}><summary style={{ cursor: "pointer", display: "flex", gap: 12, alignItems: "center", minHeight: 48, fontSize: 18, fontWeight: 800, color: GREEN }}><span style={{ width: 32, height: 32, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", background: done ? "#16803c" : "#fff8e6", color: done ? "white" : "#7a4b00", border: `2px solid ${done ? "#16803c" : "#e0c476"}` }}>{done ? "✓" : n}</span>{title}</summary><div style={{ paddingInlineStart: "min(44px,4vw)", paddingBottom: 12 }}>{children}</div></details>;
}
const text: React.CSSProperties = { fontSize: 16, lineHeight: 1.65, color: "#2f3d35", margin: "8px 0" };
const ur: React.CSSProperties = { fontSize: 18, lineHeight: 1.95, color: "#2f3d35", margin: "6px 0" };
const lab: React.CSSProperties = { display: "block", fontSize: 16, fontWeight: 700, color: GREEN, marginTop: 12 };
const field: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 5, border: "1px solid #8fa698", borderRadius: 9, padding: "11px 12px", minHeight: 48, fontSize: 16, background: "white", color: "#1f2b24", fontWeight: 400 };
const tick: React.CSSProperties = { display: "flex", gap: 12, alignItems: "flex-start", margin: "14px 0", fontSize: 16, lineHeight: 1.6, cursor: "pointer", color: "#1f2b24" };
const box: React.CSSProperties = { width: 24, height: 24, flexShrink: 0 };
const main: React.CSSProperties = { border: 0, borderRadius: 9, background: GREEN, color: "white", padding: "12px 18px", minHeight: 48, fontSize: 16, fontWeight: 800, cursor: "pointer", marginTop: 10 };
const plain: React.CSSProperties = { ...main, background: "white", color: GREEN, border: `1px solid ${GREEN}` };
