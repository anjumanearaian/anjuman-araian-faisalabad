import { useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";
type Status = {
  gates?: Record<string,boolean>;
  stages?: {stage:string;payment:string;count:number}[];
  previews?: string[];
  history?: {attempted:string;outcome:string;count:number}[] | null;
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
    <h2 style={{ color: "#1a4d2e", fontSize: 18 }}>Membership follow-up</h2>
    <button type="button" disabled={loading} onClick={() => void refresh()}>{loading ? "Loading..." : "Refresh notification evidence"}</button>
    {error && <p role="alert">{error}</p>}
    {data && <><p>Profile reminders: {data.profileRemindersEnabled ? "Enabled" : "Disabled"}</p>
      <h3>Configuration</h3>
      <ul>{Object.entries({...data.gates,"Interest form enabled in this build":import.meta.env.VITE_MEMBERSHIP_INTEREST_ENABLED==="true"}).map(([label,on])=>
        <li key={label}>{label} · {on?"Yes":"No"}</li>)}</ul>
      <p>Daily schedule at 09:00 Pakistan time. Configuration does not confirm a run. Each account can receive up to two attempts, at least ten days apart.</p>
      <h3>Saved membership forms by payment status</h3>
      <ul>{data.stages?.map(row=><li key={row.stage+row.payment}>{row.stage} · {row.payment} · {row.count}</li>)}</ul>
      <h3>Email previews</h3>
      {data.previews?.map((copy,index)=><details key={index}><summary>{["Interest","Incomplete example (34%)","Ready to submit"][index]}</summary>
        {copy.split("\n\n").map((line,i)=><p key={i} dir="auto" style={{overflowWrap:"anywhere"}}>{line}</p>)}</details>)}
      <h3>Recent registration outcomes</h3>
      {!data.history ? <p>History requires the ledger upgrade.</p> : !data.history.length ? <p>No new outcomes recorded.</p> :
        <ul>{data.history.map((row,i)=><li key={i}>{new Date(row.attempted).toLocaleString("en-PK",{timeZone:"Asia/Karachi"})} PKT · {row.outcome==="sent"?"SMTP accepted":row.outcome==="mailbox_full"?"Mailbox full, check provider retries":row.outcome} · {row.count}</li>)}</ul>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        {[["Registration reminder outcomes", data.registration], ["Profile reminder outcomes", data.profile]].map(([title, rows]) =>
          <div key={String(title)}><h3>{String(title)}</h3>{rows === null ? <p>Ledger is awaiting installation.</p> :
            <ul>{(rows as { outcome: string; count: number }[]).length ? (rows as { outcome: string; count: number }[]).map(row => <li key={row.outcome}>{row.outcome === "sent" ? "SMTP accepted" : row.outcome}: {row.count}</li>) : <li>No attempts recorded.</li>}</ul>}</div>)}
        <div><h3>Membership forms</h3><ul>{data.completion.length ? data.completion.map(row => <li key={row.status}>{row.status}: {row.count}</li>) : <li>No forms recorded.</li>}</ul></div>
      </div><p>{data.evidence}</p></>}
  </section>;
}
