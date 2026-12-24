// GOV-02/14: Admin screens for the website wording and the offices. Both save to one record that the public pages read.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import { checkInterviews, checkSocial, CONTENT_PAGES, contentPage, CONTENT_LISTS, OFFICE_TYPES, readOffices, readPage, readSocial, SOCIAL_SITES, youtubeId, type ContentField, type ContentItem, type Interview, type Office, type SocialLink } from "../../../../backend/lib/siteContent";
import { apiClient } from "../../lib/apiClient";
import { fetchSiteSettings } from "../../lib/settingsStore";
import { loadSiteContent } from "../../lib/siteContentStore";
import { MultiImageUpload } from "../ui/MultiImageUpload";

type Version = { version: string; savedBy: string | null; savedAt: string; values?: any };
type Versions = Record<string, Version>;
const when = (at: string) => new Date(/Z$/.test(at) ? at : at + "Z").toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" });

export const SITE_CSS = `
.sc{display:grid;gap:18px;color:#26332b;font-size:15px;line-height:1.55}
.sc h2,.sc h3,.sc h4{color:#1a4d2e;margin:0;font-weight:700}.sc h2{font-size:22px}.sc h3{font-size:18px}.sc h4{font-size:15px}
.sc p{margin:0}.sc .muted{color:#5b665f}
.sc-card{background:#fff;border:1px solid #dfe6e1;border-radius:12px;padding:18px;display:grid;gap:14px;min-width:0}
.sc-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.sc-between{display:flex;gap:12px;flex-wrap:wrap;justify-content:space-between;align-items:center}
.sc-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))}.sc-wide{grid-column:1/-1}
.sc label.f{display:grid;gap:5px;align-content:start;font-weight:700;color:#1a4d2e;font-size:14px;min-width:0}.sc label.f small,.sc .help{font-weight:400;color:#5b665f;font-size:13px}
.sc input[type=text],.sc input[type=url],.sc input[type=email],.sc input[type=tel],.sc select,.sc textarea{width:100%;box-sizing:border-box;border:1px solid #9fb0a5;border-radius:8px;padding:10px 12px;font:inherit;font-weight:400;font-size:16px;color:#1f2a23;background:#fff;min-height:44px}
.sc textarea{min-height:96px;resize:vertical}.sc textarea.tall{min-height:220px}
.sc :focus-visible{outline:3px solid #c8a04a;outline-offset:1px}
.sc button.b,.sc a.b{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;padding:0 14px;border-radius:8px;border:1px solid #1a4d2e;background:#fff;color:#1a4d2e;font:inherit;font-weight:700;font-size:15px;cursor:pointer;text-decoration:none;box-sizing:border-box}
.sc button.b.main{background:#1a4d2e;color:#fff}.sc button.b.danger{border-color:#b42318;color:#b42318}.sc button.b:disabled{opacity:.5;cursor:not-allowed}.sc button.b.icon{width:44px;padding:0}
.sc-item{border:1px solid #e3e8e4;border-radius:10px;padding:12px;display:grid;gap:10px;background:#fbfcfb}
.sc-note{border-radius:10px;padding:12px 14px;font-weight:600}.sc-note.ok{background:#e5f5ea;color:#14532d}.sc-note.bad{background:#fdecea;color:#912018}.sc-note.info{background:#f0f5f2;color:#26332b;font-weight:400}
.sc-save{position:sticky;bottom:0;background:#fff;border-top:1px solid #dfe6e1;margin:0 -18px -18px;padding:12px 18px;border-radius:0 0 12px 12px;z-index:2}
.sc-tag{display:inline-block;border-radius:6px;padding:2px 8px;font-size:13px;font-weight:700;background:#eef4f0;color:#1a4d2e}.sc-tag.gold{background:#fbf3df;color:#6d4f0d}.sc-tag.off{background:#eee;color:#555}
.sc-check{display:flex;gap:10px;align-items:center;min-height:44px;font-weight:600}.sc-check input{width:20px;height:20px;flex:0 0 auto}
@media(max-width:640px){.sc-card{padding:14px}.sc-save{margin:0 -14px -14px;padding:10px 14px}.sc-save .b{flex:1}}
`;

export function useVersions() {
  const [versions, setVersions] = useState<Versions | null>(null);
  const [pages, setPages] = useState<Record<string, unknown>>({});
  const [offices, setOffices] = useState<Office[] | null>(null);
  const [social, setSocial] = useState<SocialLink[]>([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setError("");
    try {
      const [v, c, s] = await Promise.all([apiClient<Versions>("/site-content/versions", { cache: "no-store" }), apiClient<any>("/site-content", { cache: "no-store" }), fetchSiteSettings()]);
      setPages(c.pages); setOffices(readOffices(c.offices, s)); setSocial(readSocial(c.social, s)); setVersions(v);
    } catch (e: any) { setError(e?.message || "The website text could not be loaded."); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return { versions, pages, offices, social, error, load };
}

const move = <T,>(list: T[], from: number, to: number) => { const next = [...list]; next.splice(to, 0, next.splice(from, 1)[0]); return next; };
function RowButtons({ index, count, onMove, onRemove, name }: { index: number; count: number; name: string; onMove: (to: number) => void; onRemove?: () => void }) {
  return <span className="sc-row">
    <button type="button" className="b icon" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => onMove(index - 1)}><ArrowUp size={17} /></button>
    <button type="button" className="b icon" aria-label={`Move ${name} down`} disabled={index === count - 1} onClick={() => onMove(index + 1)}><ArrowDown size={17} /></button>
    {onRemove && <button type="button" className="b icon danger" aria-label={`Remove ${name}`} onClick={onRemove}><Trash2 size={17} /></button>}
  </span>;
}

function FieldEditor({ field, value, onChange }: { field: ContentField; value: any; onChange: (value: any) => void }) {
  if (field.type === "image") return <div className="sc-wide"><MultiImageUpload label={field.label} maxFiles={1} images={value ? [value] : []} onChange={(list) => onChange(list[list.length - 1] || "")} /></div>;
  if (field.type === "text" || field.type === "long") return <label className={`f${field.type === "long" ? " sc-wide" : ""}`}>{field.label}
    {field.type === "long" ? <textarea dir="auto" className={value.length > 260 ? "tall" : undefined} maxLength={12000} value={value} onChange={(e) => onChange(e.target.value)} /> : <input type="text" dir="auto" maxLength={300} value={value} onChange={(e) => onChange(e.target.value)} />}
    {field.help && <small>{field.help}</small>}</label>;
  const list = value as any[], set = (i: number, next: any) => onChange(list.map((row, n) => (n === i ? next : row)));
  const blank = field.type === "list" ? "" : Object.fromEntries(field.item!.map((part) => [part.key, ""]));
  return <fieldset className="sc-wide" style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 10, minWidth: 0 }}>
    <legend style={{ padding: 0, marginBottom: 8 }}><h4>{field.label} ({list.length})</h4>{field.help && <span className="help">{field.help}</span>}</legend>
    {list.map((row, i) => { const name = `${field.label} ${i + 1}`; return <div className="sc-item" key={i}>
      {field.type === "list" ? <label className="f">{name}<input type="text" dir="auto" maxLength={300} value={row} onChange={(e) => set(i, e.target.value)} /></label>
        : <div className="sc-grid">{field.item!.map((part) => <label key={part.key} className={`f${part.type === "long" ? " sc-wide" : ""}`}>{part.label}
          {part.type === "long" ? <textarea dir="auto" maxLength={12000} value={(row as ContentItem)[part.key] || ""} onChange={(e) => set(i, { ...row, [part.key]: e.target.value })} /> : <input type="text" dir="auto" maxLength={300} value={(row as ContentItem)[part.key] || ""} onChange={(e) => set(i, { ...row, [part.key]: e.target.value })} />}</label>)}</div>}
      {!field.fixed && <RowButtons index={i} count={list.length} name={name} onMove={(to) => onChange(move(list, i, to))} onRemove={() => onChange(list.filter((_, n) => n !== i))} />}
    </div>; })}
    {!field.fixed && <div><button type="button" className="b" onClick={() => onChange([...list, blank])}><Plus size={17} /> Add to {field.label.toLowerCase()}</button></div>}
  </fieldset>;
}

const isList = (id: string) => (CONTENT_LISTS as readonly string[]).includes(id);
const problemOf = (fn: () => unknown) => { try { fn(); return ""; } catch (e: any) { return e?.message || "Check the form."; } };
let unsaved = false;
/** Asks before another part of Site Settings or another page is opened over unsaved text. */
export const mayLeave = () => !unsaved || confirm("Your changes are not saved. Leave without saving?");
function useLeaveGuard(dirty: boolean) {
  useEffect(() => { unsaved = dirty; return () => { unsaved = false; }; }, [dirty]);
  useEffect(() => {
    if (!dirty) return;
    const stop = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty]);
}

function Editor({ id, start, version, reload, children, check }: { id: string; start: any; version?: Version; reload: () => Promise<void>; check?: (values: any) => string; children: (values: any, set: (next: any) => void) => ReactNode }) {
  const [values, setValues] = useState<any>(start);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Version[] | null>(null);
  const first = JSON.stringify(start), dirty = JSON.stringify(values) !== first;
  useEffect(() => { setValues(JSON.parse(first)); setHistory(null); }, [first, version?.version]);
  useLeaveGuard(dirty);
  const save = async () => {
    const wrong = check?.(values);
    if (wrong) return setNote({ ok: false, text: wrong });
    setBusy(true); setNote(null);
    try {
      await apiClient(`/site-content/page/${id}`, { method: "PUT", body: JSON.stringify({ values, baseVersion: version?.version ?? null }) });
      await Promise.all([reload(), loadSiteContent(), fetchSiteSettings()]);
      setNote({ ok: true, text: "Saved. The website shows it now." });
    } catch (e: any) { setNote({ ok: false, text: e?.message || "It could not be saved. Check your internet and try again." }); }
    setBusy(false);
  };
  const openHistory = async () => {
    if (history) return setHistory(null);
    try { setHistory(await apiClient<Version[]>(`/site-content/history/${id}`, { cache: "no-store" })); } catch (e: any) { setNote({ ok: false, text: e?.message || "Earlier versions could not be loaded." }); }
  };
  return <>
    <p className="muted">{version ? `Last saved ${when(version.savedAt)} by ${version.savedBy || "Admin"}.` : isList(id) ? "Nothing has been saved here yet." : "Not changed yet. This is the first text of the website."}</p>
    {children(values, (next) => { setValues(next); setNote(null); })}
    {history && <div className="sc-item"><h4>Earlier versions</h4>{!history.length && <p>Nothing has been saved yet.</p>}
      {history.map((row, i) => <div className="sc-between" key={row.version}><span>{when(row.savedAt)}, {row.savedBy || "Admin"}{i === 0 && " (on the website now)"}</span><button type="button" className="b" onClick={() => { setValues(isList(id) ? row.values : readPage(id, row.values)); setNote({ ok: true, text: "This version is in the form. Save to put it on the website." }); }}>Use this version</button></div>)}
      {!isList(id) && <div className="sc-between"><span>First text of the website</span><button type="button" className="b" onClick={() => { setValues(readPage(id)); setNote({ ok: true, text: "The first text is in the form. Save to put it on the website." }); }}>Use this version</button></div>}</div>}
    <div className="sc-save"><div aria-live="polite">{note && <p className={`sc-note ${note.ok ? "ok" : "bad"}`} style={{ marginBottom: 10 }}>{note.text}</p>}</div>
      <div className="sc-row"><button type="button" className="b main" disabled={busy || !dirty} onClick={() => void save()}>{busy ? "Saving…" : "Save to website"}</button>
        <button type="button" className="b" disabled={busy || !dirty} onClick={() => { setValues(JSON.parse(first)); setNote(null); }}>Undo changes</button>
        <button type="button" className="b" onClick={() => void openHistory()}>{history ? "Hide earlier versions" : "Earlier versions"}</button></div></div>
  </>;
}

export function WebsiteTextPanel() {
  const { versions, pages, error, load } = useVersions();
  const [id, setId] = useState(() => { const wanted = new URLSearchParams(window.location.search).get("page") || ""; return contentPage(wanted) ? wanted : "about"; });
  const page = contentPage(id)!;
  const groups = [...new Set(CONTENT_PAGES.map((p) => p.group))];
  return <div className="sc">
    <div><h2>Website text</h2><p className="muted">Choose a page, change the text and save. English and Urdu both work.</p></div>
    {error && <p className="sc-note bad" role="alert">{error} <button type="button" className="b" onClick={() => void load()}>Try again</button></p>}
    <div className="sc-card">
      <div className="sc-between"><label className="f" style={{ flex: "1 1 260px" }}>Page<select value={id} onChange={(e) => { if (mayLeave()) setId(e.target.value); }}>{groups.map((group) => <optgroup key={group} label={group}>{CONTENT_PAGES.filter((p) => p.group === group).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</optgroup>)}</select></label>
        {page.path && <a className="b" href={page.path} target="_blank" rel="noreferrer"><ExternalLink size={16} /> View page</a>}</div>
      {page.note && <p className="sc-note info">{page.note}</p>}
      {!versions ? !error && <p role="status">Loading…</p> : <Editor key={id} id={id} start={readPage(id, pages[id])} version={versions[id]} reload={load}>
        {(values, set) => <div className="sc-grid">{page.fields.map((field) => <FieldEditor key={field.key} field={field} value={values[field.key]} onChange={(next) => set({ ...values, [field.key]: next })} />)}</div>}
      </Editor>}
    </div>
  </div>;
}

const blankOffice = (): Office => ({ id: `o_${Date.now().toString(36)}`, type: "Regional office", name: "", address: "", city: "", country: "Pakistan", phone: "", whatsapp: "", email: "", hours: "", mapUrl: "", active: true, inFooter: false });
export function OfficesPanel() {
  const { versions, offices, error, load } = useVersions();
  const [open, setOpen] = useState("");
  return <div className="sc">
    <div className="sc-between"><div><h2>Offices and addresses</h2><p className="muted">Every office here shows on the Contact page. The footer shows only the one you choose.</p></div><a className="b" href="/contact#offices" target="_blank" rel="noreferrer"><ExternalLink size={16} /> View on website</a></div>
    {error && <p className="sc-note bad" role="alert">{error} <button type="button" className="b" onClick={() => void load()}>Try again</button></p>}
    <div className="sc-card">
      {!versions || !offices ? !error && <p role="status">Loading…</p> : <Editor id="offices" start={offices} version={versions.offices} reload={load}
        check={(list: Office[]) => { const bad = list.find((o) => !o.name.trim() || !o.address.trim()); if (bad) { setOpen(bad.id); return "Write the name and address of every office."; } return list.some((o) => o.inFooter && o.active) ? "" : "Choose one office for the footer. It must be shown on the website."; }}>
        {(list: Office[], set) => { const change = (i: number, part: Partial<Office>) => set(list.map((o, n) => (n === i ? { ...o, ...part } : part.inFooter ? { ...o, inFooter: false } : o)));
          return <>{list.map((office, i) => { const shown = open === office.id, name = office.name || "New office"; return <div className="sc-item" key={office.id}>
            <div className="sc-between"><div style={{ minWidth: 0, flex: "1 1 220px" }}><h4 dir="auto">{name}</h4><p className="muted" dir="auto" style={{ overflowWrap: "anywhere" }}>{office.address || "No address yet"}</p>
              <span className="sc-row" style={{ marginTop: 6, gap: 6 }}><span className="sc-tag">{office.type}</span>{office.inFooter && <span className="sc-tag gold">Footer</span>}{!office.active && <span className="sc-tag off">Hidden</span>}</span></div>
              <span className="sc-row"><button type="button" className="b" aria-expanded={shown} aria-label={`${shown ? "Close" : "Edit"} ${name}`} onClick={() => setOpen(shown ? "" : office.id)}>{shown ? "Close" : "Edit"}</button>
                <RowButtons index={i} count={list.length} name={name} onMove={(to) => set(move(list, i, to))} onRemove={list.length > 1 && !office.inFooter ? () => { if (confirm(`Remove ${name}? It stays in Earlier versions.`)) set(list.filter((_, n) => n !== i)); } : undefined} /></span></div>
            {shown && <div className="sc-grid">
              <label className="f">Type<select value={office.type} onChange={(e) => change(i, { type: e.target.value })}>{OFFICE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label className="f">Office name<input type="text" dir="auto" maxLength={300} value={office.name} onChange={(e) => change(i, { name: e.target.value })} /></label>
              <label className="f sc-wide">Address<textarea dir="auto" maxLength={500} value={office.address} onChange={(e) => change(i, { address: e.target.value })} /></label>
              <label className="f">City<input type="text" maxLength={300} value={office.city} onChange={(e) => change(i, { city: e.target.value })} /></label>
              <label className="f">Country<input type="text" maxLength={300} value={office.country} onChange={(e) => change(i, { country: e.target.value })} /></label>
              <label className="f">Phone<input type="tel" maxLength={25} value={office.phone} onChange={(e) => change(i, { phone: e.target.value })} /></label>
              <label className="f">WhatsApp<input type="tel" maxLength={25} value={office.whatsapp} onChange={(e) => change(i, { whatsapp: e.target.value })} /><small>With the country code, for example +44 for the UK.</small></label>
              <label className="f">Email<input type="email" maxLength={300} value={office.email} onChange={(e) => change(i, { email: e.target.value })} /></label>
              <label className="f">Office hours<input type="text" dir="auto" maxLength={300} value={office.hours} onChange={(e) => change(i, { hours: e.target.value })} /></label>
              <label className="f sc-wide">Map link<input type="url" value={office.mapUrl} placeholder="https://maps.app.goo.gl/…" onChange={(e) => change(i, { mapUrl: e.target.value })} /></label>
              <label className="sc-check"><input type="checkbox" checked={office.active} disabled={office.inFooter} onChange={(e) => change(i, { active: e.target.checked })} /> Show on the website</label>
              <label className="sc-check"><input type="radio" name="footer-office" checked={office.inFooter} onChange={() => change(i, { inFooter: true, active: true })} /> Use this address in the footer</label>
            </div>}
          </div>; })}
          <div><button type="button" className="b" onClick={() => { const next = blankOffice(); set([...list, next]); setOpen(next.id); }}><Plus size={17} /> Add office</button></div></>; }}
      </Editor>}
    </div>
  </div>;
}

export function SocialPanel() {
  const { versions, social, error, load } = useVersions();
  return <div className="sc">
    <div><h2>Social media</h2><p className="muted">These icons show at the top and bottom of every page. Add the YouTube channel here when it is ready.</p></div>
    {error && <p className="sc-note bad" role="alert">{error} <button type="button" className="b" onClick={() => void load()}>Try again</button></p>}
    <div className="sc-card">{!versions ? !error && <p role="status">Loading…</p> : <Editor id="social" start={social} version={versions.social} reload={load} check={(list) => problemOf(() => checkSocial(list))}>
      {(list: SocialLink[], set) => { const change = (i: number, part: Partial<SocialLink>) => set(list.map((r, n) => (n === i ? { ...r, ...part } : r))); return <>
        {!list.length && <p>No link yet.</p>}
        {list.map((row, i) => { const name = row.label || row.site; return <div className="sc-item" key={i}><div className="sc-grid">
          <label className="f">Social media<select value={row.site} onChange={(e) => change(i, { site: e.target.value })}>{SOCIAL_SITES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="f">Name (optional)<input type="text" maxLength={60} value={row.label} onChange={(e) => change(i, { label: e.target.value })} /></label>
          <label className="f sc-wide">Link of the Anjuman's page<input type="url" maxLength={300} placeholder="https://www.youtube.com/@…" value={row.url} onChange={(e) => change(i, { url: e.target.value.trim() })} /></label></div>
          <RowButtons index={i} count={list.length} name={name} onMove={(to) => set(move(list, i, to))} onRemove={() => set(list.filter((_, n) => n !== i))} /></div>; })}
        <div><button type="button" className="b" onClick={() => set([...list, { site: SOCIAL_SITES.find((s) => !list.some((r) => r.site === s)) || "Other", label: "", url: "" }])}><Plus size={17} /> Add social media</button></div></>; }}
    </Editor>}</div>
  </div>;
}

export function InterviewsPanel() {
  const { versions, error, load } = useVersions();
  const [open, setOpen] = useState("");
  return <div className="sc">
    <div className="sc-between"><div><h2>Interviews</h2><p className="muted">Put the video on YouTube first, then paste its link here. The Interviews page joins the website menu with the first interview.</p></div><a className="b" href="/interviews" target="_blank" rel="noreferrer"><ExternalLink size={16} /> View page</a></div>
    {error && <p className="sc-note bad" role="alert">{error} <button type="button" className="b" onClick={() => void load()}>Try again</button></p>}
    <div className="sc-card">{!versions ? !error && <p role="status">Loading…</p> : <Editor id="interviews" start={versions.interviews?.values || []} version={versions.interviews} reload={load} check={(list) => problemOf(() => checkInterviews(list))}>
      {(list: Interview[], set) => { const change = (i: number, part: Partial<Interview>) => set(list.map((r, n) => (n === i ? { ...r, ...part } : r))); return <>
        <div><button type="button" className="b" onClick={() => { const id = `i_${Date.now().toString(36)}`; set([{ id, name: "", post: "", title: "", url: "", date: new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10), summary: "", active: true }, ...list]); setOpen(id); }}><Plus size={17} /> Add interview</button></div>
        {!list.length && <p>No interview yet.</p>}
        {list.map((row, i) => { const shown = open === row.id, name = row.name || "New interview", video = youtubeId(row.url); return <div className="sc-item" key={row.id}>
          <div className="sc-between"><div style={{ minWidth: 0, flex: "1 1 200px" }}><h4 dir="auto">{name}</h4><p className="muted" dir="auto">{[row.post, row.date].filter(Boolean).join(", ")}</p>{!row.active && <span className="sc-tag off">Hidden</span>}</div>
            <span className="sc-row"><button type="button" className="b" aria-expanded={shown} aria-label={`${shown ? "Close" : "Edit"} ${name}`} onClick={() => setOpen(shown ? "" : row.id)}>{shown ? "Close" : "Edit"}</button><button type="button" className="b icon danger" aria-label={`Remove ${name}`} onClick={() => { if (confirm(`Remove ${name}? It stays in Earlier versions.`)) set(list.filter((_, n) => n !== i)); }}><Trash2 size={17} /></button></span></div>
          {shown && <div className="sc-grid">
            <label className="f">Name of the person<input type="text" dir="auto" maxLength={300} value={row.name} onChange={(e) => change(i, { name: e.target.value })} /></label>
            <label className="f">Post or work<input type="text" dir="auto" maxLength={300} value={row.post} onChange={(e) => change(i, { post: e.target.value })} /></label>
            <label className="f sc-wide">YouTube video link<input type="url" maxLength={300} value={row.url} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => change(i, { url: e.target.value.trim() })} />{row.url && <small>{video ? "Video found." : "This is not the link of one YouTube video."}</small>}</label>
            <label className="f">Title of the interview<input type="text" dir="auto" maxLength={300} value={row.title} onChange={(e) => change(i, { title: e.target.value })} /></label>
            <label className="f">Date<input type="date" value={row.date} onChange={(e) => change(i, { date: e.target.value })} style={{ minHeight: 44, border: "1px solid #9fb0a5", borderRadius: 8, padding: "10px 12px", font: "inherit", fontSize: 16 }} /></label>
            <label className="f sc-wide">Short summary<textarea dir="auto" maxLength={1500} value={row.summary} onChange={(e) => change(i, { summary: e.target.value })} /><small>Two or three lines help people find it on Google.</small></label>
            <label className="sc-check"><input type="checkbox" checked={row.active} onChange={(e) => change(i, { active: e.target.checked })} /> Show on the website</label></div>}
        </div>; })}</>; }}
    </Editor>}</div>
  </div>;
}
