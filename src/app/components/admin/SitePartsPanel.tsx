// GOV-02/05/14: the office opens and closes parts of the website here. Closing hides a part; no record is changed.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { SITE_PARTS, type PartKey } from "../../../../backend/lib/sitePartList";
import { useAdmin } from "../../context/AdminContext";
import { partInfo, setPart, useParts } from "../../lib/siteParts";
import { fetchSiteSettings } from "../../lib/settingsStore";
import "../../../styles/member-self-service.css";

export function PartSwitch({ part }: { part: PartKey }) {
  const { role, can } = useAdmin(), { known, parts, open } = useParts(), [busy, setBusy] = useState(false), [error, setError] = useState(""), p = partInfo(part), on = parts[part], may = (role === "super_admin" || role === "admin") && can("website", "approve");
  useEffect(() => { if (!known) void fetchSiteSettings(); }, [known]);
  const change = async () => { if (on && !window.confirm(`Close ${p.name} for visitors? Nothing is deleted, and you can open it again at any time.`)) return; setBusy(true); setError(""); try { await setPart(part, !on); } catch (e: any) { setError(e?.message || "This did not work. Please try again."); } finally { setBusy(false); } };
  return <div className="aea-self__card" style={{ display: "flex", flexWrap: "wrap", gap: "12px 20px", alignItems: "center", justifyContent: "space-between" }}>
    <div style={{ flex: "1 1 300px", minWidth: 0 }}><h4 style={{ margin: 0 }}>{p.name}</h4><p style={{ margin: "4px 0 8px", fontSize: 16 }}>{p.text}</p><span className="aea-self__status" style={{ background: on ? "#dcfce7" : "#fdeccd", color: on ? "#14532d" : "#5c3500", fontSize: 15 }}>{!known ? "Checking..." : on ? (open(part) ? "Open: visitors see it" : "Open, but it waits for the business directory") : "Closed: only the office sees it"}</span>{error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}</div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}><Link to={p.page} className="aea-self__button aea-self__button--plain">See the page</Link>{may && <button type="button" className={on ? "aea-self__button aea-self__button--plain" : "aea-self__button"} disabled={busy || !known} aria-label={`${on ? "Close" : "Open"} ${p.name}`} onClick={() => void change()}>{busy ? "Saving..." : on ? "Close for visitors" : "Open for visitors"}</button>}</div></div>;
}
export function SitePartsPanel() {
  return <section className="aea-self"><h3 style={{ margin: "0 0 6px" }}>Open and close parts of the website</h3><p style={{ margin: "0 0 18px", fontSize: 16, lineHeight: 1.6, maxWidth: 760 }}>A closed part leaves the menu, the home page and the search list at once, and visitors cannot use it. All records stay, the office keeps working in Admin, and it comes back with one press.</p>
    <div style={{ display: "grid", gap: 14 }}>{SITE_PARTS.filter((p) => !p.logos).map((p) => <PartSwitch key={p.key} part={p.key} />)}</div><LogoPages /></section>;
}
/** One tick for each page. It is saved at once and kept in the history like every other part. */
function LogoPages() {
  const { role, can } = useAdmin(), { known, parts } = useParts(), [busy, setBusy] = useState(""), [note, setNote] = useState(""), may = (role === "super_admin" || role === "admin") && can("website", "approve");
  const change = async (key: PartKey, on: boolean) => { setBusy(key); setNote(""); try { await setPart(key, on); setNote("Saved. The website shows it now."); } catch (e: any) { setNote(e?.message || "This did not work. Please try again."); } finally { setBusy(""); } };
  return <section id="logo-pages" className="aea-self__card" style={{ marginTop: 26, scrollMarginTop: 90 }}><h3 style={{ margin: "0 0 6px" }}>Business logos: on which pages? · بزنس کے لوگو کن صفحات پر؟</h3><p style={{ margin: "0 0 14px", fontSize: 16, lineHeight: 1.6 }}>Tick a page to show the moving logos there. Which businesses are in it: the packages with “Logo with our sponsors” in Fees, Business packages.</p>
    <div style={{ display: "grid", gap: 6, gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,230px),1fr))" }}>{SITE_PARTS.filter((p) => p.logos).map((p) => <label key={p.key} style={{ display: "flex", gap: 12, alignItems: "center", minHeight: 46, fontSize: 17, fontWeight: 700, cursor: may ? "pointer" : "default" }}><input type="checkbox" style={{ width: 22, height: 22 }} checked={busy === p.key ? !parts[p.key] : parts[p.key]} disabled={!may || !known || Boolean(busy)} onChange={(e) => void change(p.key, e.target.checked)} />{p.name}</label>)}</div>
    <p role="status" style={{ margin: "10px 0 0", fontSize: 16 }}>{busy ? "Saving…" : note}</p></section>;
}
