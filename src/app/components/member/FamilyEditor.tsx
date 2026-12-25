// GOV-03/09: the member keeps their own private family record up to date. Uses the existing audited member save.
import { ChildGender } from "../ChildGender";
import { useState } from "react";
import { apiClient } from "../../lib/apiClient";
import { childEducationLevels, type FamilyInfo, type Member, type MemberChild } from "../../lib/memberStore";
import "../../../styles/member-self-service.css";

const FIELDS = ["spouseName", "childrenCount", "familyBranch", "familyCity", "familyContactName", "familyContactNumber", "emergencyContactName", "emergencyContactNumber", "emergencyRelationship"] as const;
type FamilyField = typeof FIELDS[number];
const PHONE = /^\+?[0-9\s-]{10,20}$/;
const MAX_CHILDREN = 20;

export function FamilyEditor({ member, onSaved, onCancel }: { member: Member; onSaved: () => Promise<void> | void; onCancel: () => void }) {
  const saved = (member.family || member.familyInfo || {}) as Partial<FamilyInfo>;
  const [family, setFamily] = useState(() => Object.fromEntries(FIELDS.map((key) => [key, String(saved[key] ?? "")])) as Record<FamilyField, string>);
  const [children, setChildren] = useState<MemberChild[]>(() => (member.children || []).map(({ id, fullName, dob, education, gender }) => ({ id, fullName: fullName || "", dob: dob || "", education: education || "", gender: gender || "" })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (key: FamilyField, value: string) => setFamily((old) => ({ ...old, [key]: value }));
  const setChild = (index: number, key: "fullName" | "dob" | "education" | "gender", value: string) => setChildren((old) => old.map((child, i) => (i === index ? { ...child, [key]: value } : child)));
  // The first click opens one row per child already counted, so the saved number does not drop by accident.
  const addChild = () => setChildren((old) => {
    const rows = old.length ? 1 : Math.min(MAX_CHILDREN, Math.max(1, Math.floor(Number(family.childrenCount)) || 1));
    return [...old, ...Array.from({ length: rows }, () => ({ fullName: "", dob: "", education: "" }))];
  });
  const text = (key: FamilyField, label: string, type = "text") => <label>{label}<input type={type} value={family[key]} maxLength={key.endsWith("Number") ? 20 : 120} onChange={(e) => set(key, e.target.value)} /></label>;

  const save = async () => {
    if (saving) return;
    if (children.some((child) => !child.fullName.trim())) return setError("Enter the name of each child, or remove the empty row.");
    for (const key of ["familyContactNumber", "emergencyContactNumber"] as const) if (family[key].trim() && !PHONE.test(family[key].trim())) return setError("Enter a valid phone number, for example 0300-1234567.");
    setSaving(true); setError("");
    try {
      await apiClient(`/members/${member.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          familyInfo: Object.fromEntries(FIELDS.map((key) => [key, family[key].trim()])),
          // Without child rows the number typed above is kept; with rows the server counts them.
          ...(children.length ? { children: children.map((child) => ({ ...(child.id ? { id: child.id } : {}), fullName: child.fullName.trim(), dob: child.dob, education: child.education, gender: child.gender || "" })) } : {}),
        }),
      });
      await onSaved();
    } catch (e: any) { setError(e?.message || "Family information could not be saved. Please try again."); setSaving(false); }
  };

  return <form className="aea-self" onSubmit={(e) => { e.preventDefault(); void save(); }}>
    <h4>Spouse and children</h4>
    <div className="aea-self__grid">
      {text("spouseName", "Spouse name")}
      {children.length ? <label>Number of children<input value={children.length} readOnly /></label>
        : <label>Number of children<input type="number" min={0} max={MAX_CHILDREN} value={family.childrenCount} onChange={(e) => set("childrenCount", e.target.value)} /></label>}
    </div>
    <div className="aea-self__list">
      {children.map((child, index) => <fieldset className="aea-self__card" key={child.id || `new-${index}`} style={{ margin: 0 }}>
        <legend style={{ fontWeight: 700, color: "#1a4d2e" }}>Child {index + 1}</legend>
        <div className="aea-self__grid" style={{ marginTop: 0 }}>
          <label className="aea-self__wide">Name<input value={child.fullName} maxLength={120} onChange={(e) => setChild(index, "fullName", e.target.value)} /></label>
          <div className="aea-self__wide"><ChildGender name={`child-gender-${index}`} value={child.gender} onChange={(v) => setChild(index, "gender", v)}/></div>
          <label>Date of birth (optional)<input type="date" value={child.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setChild(index, "dob", e.target.value)} /></label>
          <label>Education (optional)<select value={child.education} onChange={(e) => setChild(index, "education", e.target.value)}>
            <option value="">Select</option>{child.education && !childEducationLevels.includes(child.education) && <option>{child.education}</option>}{childEducationLevels.map((level) => <option key={level}>{level}</option>)}
          </select></label>
        </div>
        {!child.id && <button type="button" className="aea-self__button aea-self__button--plain" style={{ marginTop: 14 }} onClick={() => setChildren((old) => old.filter((_, i) => i !== index))}>Remove this row</button>}
      </fieldset>)}
      {children.length < MAX_CHILDREN && <div><button type="button" className="aea-self__button aea-self__button--plain" onClick={addChild}>{children.length ? "Add another child" : "Add children's details"}</button></div>}
    </div>
    {children.some((child) => child.id) && <p className="aea-self__muted">To remove a child already saved here, contact the Anjuman office.</p>}

    <div className="aea-self__section"><h4>Family</h4><div className="aea-self__grid">
      {text("familyBranch", "Family branch / biradari")}{text("familyCity", "Family city / area")}{text("familyContactName", "Family contact person")}{text("familyContactNumber", "Family contact number", "tel")}
    </div></div>
    <div className="aea-self__section"><h4>Emergency contact</h4><div className="aea-self__grid">
      {text("emergencyContactName", "Name")}{text("emergencyContactNumber", "Phone number", "tel")}{text("emergencyRelationship", "Relationship to you")}
    </div></div>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    <div className="aea-self__actions">
      <button className="aea-self__button" disabled={saving}>{saving ? "Saving…" : "Save family information"}</button>
      <button type="button" className="aea-self__button aea-self__button--plain" disabled={saving} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}
