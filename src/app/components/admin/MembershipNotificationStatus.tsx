import { useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";
type Status = {
  registration: { outcome: string; count: number }[] | null;
  profile: { outcome: string; count: number }[] | null;
  completion: { status: string; count: number }[];
  profileRemindersEnabled: boolean;
  evidence: string;
};
// GOV-09/12: use protected aggregates, never download applicant identities for charts.
export function MembershipNotificationStatus() {
  const [data, setData] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function refresh() {
    setLoading(true); setError("");
    try { setData(await apiClient<Status>("/members/notification-status", { cache: "no-store" })); }
    catch { setData(null); setError("Notification evidence could not be loaded."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);
  return <section aria-label="Membership notifications" style={{ border: "1px solid #c8a04a", padding: 16, borderRadius: 10, marginBottom: 16, background: "#fff" }}>
    <h2 style={{ color: "#1a4d2e", fontSize: 18 }}>Membership notifications and registration</h2>
    <button type="button" disabled={loading} onClick={() => void refresh()}>{loading ? "Loading..." : "Refresh notification evidence"}</button>
    {error && <p role="alert">{error}</p>}
    {data && <><p>Profile reminders: {data.profileRemindersEnabled ? "Enabled" : "Disabled"}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        {[["Registration reminder outcomes", data.registration], ["Profile reminder outcomes", data.profile]].map(([title, rows]) =>
          <div key={String(title)}><h3>{String(title)}</h3>{rows === null ? <p>Ledger is awaiting installation.</p> :
            <ul>{(rows as { outcome: string; count: number }[]).length ? (rows as { outcome: string; count: number }[]).map(row => <li key={row.outcome}>{row.outcome === "sent" ? "SMTP accepted" : row.outcome}: {row.count}</li>) : <li>No attempts recorded.</li>}</ul>}</div>)}
        <div><h3>Membership forms</h3><ul>{data.completion.length ? data.completion.map(row => <li key={row.status}>{row.status}: {row.count}</li>) : <li>No forms recorded.</li>}</ul></div>
      </div><p>{data.evidence}</p></>}
  </section>;
}
