// GOV-03/04: what each membership costs and gives, and what a member saves elsewhere. Every number comes from the approved fees.
import { Link } from "react-router";
import { applicantFees, readMembershipFees } from "../../../backend/lib/membershipFees";
import { useSiteSettings } from "../lib/useSiteSettings";
import { useSponsorshipPackages } from "../lib/businessStore";
import { openPackages } from "./PackageCards";

const GREEN = "#1a4d2e";
const rs = (n: number) => (n === 0 ? "Free" : `Rs. ${n.toLocaleString("en-US")}`);
export function MembershipBenefits() {
  const { settings } = useSiteSettings();
  const fees = applicantFees(readMembershipFees(settings.membershipTiers)), shops = openPackages(useSponsorshipPackages());
  const rate = (settings as any).matrimonialFee as { member: number; nonMember: number } | undefined;
  const savings = [...shops.map((p) => ({ name: `${p.name}, business directory, 1 year`, member: p.memberAmount, other: p.amount })), ...(rate ? [{ name: "Matrimonial service", member: rate.member, other: rate.nonMember }] : [])].filter((x) => x.other > x.member);
  if (!fees.length) return null;
  return <section aria-labelledby="membership-benefits" style={{ marginBottom: 40, color: "#33413a" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14, flexWrap: "wrap", marginBottom: 16 }}><h2 id="membership-benefits" style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 26, margin: 0 }}>Membership and its benefits</h2>
      <Link to="/member/register" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 18px", borderRadius: 8, background: GREEN, color: "white", fontWeight: 700, textDecoration: "none" }}>Become a member</Link></div>
    <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,230px),1fr))" }}>{fees.map((f) => <article key={f.type} style={{ border: "1px solid #dfe6e1", borderRadius: 12, padding: 16, minWidth: 0 }}><h3 style={{ color: GREEN, fontSize: 17, margin: 0 }} dir="auto">{f.name}</h3><p style={{ color: "#6d4f0d", fontWeight: 700, fontSize: 18, margin: "4px 0 8px" }}>{f.fee}</p>{f.description && <p dir="auto" style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>{f.description}</p>}{f.eligibility && <p dir="auto" style={{ margin: "8px 0 0", fontSize: 14 }}>Who can join: {f.eligibility}</p>}</article>)}</div>
    {savings.length > 0 && <div style={{ marginTop: 20, border: "1px solid #dfe6e1", borderRadius: 12, padding: 16 }}><h3 style={{ color: GREEN, fontSize: 17, margin: "0 0 6px" }}>What a member saves</h3>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{savings.map((s) => <li key={s.name} style={{ display: "flex", justifyContent: "space-between", gap: "4px 16px", flexWrap: "wrap", padding: "10px 0", borderTop: "1px solid #edf1ee", fontSize: 15 }}><span>{s.name}</span><span>Member <strong style={{ color: GREEN }}>{rs(s.member)}</strong>, non-member {rs(s.other)}</span></li>)}</ul></div>}
  </section>;
}
