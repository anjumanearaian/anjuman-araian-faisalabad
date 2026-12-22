// GOV-01/05/14: one leadership hierarchy for the admin and the public website.
// The Roles list (GovernanceRoleMaster.displayOrder) is the single source of order. The website only
// groups posts into sections; it never invents its own order. Agreed sequence (Anjuman office, 22 Dec 2026):
// President and General Secretary at the top, then Senior Vice Presidents, Vice Presidents, other office
// bearers, then executive members. The Election Commission is shown as its own independent body.

export type LeadershipTier = "patron" | "president" | "general_secretary" | "senior_vice_president" | "vice_president" | "office_bearer" | "executive" | "election";

export const TIER_ORDER: LeadershipTier[] = ["patron", "president", "general_secretary", "senior_vice_president", "vice_president", "office_bearer", "executive"];

export const TIER_TITLES: Record<LeadershipTier, string> = {
  patron: "Patrons",
  president: "President",
  general_secretary: "General Secretary",
  senior_vice_president: "Senior Vice Presidents",
  vice_president: "Vice Presidents",
  office_bearer: "Office Bearers",
  executive: "Executive Members",
  election: "Election Commission",
};

export const key = (v: unknown) => String(v ?? "").toLowerCase().replace(/[._\-–]/g, " ").replace(/\s+/g, " ").trim();

export function leadershipTier(role: string): LeadershipTier {
  const r = key(role);
  if (r.includes("election commission")) return "election";
  if (r.includes("patron")) return "patron";
  if (r === "president" || r === "chairman" || r === "chairperson") return "president";
  if (r.includes("general secretary")) return "general_secretary";
  if (r.includes("senior vice president")) return "senior_vice_president";
  if (r.includes("vice president")) return "vice_president";
  if (r.includes("executive member") || r === "member") return "executive";
  return "office_bearer";
}

export type LeadershipInput = { memberId: string; fullName: string; city?: string | null; photoUrl?: string | null; role: string; rank?: number | null; period?: string | null; unitName: string; unitType: string };
export type LeadershipPerson = { memberId: string; fullName: string; city: string | null; photoUrl: string | null; role: string; period: string | null; order: number; tier: LeadershipTier };

/** Orders people by the Roles list, keeps one card per person per tier group (their highest post). */
export function buildLeadership(rows: LeadershipInput[], roleOrder: Map<string, number>) {
  const orderOf = (role: string, rank?: number | null) => roleOrder.get(key(role)) ?? (900 + (rank ?? 99));
  const person = (r: LeadershipInput): LeadershipPerson => ({ memberId: r.memberId, fullName: r.fullName, city: r.city ?? null, photoUrl: r.photoUrl ?? null, role: r.role, period: r.period ?? null, order: orderOf(r.role, r.rank), tier: leadershipTier(r.role) });
  const sort = (a: LeadershipPerson, b: LeadershipPerson) => a.order - b.order || a.fullName.localeCompare(b.fullName);
  const best = (list: LeadershipPerson[]) => {
    const byMember = new Map<string, LeadershipPerson>();
    for (const p of list.sort(sort)) if (!byMember.has(p.memberId)) byMember.set(p.memberId, p);
    return [...byMember.values()].sort(sort);
  };

  const council = best(rows.filter((r) => r.unitType === "cabinet").map(person).filter((p) => p.tier !== "election"));
  const election = best(rows.filter((r) => leadershipTier(r.role) === "election" || key(r.unitName).includes("election commission")).map((r) => ({ ...person(r), tier: "election" as const })));
  const sections = TIER_ORDER.map((tier) => ({ tier, title: TIER_TITLES[tier], people: council.filter((p) => p.tier === tier) })).filter((s) => s.people.length);
  return { sections, election };
}
