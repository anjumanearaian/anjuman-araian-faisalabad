// GOV-04/05/09: the Executive Committee annual contribution is one Finance fee head. This card edits that same
// head (no second copy), so the dues register, receipts and Settings always show one amount. Changes are audited.
import { useEffect, useState } from "react";
import { fetchFinanceHeads, updateFinanceHead, type FinanceHead } from "../../lib/financeStore";

const HEAD = "Executive Committee Annual Contribution";
export function ExecutiveFeeSetting() {
  const [head, setHead] = useState<FinanceHead | null>(null);
  const [amount, setAmount] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetchFinanceHeads("revenue").then((rows) => { const h = rows.find((r) => r.name === HEAD) || null; setHead(h); setAmount(h?.defaultAmount ? String(h.defaultAmount) : ""); })
      .catch(() => setMsg("Only Finance and the Super Admin can see or change this fee."));
  }, []);
  const save = async () => {
    const n = Number(amount);
    if (!head || !Number.isInteger(n) || n <= 0) { setMsg("Enter a whole-rupee amount above 0."); return; }
    if (!confirm(`Set the Executive Committee annual contribution to Rs ${n.toLocaleString("en-PK")}? It applies to dues from now on; payments already received do not change.`)) return;
    setBusy(true); setMsg("");
    try { const h = await updateFinanceHead(head.id, { defaultAmount: n }); setHead(h); setMsg(`✓ Saved: Rs ${n.toLocaleString("en-PK")} per year.`); }
    catch (e: any) { setMsg(e?.message || "Could not save."); } finally { setBusy(false); }
  };
  return <div style={{ border: "1px solid #e5d9b8", background: "#fffbf0", borderRadius: 10, padding: 16, marginBottom: 14 }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
      <div style={{ flex: "1 1 320px" }}>
        <div style={{ fontWeight: 800, color: "#174a35", fontSize: 15 }}>Executive Member — annual contribution · ایگزیکٹو ممبر فیس</div>
        <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "#555", lineHeight: 1.55 }}>Paid every calendar year (January–December) <b>in addition to</b> Lifetime or Annual membership. An Executive Member must also attend 3 meetings. The Executive dues register and receipts use this amount.</p>
      </div>
      <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 700, color: "#174a35" }}>Amount (Rs per year)
        <input type="number" min={1} step={1} value={amount} disabled={!head || busy} onChange={(e) => setAmount(e.target.value)} style={{ width: 160, minHeight: 42, border: "1px solid #d1d5db", borderRadius: 8, padding: "8px 10px", fontSize: 16 }} />
      </label>
      <button type="button" disabled={!head || busy} onClick={() => void save()} style={{ minHeight: 42, background: "#174a35", color: "#fff", border: 0, borderRadius: 8, padding: "0 16px", fontWeight: 700, cursor: "pointer" }}>{busy ? "Saving…" : "Save fee"}</button>
    </div>
    {msg && <p role="status" style={{ margin: "8px 0 0", fontSize: 13.5, color: msg.startsWith("✓") ? "#166534" : "#991b1b" }}>{msg}</p>}
  </div>;
}
