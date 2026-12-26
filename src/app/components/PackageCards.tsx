// GOV-03/04: listing packages with the member and the non-member price side by side, from the one approved record.
import { BadgeCheck, Check, Minus, Star } from "lucide-react";
import { Link } from "react-router";
import { useParts } from "../lib/siteParts";
import { benefitLines, packageFeatures, promoLines, promoWorth, type BusinessFee } from "../../../backend/lib/membershipFees";
import { usePromoRates, useSponsorshipPackages } from "../lib/businessStore";

const GREEN = "#1a4d2e", GOLD = "#c8a04a";
const rs = (n: number) => `Rs. ${n.toLocaleString("en-US")}`;
export const openPackages = (view: Record<string, BusinessFee>) => Object.values(view).filter((p) => p.active);

/** Stars and the Approved Business mark, as set for the package in Admin. */
export function PackageMarks({ p, small, center }: { p?: BusinessFee; small?: boolean; center?: boolean }) {
  if (!p || (!p.stars && !p.approvedMark)) return null;
  return <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: center ? "center" : undefined, gap: "4px 10px" }}>
    {p.stars > 0 && <span role="img" aria-label={`${p.name}, level ${p.stars} of 5`} title={`${p.name} package`} style={{ display: "inline-flex", gap: 1 }}>{Array.from({ length: p.stars }, (_, i) => <Star key={i} size={small ? 14 : 17} color={GOLD} fill={GOLD} aria-hidden />)}</span>}
    {p.approvedMark && <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: GREEN, fontWeight: 700, fontSize: center ? 12 : small ? 13 : 14, whiteSpace: "nowrap" }}><BadgeCheck size={16} aria-hidden />Approved Business</span>}
  </span>;
}

/** `choose` makes the cards a choice on the form; `member` marks the price this person pays. */
export function PackageCards({ member, value, choose }: { member?: boolean; value?: string; choose?: (key: string) => void }) {
  const { open } = useParts();
  const list = openPackages(useSponsorshipPackages()), rates = usePromoRates();
  return <div role={choose ? "radiogroup" : undefined} aria-label={choose ? "Listing package" : undefined} style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,240px),1fr))" }}>{list.map((p) => {
    const picked = value === p.key, worth = promoWorth(p, rates), saving = p.amount - p.memberAmount;
    const price = (label: string, amount: number, mine: boolean | undefined) => <div style={{ flex: "1 1 0", minWidth: 0, borderRadius: 8, padding: "10px 12px", background: mine ? "#eaf4ee" : "#f6f4ef", border: `1px solid ${mine ? GREEN : "transparent"}` }}><span style={{ display: "block", fontSize: 13, color: "#48564d" }}>{label}</span><strong style={{ display: "block", fontSize: 19, color: GREEN }}>{amount === 0 ? "Free · مفت" : rs(amount)}</strong>{mine && <span style={{ fontSize: 13, color: GREEN, fontWeight: 700 }}>Your price</span>}</div>;
    const body = <>
      <span style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "start" }}><strong style={{ color: GREEN, fontSize: 18, fontFamily: "'Playfair Display', serif" }}>{p.name}</strong>{picked && <Check size={20} color={GREEN} aria-label="Chosen" />}</span>
      <span style={{ display: "flex", gap: 8 }}>{price("Member, 1 year", p.memberAmount, member === true)}{price("Non-member, 1 year", p.amount, member === false)}</span>
      {saving > 0 && <span style={{ color: "#6d4f0d", fontWeight: 700, fontSize: 14 }}>Members save {rs(saving)} every year</span>}
      {worth > 0 && <span style={{ color: "#3b473f", fontSize: 14, lineHeight: 1.5 }}>The social media work in it costs {rs(worth)} when a non-member buys it one by one.</span>}
      <PackageMarks p={p} />
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>{[...packageFeatures(p).filter((f) => !f.part || open(f.part)), ...[...promoLines(p, rates), ...benefitLines(p.benefits)].map((text) => ({ text, on: true }))].map((x) => <li key={x.text} style={{ display: "flex", gap: 8, fontSize: 15, color: x.on ? "#3b473f" : "#6f7a73", lineHeight: 1.5 }}>{x.on ? <Check size={16} color={GREEN} style={{ marginTop: 3, flex: "none" }} aria-label="Included" /> : <Minus size={16} color="#8b958f" style={{ marginTop: 3, flex: "none" }} aria-label="Not included" />}<span dir="auto">{x.text}</span></li>)}</ul>
    </>;
    const style: React.CSSProperties = { display: "grid", gap: 12, alignContent: "start", textAlign: "left", background: picked ? "#fffaf0" : "white", border: `2px solid ${picked ? GOLD : "#e1e6e2"}`, borderRadius: 12, padding: 16, font: "inherit", minWidth: 0 };
    return choose ? <button key={p.key} type="button" role="radio" aria-checked={picked} onClick={() => choose(p.key)} style={{ ...style, cursor: "pointer" }}>{body}</button> : <article key={p.key} style={style}>{body}</article>;
  })}</div>;
}

/** Shown to people who are not signed in as an approved member and would pay more. */
export function MemberPriceNote() {
  const list = openPackages(useSponsorshipPackages()), saving = Math.max(0, ...list.map((p) => p.amount - p.memberAmount));
  if (!saving) return null;
  return <p style={{ background: "#fbf3df", border: "1px solid #ead6a2", borderRadius: 10, padding: "12px 14px", margin: "14px 0 0", color: "#4d3a0c", fontSize: 15, lineHeight: 1.6 }}>Approved members save up to {rs(saving)} a year. <Link to="/member/login" style={{ color: GREEN, fontWeight: 700 }}>Log in</Link> to get the member price, or <Link to="/member/register" style={{ color: GREEN, fontWeight: 700 }}>become a member</Link> first.</p>;
}
