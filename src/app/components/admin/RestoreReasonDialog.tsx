// GOV-14: written reason for restoring a historical membership. The server enforces the same rule.
import { useEffect, useState, type CSSProperties } from "react";

const GREEN = "#1a4d2e";
export const RESTORE_REASON_MIN = 10;
const button: CSSProperties = { minHeight: 44, padding: "10px 16px", borderRadius: 10, border: "1px solid " + GREEN, fontWeight: 700, fontSize: 15, cursor: "pointer" };

export function RestoreReasonDialog({ name, memberNo, onCancel, onConfirm }: { name: string; memberNo?: string | null; onCancel: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onCancel]);
  const length = reason.trim().length;
  const short = length < RESTORE_REASON_MIN;
  return <div role="dialog" aria-modal="true" aria-label={"Restore membership of " + name} style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(0,0,0,.5)", display: "grid", placeItems: "center", padding: 16 }}>
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (short) setTried(true); else onConfirm(reason.trim()); }} style={{ background: "white", borderRadius: 14, width: "min(540px,100%)", maxHeight: "92vh", overflow: "auto", padding: 20, boxSizing: "border-box" }}>
      <h2 style={{ color: GREEN, margin: 0, fontSize: 20 }}>Restore membership · رکنیت کی بحالی</h2>
      <p style={{ margin: "8px 0 0", fontSize: 15 }}><strong>{name}</strong>{memberNo ? " · " + memberNo : ""}</p>
      <p style={{ margin: "4px 0 0", fontSize: 14, color: "#4b5563" }}>No payment or finance record is changed.</p>
      <label htmlFor="restore-reason" style={{ display: "block", marginTop: 16, color: GREEN, fontWeight: 700, fontSize: 15 }}>Reason (required) · بحالی کی وجہ (لازمی)</label>
      <div id="restore-reason-hint" style={{ fontSize: 14, color: "#4b5563", lineHeight: 1.7, marginTop: 4 }}>
        <div>Write why this member is being restored and who decided it.</div>
        <div dir="rtl" lang="ur" style={{ lineHeight: 2 }}>یہاں لکھیں کہ رکن کو کیوں بحال کیا جا رہا ہے اور فیصلہ کس نے کیا۔ مثال: ”صدر صاحب کی منظوری سے معطلی ختم کی گئی“</div>
      </div>
      <textarea id="restore-reason" autoFocus dir="auto" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} aria-describedby="restore-reason-hint restore-reason-status" aria-invalid={tried && short}
        style={{ display: "block", width: "100%", boxSizing: "border-box", minHeight: 110, marginTop: 8, padding: 12, border: "1px solid " + (tried && short ? "#b91c1c" : "#cbd8cf"), borderRadius: 10, fontSize: 15, lineHeight: 1.6, fontFamily: "inherit" }} />
      <p id="restore-reason-status" role="status" style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.8, color: tried && short ? "#b91c1c" : "#4b5563" }}>{short ? `At least ${RESTORE_REASON_MIN} characters · کم از کم ${RESTORE_REASON_MIN} حروف (${length}/${RESTORE_REASON_MIN})` : "This reason is saved in the member's audit history."}</p>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 14 }}>
        <button type="button" onClick={onCancel} style={{ ...button, background: "white", color: GREEN }}>Cancel</button>
        <button type="submit" style={{ ...button, background: GREEN, color: "white" }}>Restore member</button>
      </div>
    </form>
  </div>;
}
