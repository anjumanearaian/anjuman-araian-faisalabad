import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "../components/PageHeader";
import { apiClient } from "../lib/apiClient";
import { UserRound } from "lucide-react";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

type LeadershipPerson = { memberId: string; fullName: string; city: string | null; photoUrl: string | null; role: string; period: string | null; tier: string };
type LeadershipData = { sections: Array<{ tier: string; title: string; people: LeadershipPerson[] }>; election: LeadershipPerson[] };

function MemberCard({ member, featured = false }: { member: LeadershipPerson; featured?: boolean }) {
  return (
    <article style={{
      textAlign: "center",
      padding: featured ? "22px 18px" : "18px 14px",
      background: "white",
      borderRadius: 14,
      border: `1px solid ${featured ? "rgba(200,160,74,.55)" : "#e6ebe7"}`,
      boxShadow: featured ? "0 10px 28px rgba(26,77,46,.10)" : "0 4px 16px rgba(26,77,46,.05)",
      minHeight: featured ? 210 : 190,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
    }}>
      <div style={{ width: featured ? 82 : 68, height: featured ? 82 : 68, borderRadius: "50%", overflow: "hidden", background: "#f4f7f5", border: `3px solid ${GOLD}`, display: "grid", placeItems: "center", color: GREEN, marginBottom: 12 }}>
        {member.photoUrl ? <img src={member.photoUrl} alt={member.fullName} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <UserRound size={featured ? 34 : 28} />}
      </div>
      <h3 style={{ margin: 0, color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: featured ? 18 : 15, lineHeight: 1.28 }}>{member.fullName}</h3>
      <div style={{ color: GOLD, fontWeight: 900, fontSize: 11.5, marginTop: 6 }}>{member.role}</div>
      <div style={{ color: "#89928c", fontSize: 11, marginTop: 4 }}>{member.city || "Faisalabad"}</div>
    </article>
  );
}

function Section({ title, members, columns = 3, note }: { title: string; members: LeadershipPerson[]; columns?: number; note?: string }) {
  if (!members.length) return null;
  return (
    <section style={{ marginTop: 30 }}>
      <h2 style={{ textAlign: "center", color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 20, margin: note ? "0 0 4px" : "0 0 16px" }}>{title}</h2>
      {note && <p style={{ textAlign: "center", color: "#7b867f", fontSize: 13, margin: "0 0 16px" }}>{note}</p>}
      <div className="council-grid" style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(columns, Math.max(1, members.length))}, minmax(0, 1fr))`, gap: 16 }}>
        {members.map((member) => <MemberCard key={`${member.memberId}-${member.role}`} member={member} />)}
      </div>
    </section>
  );
}

export function CabinetPage() {
  const [data, setData] = useState<LeadershipData>({ sections: [], election: [] });
  const [loading, setLoading] = useState(true);

  // GOV-01/05/14: same Roles list order as the admin Operations Center; no separate order is kept here.
  useEffect(() => {
    apiClient<LeadershipData>("/governance/public/leadership")
      .then((d) => setData({ sections: d.sections || [], election: d.election || [] }))
      .catch(() => setData({ sections: [], election: [] }))
      .finally(() => setLoading(false));
  }, []);

  const groups = useMemo(() => {
    const of = (tier: string) => data.sections.find((s) => s.tier === tier)?.people || [];
    const top = [...of("president"), ...of("general_secretary")];
    const rest = data.sections.filter((s) => !["president", "general_secretary"].includes(s.tier));
    return { top, rest };
  }, [data]);
  const members = data.sections.flatMap((s) => s.people);

  return (
    <div>
      <PageHeader title="Executive Council" subtitle="Current office bearers and executive leadership" breadcrumb={["Home", "Leadership", "Executive Council"]} />
      <section style={{ maxWidth: 1120, margin: "0 auto", padding: "54px 24px 64px" }}>
        <p style={{ color: "#66736b", fontSize: 15, lineHeight: 1.8, textAlign: "center", maxWidth: 900, margin: "0 auto 34px" }}>
          This page is linked directly to the active Governance & Operations assignments. When an authorized administrator updates an office bearer, the public hierarchy follows the same record and does not maintain a second duplicate leadership list.
        </p>

        {loading && <div style={{ textAlign: "center", color: "#7b867f", padding: 36 }}>Loading current Executive Council...</div>}
        {!loading && members.length === 0 && <div style={{ textAlign: "center", color: "#7b867f", padding: 36, background: "#fafbf9", border: "1px dashed #d8dfda", borderRadius: 12 }}>No active Executive Council assignments are currently published.</div>}

        {!loading && groups.top.length > 0 && <div className="council-grid" style={{ display: "grid", gridTemplateColumns: `repeat(${groups.top.length}, minmax(0, 1fr))`, gap: 18, maxWidth: groups.top.length > 1 ? 700 : 340, margin: "0 auto" }}>{groups.top.map((member) => <MemberCard key={`${member.memberId}-${member.role}`} member={member} featured />)}</div>}
        {groups.rest.map((section) => <Section key={section.tier} title={section.title} members={section.people} columns={section.tier === "executive" || section.tier === "office_bearer" ? 4 : 3} />)}
        {!loading && data.election.length > 0 && <Section title="Election Commission" note="An independent body that conducts the Anjuman's elections." members={data.election} columns={3} />}
      </section>
      <style>{`
        @media(max-width:900px){.council-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
        @media(max-width:560px){.council-grid{grid-template-columns:1fr!important}}
      `}</style>
    </div>
  );
}
