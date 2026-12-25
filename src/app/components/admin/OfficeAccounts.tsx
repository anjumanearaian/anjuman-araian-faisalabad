// GOV-01/05/09: the Super Admin decides here who works in the office and which parts each person may open.
import { useEffect, useRef, useState } from "react";
import { ACCESS_SETS, cleanAccess, OFFICE_AREAS, ONLY_SUPER_ADMIN, powersOf, type Access, type AreaKey, type Power } from "../../../../backend/lib/officeAreas";
import type { AdminRole } from "../../context/AdminContext";
import { createOfficeAccount, fetchOfficeAccounts, newOfficePassword, saveOfficeAccount, signOutOffice, type AccountChange, type OfficeAccount } from "../../lib/officeAccountStore";
import { AdminAuthorityOverview } from "./AdminAuthorityOverview";
import "../../../styles/member-self-service.css";
import "../../../styles/office-accounts.css";

const ROLES: Array<{ role: AdminRole; name: string; text: string }> = [
  { role: "super_admin", name: "Super Admin", text: "Everything, including these accounts, backups and corrections." },
  { role: "admin", name: "Admin", text: "All parts of the office. No accounts, no backups, no corrections of closed records." },
  { role: "finance_secretary", name: "Finance Secretary", text: "Finance only, and may approve fee proposals." },
  { role: "assistant_finance_secretary", name: "Assistant Finance Secretary", text: "Finance only, without approving fees." },
];
// Older fixed roles stay as they are for accounts that have them; new accounts use chosen parts.
const OLDER: Partial<Record<AdminRole, string>> = { content_manager: "Content Manager: news and gallery", welfare_manager: "Welfare Manager: members, matrimonial, business and bazaar", matrimonial_manager: "Matrimonial Manager: matrimonial" };
const when = (at: string) => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" });
const SHORT: Record<Power, string> = { see: "see", edit: "correct", approve: "approve", remove: "remove" };
/** The powers of one account in one line. */
export function rightsText(a: Pick<OfficeAccount, "role" | "access">): string {
  if (a.role === "admin" && a.access) return OFFICE_AREAS.filter((x) => a.access![x.key]).map((x) => { const on = a.access![x.key]!; return `${x.name}: ${on.length === powersOf(x.key).length ? "all" : on.map((p) => SHORT[p]).join(", ")}`; }).join(". ");
  const r = ROLES.find((x) => x.role === a.role); return r ? `${r.name}: ${r.text}` : OLDER[a.role] || a.role;
}
const ACTIONS: Record<string, string> = { office_account_created: "made the account", office_account_changed: "changed the account", office_account_switched_off: "switched off", office_account_switched_on: "switched on again", office_password_changed: "gave a new password to", office_account_signed_out: "signed out everywhere" };

type Draft = { id?: string; username: string; password: string; name: string; kind: AdminRole | "parts"; access: Access };
const blank: Draft = { username: "", password: "", name: "", kind: "parts", access: {} };
function Editor({ start, self, onDone, onCancel }: { start: Draft & { active?: boolean }; self: boolean; onDone: (text: string) => void; onCancel: () => void }) {
  const [d, setD] = useState(start), [error, setError] = useState(""), [busy, setBusy] = useState(false), top = useRef<HTMLHeadingElement>(null), parts = d.kind === "parts", set = (p: Partial<Draft>) => { setD((o) => ({ ...o, ...p })); setError(""); };
  useEffect(() => { top.current?.focus(); }, []);
  const turn = (key: AreaKey, power: Power, on: boolean) => { const now = d.access[key] || [], list = on ? [...now, power] : power === "see" ? [] : now.filter((p) => p !== power); set({ access: cleanAccess({ ...d.access, [key]: list }) }); };
  const whole = (key: AreaKey, on: boolean) => set({ access: cleanAccess({ ...d.access, [key]: on ? powersOf(key) : [] }) });
  const save = async () => {
    if (!d.id && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.username.trim())) return setError("Write the email address of this person.");
    if (!d.id && d.password.length < 12) return setError("The first password needs at least 12 letters or numbers.");
    if (parts && !Object.keys(d.access).length) return setError("Switch on at least one power.");
    if (d.kind === "super_admin" && start.kind !== "super_admin" && !window.confirm(`Give ${d.username} full power as Super Admin? This person can then change everything, also your account.`)) return;
    const rights = { name: d.name.trim(), role: parts ? ("admin" as const) : (d.kind as AdminRole), access: parts ? d.access : null };
    setBusy(true); setError("");
    try { if (d.id) await saveOfficeAccount(d.id, { ...rights, active: start.active !== false }); else await createOfficeAccount({ ...rights, username: d.username.trim(), password: d.password }); onDone(d.id ? "Saved. The new powers count from now on." : "The account is ready. Give the email and password to this person yourself."); }
    catch (e: any) { setError(e?.message || "This could not be saved."); } finally { setBusy(false); }
  };
  return <form className="aea-self__card" onSubmit={(e) => { e.preventDefault(); void save(); }}>
    <h4 ref={top} tabIndex={-1}>{d.id ? `Change ${d.name || d.username}` : "Add a person"}</h4>
    <div className="aea-self__grid"><label>Name and post<input maxLength={100} value={d.name} placeholder="For example: Ahmad Ali, Matrimonial office" onChange={(e) => set({ name: e.target.value })} /></label>
      {!d.id && <><label>Email for signing in<input type="email" autoComplete="off" maxLength={254} value={d.username} onChange={(e) => set({ username: e.target.value })} /></label>
        <label>First password (12 or more)<input type="text" autoComplete="off" spellCheck={false} maxLength={128} value={d.password} onChange={(e) => set({ password: e.target.value })} /></label></>}</div>
    {self ? <p>This is your own account. Another Super Admin can change its rights.</p> : <>
      <fieldset className="office-kinds"><legend>What may this person do?</legend>
        <label className={parts ? "is-on" : ""}><input type="radio" name="kind" checked={parts} onChange={() => set({ kind: "parts" })} /><span><strong>I choose the powers</strong>Best for most people. Switch each power on or off below.</span></label>
        {ROLES.map((r) => <label key={r.role} className={d.kind === r.role ? "is-on" : ""}><input type="radio" name="kind" checked={d.kind === r.role} onChange={() => set({ kind: r.role })} /><span><strong>{r.name}</strong>{r.text}</span></label>)}
        {OLDER[start.kind as AdminRole] && <label className={d.kind === start.kind ? "is-on" : ""}><input type="radio" name="kind" checked={d.kind === start.kind} onChange={() => set({ kind: start.kind })} /><span><strong>{OLDER[start.kind as AdminRole]}</strong>The role this account has now.</span></label>}
      </fieldset>
      {parts && <><p style={{ marginTop: 18 }}><strong>Quick choice:</strong></p><div className="office-sets">{ACCESS_SETS.map((x) => <button type="button" key={x.name} className="aea-self__button aea-self__button--plain" onClick={() => set({ access: cleanAccess(x.access) })}>{x.name}</button>)}</div>
        <ul className="office-parts">{OFFICE_AREAS.map((a) => { const on = d.access[a.key] || [], full = on.length === powersOf(a.key).length, needed = a.key === "members" && Boolean(d.access.governance); return <li key={a.key} role="group" aria-label={a.name} className={on.length ? "is-on" : ""}>
          <div className="office-part"><div><strong>{a.name}</strong><span>{a.text}</span></div><button type="button" className="office-all" aria-label={`${a.name}: ${full ? "all off" : "all on"}`} onClick={() => whole(a.key, !full)}>{full ? "All off" : "All on"}</button></div>
          {powersOf(a.key).map((p) => <button key={p} type="button" role="switch" aria-checked={on.includes(p)} className="office-switch" disabled={p === "see" && needed && on.length === 1} onClick={() => turn(a.key, p, !on.includes(p))}><span>{a.powers[p]}</span><i aria-hidden="true" /><b aria-hidden="true">{on.includes(p) ? "ON" : "OFF"}</b></button>)}</li>; })}</ul>
        <p className="aea-self__muted">Always only the Super Admin: {ONLY_SUPER_ADMIN}</p></>}</>}
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    <div className="aea-self__actions"><button className="aea-self__button" disabled={busy}>{busy ? "Saving..." : d.id ? "Save" : "Make the account"}</button><button type="button" className="aea-self__button aea-self__button--plain" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </form>;
}

export function OfficeAccounts() {
  const [view, setView] = useState<{ me: string; accounts: OfficeAccount[]; history: AccountChange[] } | null>(null), [draft, setDraft] = useState<(Draft & { active?: boolean }) | null>(null), [pass, setPass] = useState<{ id: string; value: string } | null>(null), [note, setNote] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const load = () => fetchOfficeAccounts().then(setView).catch((e) => setError(e?.message || "The accounts could not be loaded."));
  useEffect(() => { void load(); }, []);
  const act = async (job: () => Promise<unknown>, done: string) => { setBusy(true); setError(""); setNote(""); try { await job(); await load(); setNote(done); return true; } catch (e: any) { setError(e?.message || "This did not work. Please try again."); return false; } finally { setBusy(false); } };
  const label = (a: Pick<OfficeAccount, "name" | "username">) => a.name || a.username;
  const edit = (a: OfficeAccount) => { setNote(""); setError(""); setDraft({ id: a.id, username: a.username, password: "", name: a.name, kind: a.role === "admin" && a.access ? "parts" : a.role, access: a.access || {}, active: a.active }); };
  return <div className="aea-self office-accounts">
    <div className="aea-self__head"><div><h3>People and access</h3><p className="aea-self__muted" style={{ margin: "4px 0 0" }}>Give every person an own account. You switch each power on or off. Do not share your own password.</p></div>{!draft && <button type="button" className="aea-self__button" onClick={() => { setNote(""); setError(""); setDraft(blank); }}>Add a person</button>}</div>
    {note && <p role="status" className="aea-self__notice">{note}</p>}{error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    {draft && <Editor key={draft.id || "new"} start={draft} self={draft.id === view?.me} onCancel={() => setDraft(null)} onDone={(text) => { setDraft(null); void load().then(() => setNote(text)); }} />}
    {!view && !error && <p role="status">Loading the accounts...</p>}
    <ul className="office-people" hidden={Boolean(draft)}>{view?.accounts.map((a) => { const self = a.id === view.me; return <li key={a.id} className="aea-self__card">
      <div><h4 dir="auto">{label(a)}{self ? " (you)" : ""}</h4>{a.name && <p className="office-mail">{a.username}</p>}<p>{rightsText(a)}</p>{!a.active && <span className="aea-self__status" style={{ background: "#fee2e2", color: "#8f1d12", fontSize: 15 }}>Switched off</span>}</div>
      {pass?.id === a.id ? <form className="office-pass" onSubmit={(e) => { e.preventDefault(); if (pass.value.length < 12) return setError("The password needs at least 12 letters or numbers."); void act(() => newOfficePassword(a.id, pass.value), self ? "Your password is changed. Please sign in again with the new one." : `${label(a)} has a new password and must sign in again.`).then((ok) => ok && setPass(null)); }}><label>New password for {label(a)}<input type="text" autoComplete="off" spellCheck={false} maxLength={128} autoFocus value={pass.value} onChange={(e) => setPass({ id: a.id, value: e.target.value })} /></label><button className="aea-self__button" disabled={busy}>Save password</button><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => setPass(null)}>Cancel</button></form>
        : <div className="office-actions"><button type="button" disabled={busy} aria-label={`Change powers of ${label(a)}`} onClick={() => edit(a)}>{self ? "Change name" : "Change powers"}</button><button type="button" disabled={busy} onClick={() => { setError(""); setNote(""); setPass({ id: a.id, value: "" }); }}>New password</button>
          {!self && a.active && <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Sign out ${label(a)} on every phone and computer?`)) void act(() => signOutOffice(a.id), `${label(a)} is signed out everywhere.`); }}>Sign out everywhere</button>}
          {!self && <button type="button" disabled={busy} aria-label={`${a.active ? "Switch off" : "Switch on"} ${label(a)}`} onClick={() => { if (!a.active || window.confirm(`Switch off ${label(a)}? This person cannot open the office any more. All work and history stay.`)) void act(() => saveOfficeAccount(a.id, { name: a.name, role: a.role, access: a.access, active: !a.active }), a.active ? `${label(a)} is switched off.` : `${label(a)} can sign in again.`); }}>{a.active ? "Switch off" : "Switch on"}</button>}</div>}</li>; })}</ul>
    {!!view?.history.length && <details><summary>Changes of accounts ({view.history.length}{view.history.length === 50 ? ", newest" : ""})</summary><ul className="office-history">{view.history.map((h, i) => { const who = h.after || h.before; return <li key={i}><strong>{when(h.createdAt)}</strong> {h.actorName} {ACTIONS[h.action] || h.action} {who ? label(who) : ""}{h.action === "office_account_changed" && h.before && h.after && rightsText(h.before) !== rightsText(h.after) ? `. Before: ${rightsText(h.before)}. Now: ${rightsText(h.after)}` : ""}</li>; })}</ul></details>}
    <details><summary>Rules of the fixed roles</summary><AdminAuthorityOverview /></details>
  </div>;
}

