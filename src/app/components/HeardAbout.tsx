// GOV-03/14: one small question under every form, so the office knows where people come from. It is optional.
import { useEffect, useId, useState } from "react";
import { HEARD_OPTIONS } from "../../../backend/lib/heardAbout";
import { setHeard } from "../lib/heardAnswer";

export function HeardAbout() {
  const id = useId(), [value, setValue] = useState("");
  useEffect(() => { setHeard(value); return () => setHeard(""); }, [value]);
  return <div style={{ margin: "20px 0", padding: 16, borderRadius: 11, border: "1px solid #dce6df", background: "#f6faf7" }}>
    <label htmlFor={id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "2px 16px", color: "#1a4d2e", fontWeight: 700, fontSize: 16, marginBottom: 8 }}><span>How did you hear about the Anjuman? (optional)</span><span lang="ur" dir="rtl" style={{ fontSize: 17 }}>آپ کو انجمن کا کیسے پتا چلا؟</span></label>
    <select id={id} value={value} onChange={(e) => setValue(e.target.value)} style={{ width: "100%", minHeight: 48, fontSize: 16, padding: "8px 12px", borderRadius: 8, border: "1px solid #9fb0a5", background: "white", color: "#1f2b24", boxSizing: "border-box" }}>
      <option value="">Choose one · ایک چنیں</option>
      {HEARD_OPTIONS.map((o) => <option key={o.key} value={o.key}>{`${o.en} · ${o.ur}`}</option>)}
    </select>
  </div>;
}
