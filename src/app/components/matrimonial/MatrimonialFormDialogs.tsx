// GOV-03/04/09: plain-language pop-ups and fee table for the candidate form.
import { useEffect, useRef } from "react";
import { LawyerList } from "./LawyerList";
import { LEGAL_NOTICE_VERSION, type LegalRequest } from "../../lib/matrimonialLegalRequest";

const GREEN = "#1a4d2e";
export const SHARING_NOTICE_VERSION = "2026-12-25-v5";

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

/** Told, not asked: the signed declaration authorises the Anjuman to publish the basic facts (owner decision, 25 Dec 2026). */
export function SharingNotice() {
  return <section aria-label="What the Anjuman publishes" style={{ ...panelBox, background: "#f6faf7" }}>
    <h3 style={{ margin: 0, color: GREEN, fontSize: 19 }}>What the Anjuman publishes · انجمن کیا شائع کرے گی</h3>
    <p style={text}>The Anjuman is authorised to show the basic facts of every file on its website, dashboard, WhatsApp, groups and social media.</p>
    <p lang="ur" dir="rtl" style={urdu}>انجمن ہر فائل کی بنیادی معلومات اپنی ویب سائٹ، ڈیش بورڈ، واٹس ایپ، گروپس اور سوشل میڈیا پر دینے کی مجاز ہے۔</p>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 12, marginTop: 12 }}>
      <div style={{ ...panelBox, margin: 0, background: "#eef7f1", borderColor: "#9cc7ac" }}><strong style={{ fontSize: 17, color: GREEN }}>✓ Shown · دکھایا جائے گا</strong><ul style={list}><li>File number, boy or girl</li><li>Age, height, weight, city</li><li>Education and work</li><li>Marital status, family type</li><li>What you are looking for</li></ul></div>
      <div style={{ ...panelBox, margin: 0, background: "#fff4f2", borderColor: "#e3aaa0" }}><strong style={{ fontSize: 17, color: "#8f1d12" }}>✕ Never public · کبھی عام نہیں</strong><ul style={list}><li>Name and photo</li><li>Phone number and address</li><li>CNIC, CV and papers</li><li>Income and references</li></ul></div>
    </div>
    <p style={text}>You can hide or close your file at any time. · آپ جب چاہیں فائل چھپا یا بند کر سکتے ہیں۔</p>
  </section>;
}

/** The Anjuman only gives the list of its lawyers. Asking for it is one press; nothing about the file goes to a lawyer. */
export function LegalHelpRequest({ requested, value, onChange }: { requested: boolean; value?: LegalRequest; onChange: (requested: boolean, value?: LegalRequest) => void }) {
  return <section style={{ ...panelBox, background: "#fbfdfb", marginTop: 16 }}>
    <h3 style={{ margin: "0 0 4px", color: GREEN, fontSize: 19 }}>Do you want a lawyer? (optional) · وکیل چاہیے؟</h3>
    <label style={{ display: "flex", gap: 12, alignItems: "flex-start", margin: "10px 0", fontSize: 17, lineHeight: 1.6, color: "#1f2b24", cursor: "pointer" }}>
      <input type="checkbox" style={{ width: 24, height: 24, flexShrink: 0, marginTop: 2 }} checked={requested} onChange={e => onChange(e.target.checked, e.target.checked ? value || { topic: "advice", callTime: "any", note: "", agreed: true, noticeVersion: LEGAL_NOTICE_VERSION } : undefined)}/>
      <span>Yes, give me the list of lawyers. · جی ہاں، وکلا کی فہرست دیں۔</span>
    </label>
    {requested && <LawyerList/>}
  </section>;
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
    {member && quote.fee === 0 && <p style={{ ...text, fontSize: 18, fontWeight: 700, color: GREEN }}>This service is free for members for now. · ممبران کے لیے یہ سروس فی الحال مفت ہے۔</p>}
    {s && <table style={{ width: "100%", borderCollapse: "collapse", margin: "8px 0" }}><caption style={{ ...text, textAlign: "left", marginBottom: 6 }}>Fee for one candidate file · ایک امیدوار کی فیس</caption><tbody>{row("Anjuman member · انجمن کا رکن", s.member, member === true)}{row("Not a member · غیر رکن", s.nonMember, member === false)}</tbody></table>}
    {active && <p style={text}><strong>Free period:</strong> {s!.freeScope === "members" ? "Anjuman members" : s!.freeScope === "non_members" ? "people who are not members" : "everyone"} {s!.freeOpen ? "until further orders" : `until ${day(s!.freeUntil!)}`}.</p>}
    {quote.paid > 0 && <p style={text}>Paid: {money(quote.paid)} · Remaining: <strong>PKR {quote.due.toLocaleString("en-PK")}</strong></p>}
    {quote.fee > 0 && <p style={text}>You can submit now and pay later. Nothing has to be paid today. The fee must be paid before the case is closed.</p>}
    {quote.fee > 0 && <p lang="ur" dir="rtl" style={urdu}>آپ فارم ابھی جمع کر کے فیس بعد میں دے سکتے ہیں۔ آج کوئی رقم دینا ضروری نہیں۔ فیس کیس مکمل ہونے سے پہلے دینی ہوگی۔</p>}
    {member === false && s && s.member !== s.nonMember && <div style={{ ...panelBox, background: "#fff8e6", borderColor: "#e0c476" }}><p style={{ ...text, margin: 0 }}><strong>{s.member === 0 ? "Members use this service free for now." : `Members pay ${money(s.member)}.`}</strong> Become a member first, then fill this form. · پہلے ممبر بنیں، پھر یہ فارم بھریں۔</p><a href="/member/register" target="_blank" rel="noreferrer" style={{ ...small, display: "inline-flex", alignItems: "center", background: GREEN, color: "white", textDecoration: "none", marginTop: 10 }}>Become a member · ممبر بنیں</a><p style={text}>Already a member? Sign in with the email that is in your member record.</p></div>}
    <p style={text}>This fee is saved in this candidate's file. You can see it on your Matrimonial page.</p>
  </section>;
}

const text: React.CSSProperties = { fontSize: 16, lineHeight: 1.6, color: "#2f3d35", margin: "8px 0 0" };
const urdu: React.CSSProperties = { fontSize: 18, lineHeight: 1.9, color: "#2f3d35", margin: "6px 0 0" };
const panelBox: React.CSSProperties = { border: "1px solid #b9cfc1", borderRadius: 11, padding: 14, margin: "12px 0" };
const list: React.CSSProperties = { margin: "6px 0 0", paddingInlineStart: 22, fontSize: 16, lineHeight: 1.7, color: "#1f2b24", listStyle: "disc" };
const small: React.CSSProperties = { border: "1px solid #8fa698", background: "white", color: GREEN, borderRadius: 8, padding: "10px 16px", minHeight: 46, fontSize: 16, fontWeight: 700, cursor: "pointer" };
const cell: React.CSSProperties = { border: "1px solid #c9d8ce", padding: "10px 12px", fontSize: 16, color: "#1f2b24" };
