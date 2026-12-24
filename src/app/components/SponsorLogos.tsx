// GOV-03/04: logos of businesses whose package includes a place with the sponsors.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { BusinessLogo } from "./BusinessLogo";
import { isTopPackage, type BusinessFee } from "../../../backend/lib/membershipFees";
import { fetchAllBusinesses, useSponsorshipPackages, type Business } from "../lib/businessStore";

/** Sponsors in directory order, so the top package always comes first. */
export function useSponsors(): { packages: Record<string, BusinessFee>; sponsors: Business[] } {
  const packages = useSponsorshipPackages(), [all, setAll] = useState<Business[]>([]);
  useEffect(() => { let live = true; fetchAllBusinesses(1, 50, false).then((r) => { if (live) setAll(r.data || []); }).catch(() => {}); return () => { live = false; }; }, []);
  return { packages, sponsors: all.filter((b) => packages[b.sponsorshipPackage]?.homepage) };
}
export function LogoRow({ list, big }: { list: Business[]; big?: (b: Business) => boolean }) {
  return <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12 }}>{list.map((b) => { const large = big?.(b); return <li key={b.id}><Link to={`/business/${b.slug}`} aria-label={b.businessName} title={b.businessName} style={{ display: "grid", placeItems: "center", width: large ? 156 : 116, height: large ? 104 : 76, boxSizing: "border-box", padding: 6, borderRadius: 10, background: "white", border: `1px solid ${large ? "#c8a04a" : "#dfe6e1"}`, color: "#1a4d2e", fontWeight: 700, fontSize: 13, lineHeight: 1.3, textAlign: "center", textDecoration: "none", overflow: "hidden" }}>{b.logoUrl || b.iconUrl ? <BusinessLogo name={b.businessName} logo={b.logoUrl} icon={b.iconUrl} use="strip" size={large ? 88 : 62} max={large ? 142 : 102} border="0" label={false} /> : b.businessName}</Link></li>; })}</ul>;
}
export function SponsorLogos() {
  const { packages, sponsors } = useSponsors();
  if (!sponsors.length) return null;
  return <section aria-labelledby="our-sponsors" style={{ marginTop: 48, background: "#f8f5ef", borderRadius: 14, padding: "24px 16px" }}><h2 id="our-sponsors" style={{ color: "#1a4d2e", fontFamily: "'Playfair Display', serif", fontSize: 22, textAlign: "center", margin: "0 0 16px" }}>Our sponsors</h2><LogoRow list={sponsors} big={(b) => isTopPackage(packages[b.sponsorshipPackage])} /></section>;
}
