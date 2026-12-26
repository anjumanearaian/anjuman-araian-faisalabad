// GOV-03/09: what the other family sees after both families said yes, on top of the basic facts. A fixed list of fields.
// Never here: CNIC, home address, income, CV, papers, the candidate's phone number or any office note.
const obj = (v: any) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const text = (v: unknown, max = 600) => { const t = Array.isArray(v) ? v.filter(Boolean).join(", ") : String(v ?? "").trim(); return t ? t.slice(0, max) : undefined; };
const choice = (v: any) => text([v?.primary, v?.secondary, v?.acceptable].flatMap(x => Array.isArray(x) ? x : x ? [x] : []));
const FAMILY = ["fatherName", "fatherOccupation", "motherOccupation", "biradari", "brothers", "brothersMarried", "sisters", "sistersMarried", "houseStatus", "motherTongue", "aboutMe", "aboutFamily"] as const;
export function biodataDetails(p: any) {
  const d = obj(p?.profileData), pref = obj(p?.preferenceData), family = obj(d.family), work = obj(d.work), age = obj(pref.age);
  return {
    family: Object.fromEntries(FAMILY.map(k => [k, text(family[k])]).filter(([, v]) => v)),
    familySetup: text(d.familySetup), sect: d.sect === "Prefer not to specify" ? undefined : text(d.sect), languages: text(d.languages), hobbies: text(d.hobbies), relocation: text(d.relocation),
    degree: text(d.degree), homeDistrict: text(d.homeDistrict), children: text(typeof d.children === "object" ? "" : d.children), timeline: text(d.marriageTimeline),
    nationality: text(p?.nationality || d.nationality), work: { type: text(p?.employmentType || d.employmentType), designation: text(work.designation), businessName: text(work.businessName), businessNature: text(work.businessNature) },
    wishes: { age: age.min || age.max ? `${age.min || "Any"} – ${age.max || "Any"}` : undefined, education: choice(pref.education), profession: choice(pref.profession), city: choice(pref.city), country: choice(pref.country), maritalStatus: choice(pref.maritalStatus), notes: text(pref.notes) },
  };
}
