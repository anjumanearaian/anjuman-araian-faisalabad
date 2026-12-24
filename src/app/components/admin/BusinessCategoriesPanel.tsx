// GOV-02/05/09: the office adds, renames, joins and removes business categories here. Businesses move with a renamed category.
import { useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";
import { forgetCategories } from "../../lib/businessStore";
import "../../../styles/member-self-service.css";

type State = { version: string | null; rows: Array<{ name: string; businesses: number; listed: boolean }> };
type Row = { was: string | null; name: string; businesses: number };
export function BusinessCategoriesPanel({ onSaved }: { onSaved: () => void }) {
  const [state, setState] = useState<State | null>(null), [rows, setRows] = useState<Row[]>([]), [error, setError] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  const take = (s: State) => { setState(s); setRows(s.rows.map((r) => ({ was: r.name, name: r.name, businesses: r.businesses }))); };
  const load = () => apiClient<State>("/businesses/categories/manage", { cache: "no-store" }).then((s) => { take(s); setError(""); }).catch((e) => setError(e?.message || "The categories could not be loaded."));
  useEffect(() => { void load(); }, []);
  const changed = Boolean(state && JSON.stringify(rows.map((r) => [r.was, r.name])) !== JSON.stringify(state.rows.map((r) => [r.name, r.name])));
  const save = async () => {
    setBusy(true); setError(""); setNote("");
    try {
      const s = await apiClient<State & { moved: number }>("/businesses/categories/manage", { method: "PUT", body: JSON.stringify({ rows: rows.map(({ was, name }) => ({ was, name })), baseVersion: state?.version ?? null }) });
      take(s); forgetCategories(); setNote(`Saved.${s.moved ? ` ${s.moved} business${s.moved === 1 ? "" : "es"} moved.` : ""} The forms and the website use the new list.`); if (s.moved) onSaved();
    } catch (e: any) { setError(e?.message || "Could not save. Please try again."); }
    finally { setBusy(false); }
  };
  return <section id="categories" className="aea-self aea-self__card" style={{ margin: "0 0 20px" }}>
    <div className="aea-self__head" style={{ marginBottom: 0 }}><h3>Business categories</h3><span>{state ? `${state.rows.length} categories` : "Loading…"}</span></div>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}{note && <p role="status" className="aea-self__notice">{note}</p>}
    {state && <details><summary style={{ marginTop: 12, minHeight: 44, cursor: "pointer", color: "#1a4d2e", fontWeight: 700 }}>Add or change categories</summary>
      <p>Change a name and its businesses move with it. To join two categories, write the same name on both. A category without businesses can be removed.</p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,330px),1fr))" }}>{rows.map((r, i) => <li key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input aria-label={r.was ? `Category ${r.was}` : "New category"} maxLength={60} value={r.name} onChange={(e) => setRows((all) => all.map((x, n) => n === i ? { ...x, name: e.target.value } : x))} style={{ flex: 1, minWidth: 0, minHeight: 46, border: "1px solid #8fa698", borderRadius: 8, padding: "9px 11px", fontSize: 16 }} />
        {r.businesses > 0 ? <span style={{ fontSize: 15, minWidth: 86 }}>{r.businesses} {r.businesses === 1 ? "business" : "businesses"}</span>
          : <button type="button" className="aea-self__button aea-self__button--plain" aria-label={`Remove ${r.name || "new category"}`} onClick={() => setRows((all) => all.filter((_, n) => n !== i))} style={{ minWidth: 46, padding: 0, fontSize: 22, lineHeight: 1 }}>×</button>}</li>)}</ul>
      <div className="aea-self__actions" style={{ marginTop: 14 }}><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => setRows((all) => [...all, { was: null, name: "", businesses: 0 }])}>Add a category</button>
        <button type="button" className="aea-self__button" disabled={busy || !changed} onClick={() => void save()}>{busy ? "Saving…" : "Save categories"}</button>{changed && <button type="button" className="aea-self__button aea-self__button--plain" onClick={() => take(state)}>Undo</button>}</div>
    </details>}
  </section>;
}
