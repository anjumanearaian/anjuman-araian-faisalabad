// GOV-02/09: who needs an approval before a rishta file opens. Only the Super Admin changes it; the history keeps every answer.
import { useEffect, useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { apiClient } from "../../lib/apiClient";
import "../../../styles/member-self-service.css";

type Rule = { member: boolean; nonMember: boolean };
const PEOPLE = [["member", "Members of the Anjuman", "انجمن کے ممبر"], ["nonMember", "All other people", "جو ممبر نہیں"]] as const;
export function MatrimonialApprovalRule() {
  const { role } = useAdmin(), [rule, setRule] = useState<Rule | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState(""), [error, setError] = useState("");
  useEffect(() => { apiClient<Rule>("/matrimonial/approval-rule", { cache: "no-store" }).then(setRule).catch((e) => setError(e?.message || "This could not be loaded.")); }, []);
  const change = async (key: keyof Rule, needed: boolean) => {
    if (!rule || rule[key] === needed) return;
    if (!needed && key === "nonMember" && !window.confirm("Files of people who are not members will then open without any check by the office. Continue?")) return;
    setBusy(true); setNote(""); setError("");
    try { setRule(await apiClient<Rule>("/matrimonial/approval-rule", { method: "PUT", body: JSON.stringify({ ...rule, [key]: needed }) })); setNote("Saved. It counts for files that are sent from now on."); }
    catch (e: any) { setError(e?.message || "This could not be saved."); } finally { setBusy(false); }
  };
  return <section className="aea-self aea-self__card" aria-label="Who needs approval" style={{ marginBottom: 16 }}>
    <h3 style={{ marginTop: 0 }}>Who needs approval? · منظوری کس کے لیے؟</h3>
    <p style={{ fontSize: 16, lineHeight: 1.6 }}>A file without approval opens as soon as the family sends it. Name, photo and number always stay private until both families say yes.</p>
    {rule && PEOPLE.map(([key, name, ur]) => <fieldset key={key} disabled={busy || role !== "super_admin"} style={{ border: 0, borderTop: "1px solid #dfe6e1", margin: 0, padding: "12px 0", minWidth: 0 }}><legend style={{ fontSize: 17, fontWeight: 700, color: "#1a4d2e", padding: "0 10px 0 0" }}>{name} · {ur}</legend>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{([[false, "No approval needed"], [true, "Office approves first"]] as const).map(([v, text]) => <label key={text} style={{ display: "flex", alignItems: "center", gap: 9, minHeight: 46, flex: "1 1 220px", maxWidth: 320, boxSizing: "border-box", padding: "0 14px", border: `1px solid ${rule[key] === v ? "#1a4d2e" : "#b9c8be"}`, background: rule[key] === v ? "#e6f1ea" : "white", borderRadius: 9, fontSize: 16, fontWeight: 600, cursor: "pointer" }}><input type="radio" name={`approval-${key}`} style={{ width: 20, height: 20, minHeight: 0, flex: "none", margin: 0 }} checked={rule[key] === v} onChange={() => void change(key, v)} />{text}</label>)}</div></fieldset>)}
    {role !== "super_admin" && <p style={{ fontSize: 15 }}>Only the Super Admin can change this.</p>}
    {note && <p role="status" className="aea-self__notice">{note}</p>}{error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
  </section>;
}
