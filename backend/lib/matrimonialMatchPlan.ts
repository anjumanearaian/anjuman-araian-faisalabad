// GOV-09/12: who gets a match email. Kept apart from sending so the rule can be tested alone.
export const MATCH_MAIL_GAP_MS = 24 * 60 * 60 * 1000, MATCH_MAIL_MAX_PER_RUN = 20;
export const matchMailDue = (last: unknown, now = Date.now()) => { const t = last ? new Date(last as any).getTime() : NaN; return !Number.isFinite(t) || now - t >= MATCH_MAIL_GAP_MS; };
export type Person = { id: string; profileCode: string; accountEmail?: string | null; lastMatchNotificationAt?: unknown };
/** The family whose file changed comes first; the others follow by best score, up to the limit for one run. */
export function planMatchMail(current: Person, found: { target: Person; score: number }[], now = Date.now()) {
  if (!found.length) return [];
  const sorted = [...found].sort((a, b) => b.score - a.score), used = new Set<string>();
  return [{ person: current, count: found.length, best: sorted[0].score }, ...sorted.map(f => ({ person: f.target, count: 1, best: f.score }))]
    .filter(x => { const to = String(x.person.accountEmail || "").trim().toLowerCase(); if (!to || used.has(to) || !matchMailDue(x.person.lastMatchNotificationAt, now)) return false; used.add(to); return true; })
    .slice(0, MATCH_MAIL_MAX_PER_RUN);
}
