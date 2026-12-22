// Owner decision 2026-12-22: two-person matrimonial fee waiver (Super Admin + Finance).
import { useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";

const GREEN = "#174a35";
const btn = (bg = GREEN): React.CSSProperties => ({ background: bg, color: "white", border: 0, borderRadius: 8, padding: "10px 14px", minHeight: 44, fontSize: 15, fontWeight: 700, cursor: "pointer" });
const side = (role: string) => role === "super_admin" ? "super_admin" : ["finance_secretary", "assistant_finance_secretary"].includes(role) ? "finance" : null;

type Pending = { by: string; side: string; reason: string; at: string } | null;

/** On a matrimonial case: propose a waiver, or decide one proposed by the other side. */
export function FeeWaiverPanel({ profileId, role, due }: { profileId: string; role: string; due: number }) {
  const [pending, setPending] = useState<Pending | undefined>(undefined);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const load = () => apiClient<{ pending: Pending }>(`/matrimonial/${profileId}/fee-waiver`).then((r) => setPending(r.pending)).catch(() => setPending(null));
  useEffect(() => { void load(); }, [profileId]);
  const mine = side(role);
  if (!mine || pending === undefined) return null;
  const act = async (fn: () => Promise<unknown>, ok: string) => { setMsg(""); try { await fn(); setMsg("✓ " + ok); setReason(""); await load(); } catch (e: any) { setMsg(e?.message || "Could not save."); } };
  return <section aria-label="Fee waiver" style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 14, margin: "12px 0", fontSize: 15 }}>
    <strong style={{ color: GREEN }}>Fee waiver (needs Super Admin + Finance)</strong>
    {pending ? <div style={{ marginTop: 8 }}>
      <p style={{ margin: "0 0 8px" }}>Proposed by <strong>{pending.by}</strong> ({pending.side === "super_admin" ? "Super Admin" : "Finance"}): {pending.reason}</p>
      {pending.side !== mine ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={btn()} onClick={() => act(() => apiClient(`/matrimonial/${profileId}/fee-waiver/decision`, { method: "POST", body: JSON.stringify({ approve: true }) }), "Waiver approved. The remaining balance is waived; amounts already received are kept.")}>Approve waiver</button>
        <button type="button" style={btn("#991b1b")} onClick={() => act(() => apiClient(`/matrimonial/${profileId}/fee-waiver/decision`, { method: "POST", body: JSON.stringify({ approve: false }) }), "Waiver declined.")}>Decline</button>
      </div> : <p style={{ margin: 0, color: "#92400e" }}>Waiting for {mine === "super_admin" ? "a Finance officer" : "the Super Admin"} to decide.</p>}
    </div> : due > 0 ? <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
      <label>Reason for waiving the remaining PKR {due.toLocaleString("en-PK")}<textarea value={reason} onChange={(e) => setReason(e.target.value)} minLength={10} maxLength={300} style={{ display: "block", width: "100%", minHeight: 70, fontSize: 15, padding: 8, borderRadius: 8, border: "1px solid #ccd8cf", boxSizing: "border-box" }} /></label>
      <button type="button" style={btn()} disabled={reason.trim().length < 10} onClick={() => act(() => apiClient(`/matrimonial/${profileId}/fee-waiver`, { method: "POST", body: JSON.stringify({ reason: reason.trim() }) }), "Waiver proposed. The other officer must approve it.")}>Propose waiver</button>
    </div> : <p style={{ margin: "8px 0 0" }}>Nothing is due on this case.</p>}
    {msg && <p role="status" style={{ margin: "8px 0 0", color: msg.startsWith("✓") ? "#166534" : "#991b1b" }}>{msg}</p>}
  </section>;
}

/** Finance page: every waiver waiting for a decision. */
export function PendingFeeWaivers({ role }: { role: string }) {
  const [rows, setRows] = useState<Array<{ profileId: string; code: string; candidate: string; due: number; reason: string; proposedBy: string; side: string; at: string }> | null>(null);
  const load = () => apiClient<{ pending: any[] }>("/matrimonial/fee-waivers/pending").then((r) => setRows(r.pending)).catch(() => setRows([]));
  useEffect(() => { void load(); }, []);
  if (!rows || !rows.length || !side(role)) return null;
  return <section aria-label="Matrimonial fee waivers waiting" style={{ background: "#fff9e8", border: "1px solid #f1d58a", borderRadius: 12, padding: 14, margin: "12px 0" }}>
    <strong style={{ color: GREEN, fontSize: 16 }}>Matrimonial fee waivers waiting for a decision ({rows.length})</strong>
    {rows.map((r) => <div key={r.profileId} style={{ borderTop: "1px solid #f1d58a", marginTop: 10, paddingTop: 10 }}>
      <div><strong>{r.code}</strong> · {r.candidate} · due PKR {Number(r.due || 0).toLocaleString("en-PK")}</div>
      <FeeWaiverPanel profileId={r.profileId} role={role} due={Number(r.due || 0)} />
    </div>)}
  </section>;
}
