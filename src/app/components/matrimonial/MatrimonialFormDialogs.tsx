// GOV-03/04/09: plain-language pop-ups and fee table for the candidate form.
import { useEffect, useRef, useState } from "react";
import { LEGAL_CALL_TIMES, LEGAL_NOTICE_VERSION, LEGAL_TOPICS, type LegalRequest } from "../../lib/matrimonialLegalRequest";

const GREEN = "#1a4d2e";
export const SHARING_NOTICE_VERSION = "2026-12-24-v4";

export function FormDialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden"; panel.current?.focus();
    return () => { document.body.style.overflow = scroll; before?.focus?.(); };
  }, []);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab" || !panel.current) return;
    const all = [...panel.current.querySelectorAll<HTMLElement>("button:not([disabled]),input,select,textarea,a[href],summary")];
    if (!all.length) return;
    if (e.shiftKey && (document.activeElement === all[0] || document.activeElement === panel.current)) { e.preventDefault(); all[all.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === all[all.length - 1]) { e.preventDefault(); all[0].focus(); }
  };
  return <div role="dialog" aria-modal="true" aria-label={title} onKeyDown={key} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 2147483000, display: "grid", placeItems: "center", padding: 12 }}>
    <div ref={panel} tabIndex={-1} style={{ background: "white", borderRadius: 14, maxWidth: 620, width: "100%", boxSizing: "border-box", maxHeight: "92vh", overflowY: "auto", padding: "20px 18px", outline: "none" }}>
      <h2 style={{ color: GREEN, margin: "0 0 8px", fontSize: 23, lineHeight: 1.35 }}>{title}</h2>
      {children}
    </div>
  </div>;
}

/** The candidate answers Yes or No. Nothing is chosen for them; closing the pop-up saves no permission. */
export function SharingDialog({ onAnswer, onClose }: { onAnswer: (yes: boolean) => void; onClose: () => void }) {
  return <FormDialog title="May we share a short introduction?" onClose={onClose}>
    <p style={text}>Sharing helps you find a match faster. If you say yes, a short introduction is shown on the Anjuman website, in Anjuman WhatsApp groups and with trusted partner organisations. The file of a member opens as soon as it is sent. Other files open after the office approves them.</p>
    <p lang="ur" dir="rtl" style={urdu}>آپ کی اجازت سے مختصر تعارف انجمن کی ویب سائٹ، واٹس ایپ گروپس اور قابلِ اعتماد اداروں میں دکھایا جائے گا۔ ممبر کی فائل جمع ہوتے ہی کھل جاتی ہے۔ باقی فائلیں دفتر کی منظوری کے بعد کھلتی ہیں۔</p>
    <div style={{ ...panelBox, background: "#eef7f1", borderColor: "#9cc7ac" }}><strong style={{ ...text, color: GREEN }}>✓ We will share · یہ بتایا جائے گا</strong>
      <ul style={list}><li>File number, boy or girl, age, height and weight</li><li>City and country</li><li>Education and work</li><li>Marital status and family type</li><li>The age, education, work and city you want in a partner</li><li>Whether you allow the photo to be shown when both families agree</li></ul></div>
    <div style={{ ...panelBox, background: "#fff4f2", borderColor: "#e3aaa0" }}><strong style={{ ...text, color: "#8f1d12" }}>✕ We will never share here · یہ کبھی نہیں بتایا جائے گا</strong>
      <ul style={list}><li>Name, photo or phone number</li><li>Home address or CNIC</li><li>Income, papers or references</li></ul></div>
    <p style={text}>You can say no and still use the service. You can change your answer later. Messages already sent to a group cannot be taken back.</p>
    <p lang="ur" dir="rtl" style={urdu}>آپ انکار کریں تب بھی سروس ملے گی۔ جواب بعد میں بدلا جا سکتا ہے، مگر گروپ میں بھیجا گیا پیغام واپس نہیں ہو سکتا۔</p>
    <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
      <button type="button" style={{ ...big, background: GREEN, color: "white" }} onClick={() => onAnswer(true)}>Yes, share my introduction · جی ہاں</button>
      <button type="button" style={{ ...big, background: "white", color: GREEN, border: `2px solid ${GREEN}` }} onClick={() => onAnswer(false)}>No, keep it private · جی نہیں</button>
    </div>
  </FormDialog>;
}

export function LegalHelpRequest({ requested, value, onChange }: { requested: boolean; value?: LegalRequest; onChange: (requested: boolean, value?: LegalRequest) => void }) {
  const [open, setOpen] = useState(false);
  const topic = LEGAL_TOPICS.find(t => t.value === value?.topic);
  return <section style={{ ...panelBox, background: "#fbfdfb", marginTop: 16 }}>
    <h3 style={{ margin: 0, color: GREEN, fontSize: 19 }}>Do you need a lawyer? (optional)</h3>
    <p style={text}>The Anjuman does not investigate families. If you want more checks, a lawyer can do them. The office only gives you a lawyer's contact. After that, the fee, forms and checks are between you and the lawyer, and the Anjuman has no part in them.</p>
    <p lang="ur" dir="rtl" style={urdu}>انجمن خاندانوں کی چھان بین نہیں کرتی۔ مزید تصدیق چاہیے تو وکیل سے کروائی جا سکتی ہے۔ دفتر صرف وکیل کا رابطہ دے گا۔ اس کے بعد فیس، فارم اور جانچ آپ کے اور وکیل کے درمیان ہوگی، انجمن اس میں شامل نہیں ہوگی۔</p>
    {requested && <p role="status" style={{ ...text, background: "#eef7f1", padding: 12, borderRadius: 8 }}><strong>Request added{topic ? `: ${topic.label}` : ""}.</strong> It goes to the office when you submit the form.</p>}
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
      <button type="button" style={{ ...small, background: GREEN, color: "white" }} onClick={() => setOpen(true)}>{requested ? "Change my request" : "Ask for a lawyer · درخواست کریں"}</button>
      {requested && <button type="button" style={{ ...small, color: "#8f1d12" }} onClick={() => onChange(false, undefined)}>Remove request</button>}
    </div>
    {open && <LegalDialog value={value} onClose={() => setOpen(false)} onSave={v => { onChange(true, v); setOpen(false); }}/>}
  </section>;
}

function LegalDialog({ value, onSave, onClose }: { value?: LegalRequest; onSave: (v: LegalRequest) => void; onClose: () => void }) {
  const [topic, setTopic] = useState(value?.topic || ""), [callTime, setCallTime] = useState(value?.callTime || "any"), [note, setNote] = useState(value?.note || ""), [agreed, setAgreed] = useState(false);
  return <FormDialog title="Request for a lawyer · وکیل کی درخواست" onClose={onClose}>
    <label style={lab}>What do you need? · کیا مدد چاہیے؟<select style={field} value={topic} onChange={e => setTopic(e.target.value)}><option value="">Select · منتخب کریں</option>{LEGAL_TOPICS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
    {topic && <p lang="ur" dir="rtl" style={urdu}>{LEGAL_TOPICS.find(t => t.value === topic)?.ur}</p>}
    <label style={lab}>Best time to call · فون کا بہتر وقت<select style={field} value={callTime} onChange={e => setCallTime(e.target.value)}>{LEGAL_CALL_TIMES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
    <label style={lab}>{topic === "recommend" ? "Lawyer's name and city · وکیل کا نام اور شہر" : "Short note (optional) · مختصر بات"}<textarea rows={3} maxLength={500} style={{ ...field, resize: "vertical" }} value={note} onChange={e => setNote(e.target.value)}/></label>
    <label style={{ display: "flex", gap: 12, alignItems: "flex-start", marginTop: 14, fontSize: 16, lineHeight: 1.6, color: "#1f2b24", cursor: "pointer" }}>
      <input type="checkbox" style={{ width: 24, height: 24, flexShrink: 0, marginTop: 2 }} checked={agreed} onChange={e => setAgreed(e.target.checked)}/>
      <span>I ask the office to contact me about a lawyer. I will pay the lawyer's fee myself. My file will not be given to a lawyer unless I agree separately.
        <span lang="ur" dir="rtl" style={{ ...urdu, display: "block" }}>میں دفتر سے وکیل کے بارے میں رابطے کی درخواست کرتا / کرتی ہوں۔ وکیل کی فیس میں خود دوں گا / گی۔ میری الگ اجازت کے بغیر میری فائل وکیل کو نہیں دی جائے گی۔</span></span>
    </label>
    <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 16 }}>
      <button type="button" style={small} onClick={onClose}>Cancel</button>
      <button type="button" disabled={!topic || !agreed || (topic === "recommend" && note.trim().length < 3)} style={{ ...small, background: GREEN, color: "white", opacity: !topic || !agreed || (topic === "recommend" && note.trim().length < 3) ? .5 : 1 }}
        onClick={() => onSave({ topic, callTime, note: note.trim(), agreed: true, noticeVersion: LEGAL_NOTICE_VERSION })}>Add request · شامل کریں</button>
    </div>
  </FormDialog>;
}

export type FeeQuote = { fee: number; paid: number; due: number; basis?: string; freeUntil?: string | null; isMember?: boolean; schedule?: { member: number; nonMember: number; freeUntil: string | null; freeOpen?: boolean; freeScope: "members" | "non_members" | "all" } };
const money = (n: number) => n === 0 ? "Free · مفت" : `PKR ${n.toLocaleString("en-PK")}`;
const day = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function FeeSummary({ quote, failed, onRetry }: { quote: FeeQuote | null; failed: boolean; onRetry: () => void }) {
  if (!quote) return failed ? <div role="alert" style={{ ...panelBox, borderColor: "#e3aaa0", background: "#fff4f2" }}><p style={{ ...text, marginTop: 0 }}>The fee could not be loaded. Please check your internet. · فیس معلوم نہیں ہو سکی۔</p><button type="button" style={small} onClick={onRetry}>Try again · دوبارہ کوشش</button></div> : <p style={text}>Loading your fee…</p>;
  const s = quote.schedule, member = quote.isMember;
  const active = (s?.freeUntil || s?.freeOpen) && quote.basis === "free_period";
  const row = (name: string, fee: number, mine: boolean) => <tr style={{ background: mine ? "#e6f1ea" : "white" }}><th scope="row" style={{ ...cell, textAlign: "left", fontWeight: mine ? 800 : 600 }}>{name}{mine && <span style={{ display: "block", color: GREEN, fontSize: 15 }}>← This is you · یہ آپ ہیں</span>}</th><td style={{ ...cell, fontWeight: 800, whiteSpace: "nowrap" }}>{money(fee)}</td></tr>;
  return <section aria-label="Service fee" style={{ ...panelBox, background: "white" }}>
    <h3 style={{ margin: 0, color: GREEN, fontSize: 19 }}>Your fee · آپ کی فیس</h3>
    <p style={{ fontSize: 26, fontWeight: 800, color: GREEN, margin: "6px 0" }}>{money(quote.fee)}</p>
    {s && <table style={{ width: "100%", borderCollapse: "collapse", margin: "8px 0" }}><caption style={{ ...text, textAlign: "left", marginBottom: 6 }}>Fee for one candidate file · ایک امیدوار کی فیس</caption><tbody>{row("Anjuman member · انجمن کا رکن", s.member, member === true)}{row("Not a member · غیر رکن", s.nonMember, member === false)}</tbody></table>}
    {active && <p style={text}><strong>Free period:</strong> {s!.freeScope === "members" ? "Anjuman members" : s!.freeScope === "non_members" ? "people who are not members" : "everyone"} {s!.freeOpen ? "until further orders" : `until ${day(s!.freeUntil!)}`}.</p>}
    {quote.paid > 0 && <p style={text}>Paid: {money(quote.paid)} · Remaining: <strong>PKR {quote.due.toLocaleString("en-PK")}</strong></p>}
    {quote.fee > 0 && <p style={text}>You can submit now and pay later. Nothing has to be paid today. The fee must be paid before the case is closed.</p>}
    {quote.fee > 0 && <p lang="ur" dir="rtl" style={urdu}>آپ فارم ابھی جمع کر کے فیس بعد میں دے سکتے ہیں۔ آج کوئی رقم دینا ضروری نہیں۔ فیس کیس مکمل ہونے سے پہلے دینی ہوگی۔</p>}
    {member === false && s && s.member !== s.nonMember && <p style={text}>Already a member? Your member record must have the same email you signed in with. Ask the office to correct it before you submit. Not a member yet? <a href="/member/portal" target="_blank" rel="noreferrer" style={{ color: GREEN, fontWeight: 700 }}>Become a member (optional) · رکن بنیں</a></p>}
    <p style={text}>This fee is saved in this candidate's file. You can see it on your Matrimonial page.</p>
  </section>;
}

const text: React.CSSProperties = { fontSize: 16, lineHeight: 1.6, color: "#2f3d35", margin: "8px 0 0" };
const urdu: React.CSSProperties = { fontSize: 18, lineHeight: 1.9, color: "#2f3d35", margin: "6px 0 0" };
const panelBox: React.CSSProperties = { border: "1px solid #b9cfc1", borderRadius: 11, padding: 14, margin: "12px 0" };
const list: React.CSSProperties = { margin: "6px 0 0", paddingInlineStart: 22, fontSize: 16, lineHeight: 1.7, color: "#1f2b24", listStyle: "disc" };
const big: React.CSSProperties = { border: 0, borderRadius: 10, padding: "14px 16px", minHeight: 54, fontSize: 18, fontWeight: 800, cursor: "pointer" };
const small: React.CSSProperties = { border: "1px solid #8fa698", background: "white", color: GREEN, borderRadius: 8, padding: "10px 16px", minHeight: 46, fontSize: 16, fontWeight: 700, cursor: "pointer" };
const lab: React.CSSProperties = { display: "block", fontSize: 16, fontWeight: 700, color: GREEN, marginTop: 12 };
const field: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 5, border: "1px solid #8fa698", borderRadius: 9, padding: "11px 12px", minHeight: 48, fontSize: 17, background: "white", color: "#1f2b24", fontWeight: 400 };
const cell: React.CSSProperties = { border: "1px solid #c9d8ce", padding: "10px 12px", fontSize: 16, color: "#1f2b24" };
