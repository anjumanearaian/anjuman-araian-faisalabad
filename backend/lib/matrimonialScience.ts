// AEA-MAT-05 · Server scoring for the research-based compatibility module. GOV-03/09/12.
// Keys must match src/app/lib/matrimonialScience.ts (tests/matrimonial-science.cjs checks this).
// Optional modules never penalise a profile: if either side has not answered, the module is skipped.
// Raw answers stay in profileData.values / .emotional / .personalityItems (never in anonymised, card or match responses).
// Note: profileData.personality is an older free-text field and is not part of scoring.
export const VALUE_KEYS = ["livingArrangement", "wifeCareer", "childrenTimeline", "residenceAbroad", "householdRoles", "furtherStudies"] as const;
export const EMOTIONAL_KEYS = ["conflictApproach", "emotionalExpression", "stressCoping", "reconciliation", "closeness", "readiness"] as const;
export const PERSONALITY_KEYS: { key: string; trait: "E" | "A" | "C" | "N" | "I"; r: boolean }[] = [
  { key: "p1", trait: "E", r: false }, { key: "p2", trait: "A", r: false }, { key: "p3", trait: "C", r: false }, { key: "p4", trait: "N", r: false }, { key: "p5", trait: "I", r: false },
  { key: "p6", trait: "E", r: true }, { key: "p7", trait: "A", r: true }, { key: "p8", trait: "C", r: true }, { key: "p9", trait: "N", r: true }, { key: "p10", trait: "I", r: true },
  { key: "p11", trait: "E", r: false }, { key: "p12", trait: "A", r: false }, { key: "p13", trait: "C", r: false }, { key: "p14", trait: "N", r: false }, { key: "p15", trait: "I", r: true },
  { key: "p16", trait: "E", r: true }, { key: "p17", trait: "A", r: true }, { key: "p18", trait: "C", r: true }, { key: "p19", trait: "N", r: true }, { key: "p20", trait: "I", r: true },
];
const obj = (v: any) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const likert = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0; };
const closeness = (d: number) => d === 0 ? 1 : d === 1 ? .82 : d === 2 ? .55 : d === 3 ? .25 : 0;
type Result = { configured: boolean; known: boolean; score: number; label: string; dealBreakerConflict?: boolean; conflicts?: string[] };

// Values & life expectations: similarity per item; a marked deal-breaker with a gap of 2+ points is a must-fail.
export function valuesCompatibility(a: any, b: any): Result {
  const A = obj(obj(a?.profileData).values), B = obj(obj(b?.profileData).values);
  const scores: number[] = [], conflicts: string[] = [];
  for (const k of VALUE_KEYS) {
    const av = likert(obj(A[k]).v), bv = likert(obj(B[k]).v);
    if (!av || !bv) continue;
    const d = Math.abs(av - bv);
    scores.push(closeness(d));
    if (d >= 2 && (obj(A[k]).dealBreaker === true || obj(B[k]).dealBreaker === true)) conflicts.push(k);
  }
  if (!scores.length) return { configured: false, known: false, score: 1, label: "Not answered by both" };
  const score = scores.reduce((s, v) => s + v, 0) / scores.length;
  return { configured: true, known: true, score, dealBreakerConflict: conflicts.length > 0, conflicts,
    label: conflicts.length ? `Deal-breaker difference on ${conflicts.length} item(s)` : `${scores.length}/${VALUE_KEYS.length} shared life expectations` };
}
// Conflict, communication & emotional style: similarity of preferences (not a wellbeing or health rating).
export function emotionalCompatibility(a: any, b: any): Result {
  const A = obj(obj(a?.profileData).emotional), B = obj(obj(b?.profileData).emotional);
  const scores: number[] = [];
  for (const k of EMOTIONAL_KEYS) { const av = likert(A[k]), bv = likert(B[k]); if (av && bv) scores.push(closeness(Math.abs(av - bv))); }
  if (!scores.length) return { configured: false, known: false, score: 1, label: "Not answered by both" };
  return { configured: true, known: true, score: scores.reduce((s, v) => s + v, 0) / scores.length, label: `${scores.length}/${EMOTIONAL_KEYS.length} shared style answers` };
}
// Mini-IPIP trait means (1–5). Emotional steadiness (N) is excluded from matching so no one is ranked on it.
export function traitMeans(p: any) {
  const ans = obj(obj(p?.profileData).personalityItems), out: Record<string, number | null> = {};
  for (const t of ["E", "A", "C", "N", "I"]) {
    const vals = PERSONALITY_KEYS.filter(i => i.trait === t).map(i => { const v = likert(ans[i.key]); return v ? (i.r ? 6 - v : v) : 0; });
    out[t] = vals.every(Boolean) ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  }
  return out;
}
export function personalityCompatibility(a: any, b: any): Result {
  const A = traitMeans(a), B = traitMeans(b), scores: number[] = [];
  for (const t of ["E", "A", "C", "I"]) { const x = A[t], y = B[t]; if (x != null && y != null) scores.push(Math.max(0, 1 - Math.abs(x - y) / 4)); }
  if (!scores.length) return { configured: false, known: false, score: 1, label: "Not answered by both" };
  return { configured: true, known: true, score: scores.reduce((s, v) => s + v, 0) / scores.length, label: `${scores.length}/4 personality traits compared` };
}
// Share of the optional module answered (for readiness display only; never used to rank).
export function scienceCompletion(profileData: any) {
  const d = obj(profileData), v = obj(d.values), e = obj(d.emotional), p = obj(d.personalityItems);
  const answered = VALUE_KEYS.filter(k => likert(obj(v[k]).v)).length + EMOTIONAL_KEYS.filter(k => likert(e[k])).length + PERSONALITY_KEYS.filter(i => likert(p[i.key])).length;
  return Math.round(answered / (VALUE_KEYS.length + EMOTIONAL_KEYS.length + PERSONALITY_KEYS.length) * 100);
}
