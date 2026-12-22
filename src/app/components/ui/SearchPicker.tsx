// GOV-02/03/09: one searchable, alphabetical picker (cities and other long lists).
// Typing 1-5 letters narrows the list; names that START with the letters come first.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { normalizeSearchText } from "../../lib/smartSearch";

export function rankOptions(options: readonly string[], query: string): string[] {
  const list = [...new Set(options.map(o => o.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const q = normalizeSearchText(query);
  if (!q) return list;
  const starts: string[] = [], words: string[] = [], inside: string[] = [];
  for (const o of list) {
    const n = normalizeSearchText(o);
    if (n.startsWith(q)) starts.push(o);
    else if (n.split(" ").some(w => w.startsWith(q))) words.push(o);
    else if (n.includes(q)) inside.push(o);
  }
  return [...starts, ...words, ...inside];
}

type Props = { label: string; value: string; options: readonly string[]; onChange: (v: string) => void; multi?: boolean; fixed?: boolean; invalid?: boolean; placeholder?: string };
const split = (v: string) => v.split(",").map(x => x.trim()).filter(Boolean);

export function SearchPicker({ label, value, options, onChange, multi = false, fixed = false, invalid = false, placeholder = "Type to search · نام لکھیں" }: Props) {
  const id = useId(), box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [query, setQuery] = useState(""), [active, setActive] = useState(0);
  const chosen = multi ? split(value) : [];
  const shown = useMemo(() => rankOptions(options, query).filter(o => !chosen.includes(o)), [options, query, value]);
  const typed = query.trim().replace(/,/g, " ");
  const isNew = !fixed && typed.length >= 2 && !options.some(o => o.toLowerCase() === typed.toLowerCase()) && !chosen.includes(typed);
  const rows = isNew ? [...shown, typed] : shown;

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setQuery(""); } };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const pick = (v: string) => { onChange(multi ? [...chosen, v].join(", ") : v); setQuery(""); setActive(0); setOpen(false); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive(n => Math.min(n + 1, rows.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(n => Math.max(n - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (open && rows[active]) pick(rows[active]); }
    else if (e.key === "Escape" || e.key === "Tab") { setOpen(false); setQuery(""); }
  };

  return <div ref={box} style={{ position: "relative" }}>
    {chosen.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 7 }}>{chosen.map(c =>
      <span key={c} style={chip}>{c}<button type="button" aria-label={`Remove ${c}`} style={chipX} onClick={() => onChange(chosen.filter(x => x !== c).join(", "))}>×</button></span>)}</div>}
    <input role="combobox" aria-label={label} aria-expanded={open} aria-controls={id} aria-autocomplete="list" autoComplete="off" data-matrimonial-structured-skip="true"
      style={{ ...field, borderColor: invalid ? "#dc2626" : "#8fa698" }} placeholder={!multi && value ? value : placeholder}
      value={open ? query : multi ? "" : value}
      onFocus={() => { setOpen(true); setQuery(""); setActive(0); }} onClick={() => setOpen(true)}
      onChange={e => { setQuery(e.target.value); setActive(0); setOpen(true); }} onKeyDown={key}/>
    {open && <ul id={id} role="listbox" aria-label={label} style={menu}>
      {rows.length === 0 && <li style={{ ...item, cursor: "default" }}>Nothing found · کچھ نہیں ملا</li>}
      {rows.map((o, i) => <li key={o} role="option" aria-selected={!multi && o === value} style={{ ...item, background: i === active ? "#e6f1ea" : "white", fontWeight: o === value ? 700 : 500 }}
        onPointerEnter={() => setActive(i)} onClick={() => pick(o)}>{isNew && i === rows.length - 1 ? `Use “${o}” · یہی نام لکھیں` : o}</li>)}
    </ul>}
  </div>;
}
const field: React.CSSProperties = { width: "100%", boxSizing: "border-box", minHeight: 48, border: "1px solid", borderRadius: 9, padding: "12px 13px", fontSize: 17, color: "#1f2b24", background: "white" };
const menu: React.CSSProperties = { position: "absolute", zIndex: 40, left: 0, right: 0, margin: "4px 0 0", padding: 4, listStyle: "none", maxHeight: 280, overflowY: "auto", background: "white", border: "1px solid #8fa698", borderRadius: 9, boxShadow: "0 12px 30px rgba(0,0,0,.18)" };
const item: React.CSSProperties = { padding: "12px 12px", minHeight: 44, boxSizing: "border-box", fontSize: 17, color: "#1f2b24", borderRadius: 6, cursor: "pointer" };
const chip: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 4, background: "#e6f1ea", color: "#143d25", border: "1px solid #b9d3c3", borderRadius: 999, padding: "2px 4px 2px 12px", fontSize: 16, fontWeight: 600 };
const chipX: React.CSSProperties = { border: 0, background: "transparent", color: "#8a2f1c", fontSize: 20, lineHeight: 1, minWidth: 32, minHeight: 32, cursor: "pointer" };
