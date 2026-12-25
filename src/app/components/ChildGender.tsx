// GOV-03/14: boy or girl, one click for each child.
const OPTIONS = [["male", "Boy · لڑکا"], ["female", "Girl · لڑکی"]] as const;
export function ChildGender({ name, value, onChange }: { name: string; value?: string | null; onChange: (value: string) => void }) {
  return <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}><legend style={{ padding: 0, marginBottom: 6, color: "#1a4d2e", fontWeight: 700, fontSize: 14 }}>Boy or girl</legend>
    <div style={{ display: "flex", gap: 8 }}>{OPTIONS.map(([key, text]) => { const on = value === key; return <label key={key} style={{ display: "inline-flex", alignItems: "center", gap: 7, minHeight: 44, padding: "0 13px", borderRadius: 8, border: `1px solid ${on ? "#1a4d2e" : "#b9c8be"}`, background: on ? "#e4f0e8" : "white", color: "#1f2b24", fontWeight: 700, fontSize: 15, cursor: "pointer", whiteSpace: "nowrap" }}>
      <input type="radio" name={name} checked={on} onChange={() => onChange(key)} style={{ width: 18, height: 18, margin: 0, accentColor: "#1a4d2e" }} />{text}</label>; })}</div>
  </fieldset>;
}
