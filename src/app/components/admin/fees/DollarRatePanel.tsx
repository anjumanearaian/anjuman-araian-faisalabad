// GOV-02/04/05: today's dollar rate for the overseas fees. It comes by itself; the office can write its own rate for today.
import { useEffect, useState } from "react";
import { apiClient } from "../../../lib/apiClient";
import { rs, type DollarRate } from "../../DollarFee";

export function DollarRatePanel({ canEdit }: { canEdit: boolean }) {
  const [rate, setRate] = useState<DollarRate | null>(null), [own, setOwn] = useState(""), [note, setNote] = useState("Loading the rate…"), [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; apiClient<{ rate: DollarRate | null }>("/dollar-rate", { cache: "no-store" }).then((r) => { if (live) { setRate(r.rate); setNote(""); } }).catch(() => { if (live) setNote("The rate could not be loaded."); }); return () => { live = false; }; }, []);
  const save = async () => { setBusy(true); setNote(""); try { const r = await apiClient<{ rate: DollarRate }>("/dollar-rate", { method: "PUT", body: JSON.stringify({ rate: Number(own) }) }); setRate(r.rate); setOwn(""); setNote("Saved. The form now uses your rate for today."); } catch (e: any) { setNote(e?.message || "The rate could not be saved."); } finally { setBusy(false); } };
  return <div style={{ background: "#F7F8F5", borderRadius: 10, padding: 14 }}><h4 style={{ margin: "0 0 6px" }}>Dollar rate for overseas fees</h4>
    {rate && <p><strong>1 dollar = {rs(rate.rate)}</strong>, {rate.day}{rate.byOffice ? ", written by the office" : ", from the internet"}</p>}
    <p className="fin-muted">A new rate comes by itself every day. The form shows the dollar fee with its rupees, and each payment keeps the rate of its own day.</p>
    {canEdit && <div className="fin-row"><label className="fin-field">Your own rate for today (Rs.)<input type="number" min={50} max={5000} step={0.01} inputMode="decimal" value={own} onChange={(e) => setOwn(e.target.value)} /></label><button type="button" className="fin-btn" disabled={busy || !(Number(own) >= 50)} onClick={() => void save()}>Use this rate today</button></div>}
    <p role="status">{note}</p></div>;
}
