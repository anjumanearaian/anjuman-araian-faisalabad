// GOV-12: website visitors for the office, from anonymous daily totals.
import { useCallback, useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";
import { COUNTRIES } from "../../lib/countries";
import { Flag } from "../Flag";

type Row = { name: string; views: number; visitors: number };
type View = { ready: boolean; days: number; daily: Array<{ day: string; views: number; visitors: number }>; all: { views: number; visitors: number; since: string | null }; pages: Row[]; sources: Row[]; countries: Row[]; devices: Row[]; heard?: Array<{ form: string; answer: string; people: number }> };
const GREEN = "#1a4d2e", n = (v: number) => v.toLocaleString("en-US");
const day = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function List({ title, rows, country }: { title: string; rows: Row[]; country?: boolean }) {
  const top = Math.max(1, ...rows.map((r) => r.views));
  return <div style={{ minWidth: 0 }}><h3 style={{ color: GREEN, fontSize: 16, margin: "0 0 10px" }}>{title}</h3>{!rows.length ? <p style={{ margin: 0, color: "#5b665f" }}>Nothing yet.</p> : <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>{rows.slice(0, 8).map((r) => <li key={r.name}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}><span style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0, overflowWrap: "anywhere" }}>{country && r.name !== "Unknown" && <Flag country={COUNTRIES.find(([c]) => c.toUpperCase() === r.name)?.[1]} width={22} />}{country ? COUNTRIES.find(([c]) => c.toUpperCase() === r.name)?.[1] || r.name : r.name === "/" ? "Home page" : r.name}</span><strong>{n(r.views)}</strong></div>
    <div aria-hidden style={{ height: 5, borderRadius: 3, background: "#e9efeb", marginTop: 4 }}><div style={{ width: `${Math.max(2, (r.views / top) * 100)}%`, height: "100%", borderRadius: 3, background: GREEN }} /></div></li>)}</ul>}</div>;
}
/** What people chose under "How did you hear about the Anjuman?", most first. */
function Heard({ rows }: { rows: Array<{ form: string; answer: string; people: number }> }) {
  const names = [...new Set(rows.map((r) => r.answer))], list = names.map((name) => { const own = rows.filter((r) => r.answer === name); return { name, people: own.reduce((a, r) => a + r.people, 0), forms: own.sort((a, b) => b.people - a.people).map((r) => `${r.form} ${r.people}`).join(", ") }; }).sort((a, b) => Number(a.name === "Not answered") - Number(b.name === "Not answered") || b.people - a.people);
  const top = Math.max(1, ...list.map((r) => r.people)), answered = list.filter((r) => r.name !== "Not answered").reduce((a, r) => a + r.people, 0);
  return <section aria-labelledby="heard-title" style={{ marginTop: 24, paddingTop: 18, borderTop: "1px solid #dfe6e1" }}><h3 id="heard-title" style={{ color: GREEN, fontSize: 18, margin: "0 0 4px" }}>How people heard about us · لوگوں کو کیسے پتا چلا</h3>
    <p style={{ margin: "0 0 14px", fontSize: 15 }}>{answered ? `${n(answered)} people told us in the forms: membership, matrimonial, business, services and contact.` : "No answers yet. Every form now asks this question. The answers show here."}</p>
    {!!list.length && <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>{list.map((r) => <li key={r.name}><div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 16 }}><strong>{r.name}</strong><strong>{n(r.people)}</strong></div>
      <div aria-hidden style={{ height: 10, borderRadius: 5, background: "#e9efeb", margin: "5px 0" }}><div style={{ width: `${Math.max(2, (r.people / top) * 100)}%`, height: "100%", borderRadius: 5, background: r.name === "Not answered" ? "#9aa8a0" : "#b8862f" }} /></div><span style={{ fontSize: 14, color: "#4a584f" }}>{r.forms}</span></li>)}</ul>}
  </section>;
}
export function VisitorsPanel() {
  const [days, setDays] = useState(30), [view, setView] = useState<View | null>(null), [error, setError] = useState(""), [pick, setPick] = useState<number | null>(null);
  const load = useCallback(async () => { setError(""); try { setView(await apiClient<View>(`/visits?days=${days}`, { cache: "no-store" })); setPick(null); } catch (e: any) { setError(e?.message || "Visitors could not be loaded."); } }, [days]);
  useEffect(() => { void load(); }, [load]);
  const sum = (last: number) => (view?.daily || []).slice(-last).reduce((a, d) => ({ views: a.views + d.views, visitors: a.visitors + d.visitors }), { views: 0, visitors: 0 });
  const box = { background: "white", borderRadius: 12, padding: 18, border: "1px solid #dfe6e1", marginBottom: 22, color: "#26332b", fontSize: 15 } as const;
  if (error) return <section style={box}><p role="alert" style={{ margin: 0, color: "#912018" }}>{error} <button type="button" onClick={() => void load()} style={{ minHeight: 44 }}>Try again</button></p></section>;
  if (!view) return <section style={box}><p role="status" style={{ margin: 0 }}>Loading visitors…</p></section>;
  if (!view.ready) return null;
  const max = Math.max(1, ...view.daily.map((d) => d.visitors)), shown = pick === null ? null : view.daily[pick];
  return <section style={box} aria-labelledby="visitors-title">
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}><h2 id="visitors-title" style={{ color: GREEN, fontSize: 20, margin: 0 }}>Website visitors</h2>
      <label style={{ fontWeight: 700, color: GREEN, fontSize: 14 }}>Show <select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ minHeight: 44, fontSize: 16, borderRadius: 8, border: "1px solid #9fb0a5", padding: "0 10px", background: "white" }}><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={365}>1 year</option></select></label></div>
    <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 12, margin: "14px 0" }}>{([["Today", sum(1)], ["Last 7 days", sum(7)], ...(days > 7 ? [[`Last ${days === 365 ? "year" : days + " days"}`, sum(days)]] : []), [view.all.since ? `Since ${day(view.all.since)}` : "Total", view.all]] as Array<[string, { views: number; visitors: number }]>).map(([label, v]) => <div key={label} style={{ background: "#f3f7f4", borderRadius: 10, padding: 12 }}><dt style={{ fontSize: 13, color: "#4a584f" }}>{label}</dt><dd style={{ margin: 0 }}><strong style={{ fontSize: 24, color: GREEN }}>{n(v.visitors)}</strong><span style={{ display: "block", fontSize: 13 }}>{n(v.views)} pages opened</span></dd></div>)}</dl>
    <p aria-live="polite" style={{ margin: "0 0 6px", fontSize: 14 }}>{shown ? <><strong>{day(shown.day)}:</strong> {n(shown.visitors)} visitors, {n(shown.views)} pages opened</> : "Visitors each day. Touch a bar to see its number."}</p>
    <div style={{ display: "flex", alignItems: "flex-end", gap: days > 60 ? 0 : 2, height: 120, borderBottom: "1px solid #b9c8be" }}>{view.daily.map((d, i) => <button key={d.day} type="button" tabIndex={days > 60 ? -1 : 0} aria-label={`${day(d.day)}: ${d.visitors} visitors`} onClick={() => setPick(i)} onMouseEnter={() => setPick(i)} style={{ flex: 1, minWidth: 0, height: "100%", padding: 0, border: 0, background: "transparent", display: "flex", alignItems: "flex-end", cursor: "pointer" }}><span style={{ display: "block", width: "100%", height: d.visitors ? `${Math.max(3, (d.visitors / max) * 100)}%` : 0, background: pick === i ? "#c8a04a" : GREEN, borderRadius: "3px 3px 0 0" }} /></button>)}</div>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#4a584f", marginTop: 4 }}><span>{day(view.daily[0].day)}</span><span>{day(view.daily[view.daily.length - 1].day)}</span></div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,230px),1fr))", gap: 24, marginTop: 20 }}><List title="Pages people open" rows={view.pages} /><List title="Where they come from" rows={view.sources} /><List title="Country" rows={view.countries} country /><List title="Device" rows={view.devices} /></div>
    <Heard rows={view.heard || []} />
    <p style={{ margin: "16px 0 0", fontSize: 13, color: "#4a584f" }}>One person is counted once a day on each phone or computer. Search robots and signed-in admins are not counted.</p>
  </section>;
}
