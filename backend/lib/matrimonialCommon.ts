// GOV-06/09: what two files share, shown on a match. Only values that both sides gave and that are the same,
// so nothing new about the other candidate is revealed. The city follows the candidate's own permission.
// Sect and income are left out on purpose.
const text = (v: unknown) => typeof v === "string" ? v.trim() : "";
const list = (v: unknown) => (Array.isArray(v) ? v : text(v).split(",")).map(text).filter(Boolean);
const vague = /^(other|others|flexible.*|no preference|prefer not.*)$/i;
export function whatIsCommon(own: any, other: any): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [], a = own?.profileData || {}, b = other?.profileData || {};
  const same = (label: string, x: unknown, y: unknown) => { const v = text(y); if (v && !vague.test(v) && v.toLowerCase() === text(x).toLowerCase()) out.push({ label, value: v }); };
  const shared = (label: string, x: unknown, y: unknown) => { const mine = new Set(list(x).map(v => v.toLowerCase())); const both = list(y).filter(v => !vague.test(v) && mine.has(v.toLowerCase())); if (both.length) out.push({ label, value: both.slice(0, 5).join(", ") }); };
  if (other?.privacyData?.broadLocation !== false) same("City", own?.city, other?.city);
  same("Education", own?.education, other?.education);
  same("Profession", own?.profession, other?.profession);
  same("Marital status", own?.maritalStatus, other?.maritalStatus);
  same("Family", a.familySetup, b.familySetup);
  shared("Languages", a.languages, b.languages);
  shared("Interests", a.hobbies, b.hobbies);
  return out;
}

/** "6 of your 8 wishes match": counts only wishes the other file answers. */
export function requirementsMet(details: any[]): { met: number; total: number; matched: string[]; missed: string[] } {
  const known = (Array.isArray(details) ? details : []).filter(d => d?.known && d.category === "corePreferences");
  const ok = known.filter(d => Number(d.score) >= 60);
  return { met: ok.length, total: known.length, matched: ok.map(d => String(d.criterion)), missed: known.filter(d => !ok.includes(d)).map(d => String(d.criterion)) };
}
