import { useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";
type AuthorityMatrix = { roles: string[]; rows: { action: string; roles: string[]; conditions: string }[] };
const title = (role: string) => role.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
export function AdminAuthorityOverview() {
  const [data, setData] = useState<AuthorityMatrix | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setData(null); setError("");
    apiClient<AuthorityMatrix>("/auth/admin/authority-matrix", { cache: "no-store", signal: c.signal })
      .then(v => {
        if (!Array.isArray(v?.roles) || !Array.isArray(v?.rows) || v.rows.some(row => !Array.isArray(row.roles))) throw new Error("Invalid matrix response");
        if (!c.signal.aborted) setData(v);
      })
      .catch(() => { if (!c.signal.aborted) setError("Server authority chart unavailable. Refresh to retry."); });
    return () => c.abort();
  }, [attempt]);
  return <section style={{ marginBottom: 18, padding: 16, border: "1px solid #dce5df", borderRadius: 12, background: "white" }}>
    <h3 style={{ margin: "0 0 8px", color: "#1a4d2e" }}>Current Authority Matrix</h3>
    <p style={{ margin: "0 0 12px", fontSize: 13, color: "#526059" }}>The checked roles are the current server role gates. Use the existing account role selector below to assign access. Record-level checks still apply; this is not a blanket override or individual action editor.</p>
    {error ? <div role="alert">{error} <button type="button" onClick={() => setAttempt(v => v+1)}>Refresh</button></div> : !data ? <p role="status">Loading the server's current access policy…</p> :
      <div style={{ overflowX: "auto" }} tabIndex={0} role="region" aria-label="Scrollable role authority chart">
        <table style={{ borderCollapse: "collapse", minWidth: 850, width: "100%", fontSize: 12 }}>
          <thead><tr><th scope="col" style={{textAlign:"left",padding:8}}>Action group</th>{data.roles.map(role => <th scope="col" key={role} style={{padding:8,minWidth:70}}>{title(role)}</th>)}<th scope="col" style={{textAlign:"left",padding:8}}>Additional conditions</th></tr></thead>
          <tbody>{data.rows.map(r => <tr key={r.action} style={{borderTop:"1px solid #e4e8e4"}}><th scope="row" style={{textAlign:"left",padding:8,fontWeight:600}}>{r.action}</th>{data.roles.map(role => <td key={role} style={{textAlign:"center",padding:8,color:r.roles.includes(role)?"#17613a":"#606961"}} aria-label={r.roles.includes(role)?"Role gate permits":"Role gate denies"}>{r.roles.includes(role)?"Yes":"No"}</td>)}<td style={{padding:8,color:"#526059"}}>{r.conditions}</td></tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
