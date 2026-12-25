// GOV-03/04/09: one guided list for the office, from the first phone call to closing the file.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { apiClient } from "../../lib/apiClient";
import { MatrimonialProfile, paymentLabel, updateMatrimonial, updateMatrimonialStatus } from "../../lib/matrimonialStore";
import { galleryOf } from "../matrimonial/CandidatePhotos";
import { SecureMatrimonialImage } from "../SecureMatrimonialImage";
import { Stars } from "../matrimonial/OutcomeForm";

const GREEN = "#1a4d2e";
const checkPhoto = (id: string, url: string, ok: boolean) => apiClient("/matrimonial/" + encodeURIComponent(id) + "/photo-check", { method: "POST", body: JSON.stringify({ url, ok }) });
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
  const refs: any[] = Array.isArray(data.references) ? data.references : [];
  const identity = ["identity_checked", "committee_verified"].includes(profile.verificationStatus || "");
  const office = profile.applicationSource === "admin_manual";
  const consentOk = office ? consent?.agreed === true && profile.candidateConsent === true : guardian ? consent?.agreed !== false && (data.familyConsent?.agreed === true || consent?.agreed === true) && profile.candidateConsent === true : profile.applicationSource === "self_service" && profile.candidateConsent === true;
  const member = data.noApproval?.kind === "member", paid = profile.feeAmount === 0 || ["verified", "received"].includes(profile.paymentStatus || ""), approved = profile.status === "approved";
  const run = async (work: () => Promise<unknown>) => {
    if (unsaved) { setError("Save your changes first. · پہلے تبدیلیاں محفوظ کریں۔"); return; }
    setBusy(true); setError("");
    try { await work(); window.location.reload(); } catch (e: any) { setError(e?.message || "Could not save. Please try again."); setBusy(false); }
  };
  // Verification blockers disappear with the CNIC check itself, so they are not listed as problems here.
  const blockers = (profile.approvalBlockers || []).filter(b => identity || !b.startsWith("Complete official identity"));
  const newPhotos = galleryOf(data).filter(g => !g.checked), checkAll = async () => { for (const g of newPhotos) await checkPhoto(profile.id, g.url, true); };
  const approve = async (extra: string, show: boolean) => {
    const day = new Date().toISOString().slice(0, 16).replace("T", " "), more = extra ? " " + extra : "";
    let current = profile, done = false;
    try {
      if (!identity) { current = await updateMatrimonialStatus(current.id, current.status || "pending", undefined, `CNIC name, photo and age match the form. ${day}.${more}`, "identity_checked", current.updatedAt); done = true; }
      if (current.status !== "approved") { current = await updateMatrimonialStatus(current.id, "approved", undefined, `Approved after CNIC match. ${day}.${more}`, undefined, current.updatedAt); done = true; }
      if (show && !current.showOnPortal) await updateMatrimonial(current.id, { showOnPortal: true, expectedUpdatedAt: current.updatedAt });
      await checkAll();
    } catch (e: any) { if (!done) throw e; window.alert("Saved in part. " + (e?.message || "Please check the file and try again.")); }
  };
  return <section aria-label="Office steps" style={{ background: "white", border: "1px solid #c9d8ce", borderRadius: 12, padding: 18, marginBottom: 14 }}>
    <h2 style={{ fontSize: 21, color: GREEN, margin: 0 }}>What to do with this file · اس فائل پر کیا کرنا ہے</h2>
    <p lang="ur" dir="rtl" style={ur}>انجمن کا کام خاندانوں کو جوڑنا ہے۔ صرف شناختی کارڈ کو فارم سے ملائیں، پھر منظور کریں۔ دو حوالہ جات درج ہوں، مگر ان کو فون کرنا لازمی نہیں۔ دوسری فیملی خود تسلی کرے گی۔</p>
    {error && <p role="alert" style={{ ...text, background: "#fee2e2", color: "#8f1d12", padding: 12, borderRadius: 8 }}>{error}</p>}
    {data.outcomeReport && profile.isActive !== false && <div role="status" style={{ ...text, background: "#fff8e6", border: "1px solid #e0c476", padding: 12, borderRadius: 8 }}><strong>The family sent an update:</strong> {REPORTS[data.outcomeReport.result]}{data.outcomeReport.rating ? <> <Stars value={data.outcomeReport.rating}/></> : null}{data.outcomeReport.comment ? <><br/>“{String(data.outcomeReport.comment)}”</> : null}<br/>Please check it and close the file in step 4.</div>}

    {galleryOf(data).length > 0 && <div style={{ borderTop: "1px solid #dfe8e2", padding: "10px 0" }}><strong style={{ fontSize: 18, color: GREEN }}>Extra photos · مزید تصویریں</strong><p style={text}>Look at the photos once. Approving the file also marks them as checked.</p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>{galleryOf(data).map((g, i) => <div key={g.url} style={{ width: 170, border: "1px solid #c9d8ce", borderRadius: 10, padding: 10 }}><SecureMatrimonialImage src={g.url} alt={`Extra photo ${i + 1}`} style={{ width: 150, height: 170, objectFit: "cover", borderRadius: 8 }}/><div style={{ fontSize: 15, marginTop: 6 }}>{g.show === "both" ? "Family agrees to show it" : "Family does not agree"}</div>
        {g.checked && <div style={{ fontSize: 16, fontWeight: 700, color: GREEN }}>✓ Checked</div>}
        <button type="button" disabled={busy} style={{ ...plain, color: "#8f1d12", borderColor: "#8f1d12" }} onClick={() => { if (window.confirm("Remove this photo from the file?")) void run(() => checkPhoto(profile.id, g.url, false)); }}>Remove · ہٹائیں</button></div>)}</div>{newPhotos.length > 0 && <button type="button" disabled={busy} style={main} onClick={() => run(checkAll)}>All photos are fine · سب تصویریں ٹھیک ہیں</button>}</div>}

    {office && !consentOk && profile.isActive !== false && <div style={{ ...text, border: "2px solid #e0c476", background: "#fff8e6", borderRadius: 10, padding: 14 }}><strong>First: does the candidate agree? · پہلے: کیا امیدوار راضی ہے؟</strong><br/>Until you answer, this file stays hidden and cannot be approved.<OfficeConsent busy={busy} onSave={(told, share) => run(() => apiClient("/matrimonial/" + encodeURIComponent(profile.id) + "/candidate-consent", { method: "POST", body: JSON.stringify({ method: "in_person", answer: "agreed", spokeToCandidate: told === "candidate", shareIntroduction: share, note: told === "candidate" ? "The officer asked the candidate." : "The family told the officer that the candidate agrees.", expectedUpdatedAt: profile.updatedAt }) }))}/></div>}

    <Step n={1} done={approved && (identity || member)} title="Match CNIC and approve · شناختی کارڈ ملائیں اور منظور کریں">
      {member && approved && !identity && <p style={{ ...text, background: "#e6f1ea", borderRadius: 8, padding: 12 }}><strong>This file is from an Anjuman member. It needs no approval and is open already.</strong> Match the CNIC only if you want to give it the “Verified” mark. · یہ ممبر کی فائل ہے، منظوری کی ضرورت نہیں۔</p>}
      {approved && identity ? <p style={text}>CNIC matched and the file is approved.</p> : <>
        <p style={text}>Compare the <strong>name, photo and age</strong> on the CNIC with this form: <strong>{profile.name}</strong>, {profile.age} years. <Link to={`/admin/matrimonial/print/${profile.id}`} style={{ color: GREEN, fontWeight: 700 }}>Open CNIC and office file</Link></p>
        <p style={text}>Filled by: <strong>{office ? "the office" : guardian ? `${data.familyConsent?.relation || "family"} of the candidate` : "the candidate"}</strong>. {office ? "" : <>Declaration accepted: <strong>{data.declaration?.affidavit?.signerName || "not recorded"}</strong>.</>} References given: <strong>{refs.length}</strong>.</p>
        {blockers.length > 0 && <ul style={{ ...text, paddingInlineStart: 22, listStyle: "disc" }}>{blockers.map(b => <li key={b}>{b}</li>)}</ul>}
        <CheckApprove disabled={busy || !consentOk || blockers.length > 0 || !Array.isArray(profile.approvalBlockers)} onRun={(note, show) => run(() => approve(note, show))}/></>}
    </Step>

    <Step n={2} done={profile.showOnPortal === true} title="Small profile: show or hide · دکھائیں یا چھپائیں">
      <p style={text}>{profile.showOnPortal ? `Families can find this file as a small profile without name, photo or phone number.` : "This file is hidden. No other family can find it."} {profile.privacyData?.shareGroup === true ? "Sharing in WhatsApp groups and on the website is allowed." : "Sharing in groups and on the website is not allowed."}</p>
      {!approved && profile.status !== "rejected" && <p style={text}>First approve the file in step 1. Then you can show it.</p>}{approved && profile.isActive !== false && <button type="button" disabled={busy} style={profile.showOnPortal ? plain : main} onClick={() => run(() => updateMatrimonial(profile.id, { showOnPortal: !profile.showOnPortal, expectedUpdatedAt: profile.updatedAt }))}>{profile.showOnPortal ? "Hide this file · چھپائیں" : "Show for matching · دکھائیں"}</button>}
    </Step>

    <Step n={3} done={paid} title="Fee (separate) · فیس الگ معاملہ ہے">
      <p style={text}>{profile.feeAmount === 0 ? "This file is free. No payment is required and nothing waits for Finance." : <>PKR {Number(profile.feeAmount || 0).toLocaleString("en-PK")} · {paymentLabel(profile)} · family chose: {data.declaration?.timing === "later" ? "pay later" : data.declaration?.timing === "now" ? "pay now" : "not recorded"}.</>} Finance looks after the fee. It does not stop approval unless the fee policy asks for payment first.</p>
    </Step>

    <Step n={4} done={profile.isActive === false} title="Close the file · فائل بند کریں">
      {profile.isActive === false ? <p style={text}>Closed{data.closure ? <>: <strong>{closingLabel(data.closure)}</strong> on {new Date(data.closure.at).toLocaleDateString("en-GB")}</> : null}. {data.outcomeReport?.rating ? <>Family rating: <Stars value={data.outcomeReport.rating}/></> : "The family can still give a rating from their Matrimonial page."}</p>
        : <CloseFile profile={profile} role={role} busy={busy} onRun={run}/>}
    </Step>

    <details style={{ borderTop: "1px solid #dfe8e2", paddingTop: 10 }}><summary style={{ cursor: "pointer", fontSize: 17, fontWeight: 700, color: GREEN, minHeight: 44 }}>Not required: references and phone record · لازمی نہیں: حوالہ جات اور فون کا ریکارڈ</summary>
      <p style={text}>You do not have to call anyone. The office checks only the CNIC, the photo and the fee.</p>
      <p lang="ur" dir="rtl" style={ur}>کسی کو فون کرنا ضروری نہیں۔ دفتر صرف شناختی کارڈ، تصویر اور فیس دیکھتا ہے۔ خاندان مزید جانچ خود یا اپنے وکیل سے کروائے۔ وکیل کا فارم ملے تو <Link to={`/admin/matrimonial/print/${profile.id}`} style={{ color: GREEN, fontWeight: 700 }}>دفتری فائل</Link> میں Supporting document کے طور پر لگا دیں۔</p>
      {guardian && (consent ? <p style={text}>The office asked the candidate {consent.method === "phone" ? "by phone" : "in person"} on {new Date(consent.at).toLocaleDateString("en-GB")}: <strong>{consent.agreed ? "agrees" : "does not agree"}</strong>.</p>
        : <ConsentCall profile={profile} busy={busy} onSave={body => run(() => apiClient("/matrimonial/" + encodeURIComponent(profile.id) + "/candidate-consent", { method: "POST", body: JSON.stringify({ ...body, expectedUpdatedAt: profile.updatedAt }) }))}/>)}
      {refs.map((r, i) => <p key={i} style={{ ...text, overflowWrap: "anywhere" }}><strong>{r.name}</strong> · {[r.profession, r.city || r.address].filter(Boolean).map(v => v + " · ").join("")}<a href={"tel:" + String(r.phone || "").replace(/[^\d+]/g, "")} style={{ color: GREEN, fontWeight: 700 }}>{r.phone}</a></p>)}
    </details>
  </section>;
}
export const closingLabel = (c: any) => (CLOSINGS.find(x => x.outcome === c?.outcome && (x.source || null) === (c?.source || null)) || CLOSINGS.find(x => x.outcome === c?.outcome))?.label || String(c?.outcome || "Closed").replace(/_/g, " ");

function ConsentCall({ profile, busy, onSave }: { profile: MatrimonialProfile; busy: boolean; onSave: (b: Record<string, unknown>) => void }) {
  const [method, setMethod] = useState("phone"), [answer, setAnswer] = useState(""), [share, setShare] = useState(""), [note, setNote] = useState(""), [spoke, setSpoke] = useState(false);
  const phone = String(profile.profileData?.guardian?.candidatePhone || profile.contact || ""), ready = spoke && answer && (answer === "refused" || share) && note.trim().length >= 5;
  return <div>
    <p style={text}>If you want to ask the candidate yourself, call <strong>{profile.name}</strong>: <a href={"tel:" + phone.replace(/[^\d+]/g, "")} style={{ color: GREEN, fontWeight: 800 }}>{phone}</a></p>
    <p lang="ur" dir="rtl" style={ur}>یہ لازمی نہیں۔ اگر بات کریں تو پوچھیں: کیا آپ کی عمر ۱۸ سال یا زیادہ ہے؟ کیا آپ اپنی مرضی سے یہ رشتہ تلاش کروانا چاہتے / چاہتی ہیں؟ کیا آپ کا مختصر تعارف، نام اور تصویر کے بغیر، گروپس اور ویب سائٹ پر دے سکتے ہیں؟</p>
    <Choice name="method" label="How did you speak? · بات کیسے ہوئی؟" value={method} onChange={setMethod} options={[["phone", "By phone · فون پر"], ["in_person", "In person · سامنے"]]}/>
    <Choice name="answer" label="Candidate's answer · امیدوار کا جواب" value={answer} onChange={setAnswer} options={[["agreed", "Agrees · راضی ہے"], ["refused", "Does not agree · راضی نہیں"]]}/>
    {answer === "agreed" && <Choice name="share" label="May we share the short introduction? · کیا مختصر تعارف دے سکتے ہیں؟" value={share} onChange={setShare} options={[["yes", "Yes · جی ہاں"], ["no", "No · جی نہیں"]]}/>}
    {answer === "refused" && <p style={{ ...text, color: "#8f1d12", fontWeight: 700 }}>The file will be rejected and will not be shown to anyone.</p>}
    <label style={lab}>Short note · مختصر نوٹ<input style={field} maxLength={500} value={note} onChange={e => setNote(e.target.value)}/></label>
    <label style={tick}><input type="checkbox" style={box} checked={spoke} onChange={e => setSpoke(e.target.checked)}/><span>I spoke to the candidate, not only to the family. · میں نے خود امیدوار سے بات کی ہے، صرف گھر والوں سے نہیں۔</span></label>
    <button type="button" disabled={busy || !ready} style={{ ...main, opacity: busy || !ready ? .5 : 1 }} onClick={() => onSave({ method, answer, spokeToCandidate: true, shareIntroduction: answer === "agreed" && share === "yes", note: note.trim() })}>Save answer · جواب محفوظ کریں</button>
  </div>;
}

function OfficeConsent({ busy, onSave }: { busy: boolean; onSave: (told: string, share: boolean) => void }) {
  const [told, setTold] = useState(""), [share, setShare] = useState("");
  return <div>
    <Choice name="told" label="Who told you? · کس نے بتایا؟" value={told} onChange={setTold} options={[["candidate", "The candidate · امیدوار نے خود"], ["family", "The family · گھر والوں نے"]]}/>
    <Choice name="office-share" label="May we show the small profile on the website and in groups? · کیا مختصر تعارف دکھا سکتے ہیں؟" value={share} onChange={setShare} options={[["yes", "Yes · جی ہاں"], ["no", "No · جی نہیں"]]}/>
    <button type="button" disabled={busy || !told || !share} style={{ ...main, opacity: busy || !told || !share ? .5 : 1 }} onClick={() => onSave(told, share === "yes")}>Yes, the candidate agrees · امیدوار راضی ہے</button>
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

function CheckApprove({ disabled, onRun }: { disabled: boolean; onRun: (note: string, show: boolean) => void }) {
  const [match, setMatch] = useState(false), [show, setShow] = useState(true), [note, setNote] = useState(""), off = disabled || !match;
  return <div>
    <label style={tick}><input type="checkbox" style={box} checked={match} onChange={e => setMatch(e.target.checked)}/><span>The CNIC matches the name, photo and age. The candidate is 18 or older. All photos are fine. · شناختی کارڈ نام، تصویر اور عمر سے ملتا ہے۔ امیدوار ۱۸ سال یا زیادہ کا ہے۔</span></label>
    <label style={tick}><input type="checkbox" style={box} checked={show} onChange={e => setShow(e.target.checked)}/><span>Also show this file for matching now. · ابھی رشتوں میں بھی شامل کریں۔</span></label>
    <label style={lab}>Note (optional) · نوٹ<input style={field} maxLength={400} value={note} onChange={e => setNote(e.target.value)}/></label>
    <button type="button" disabled={off} style={{ ...main, opacity: off ? .5 : 1 }} onClick={() => onRun(note.trim(), show)}>Approve · منظور کریں</button>
  </div>;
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
