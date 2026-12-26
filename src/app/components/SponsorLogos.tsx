// GOV-03/04: logos of businesses whose package includes a place with the sponsors.
import type { LogoKey } from "../../../backend/lib/sitePartList";
import { useParts } from "../lib/siteParts";
import { useEffect, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { Link } from "react-router";
import { inkUrl } from "../lib/logoFit";
import type { BusinessFee } from "../../../backend/lib/membershipFees";
import { fetchAllBusinesses, useSponsorshipPackages, type Business } from "../lib/businessStore";
import "../../styles/logo-strip.css";

/** Sponsors in directory order, so the top package always comes first. */
export function useSponsors(): { packages: Record<string, BusinessFee>; sponsors: Business[] } {
  const packages = useSponsorshipPackages(), [all, setAll] = useState<Business[]>([]);
  useEffect(() => { let live = true; fetchAllBusinesses(1, 50, false).then((r) => { if (live) setAll(r.data || []); }).catch(() => {}); return () => { live = false; }; }, []);
  return { packages, sponsors: all.filter((b) => packages[b.sponsorshipPackage]?.homepage) };
}
/** One logo in the strip: one colour, clear background, and about the same weight for the eye whatever its shape. */
function StripLogo({ b }: { b: Business }) {
  const src = b.logoUrl || b.iconUrl || "", [ink, setInk] = useState<string | null | undefined>(undefined), [ratio, setRatio] = useState(1);
  useEffect(() => { let live = true; if (src) void inkUrl(src).then((x) => { if (live) setInk(x); }); return () => { live = false; }; }, [src]);
  if (!src || ink === null) return <span className="logo-strip__name">{b.businessName}</span>;
  const height = Math.round(Math.min(92, Math.max(34, Math.sqrt(8000 / ratio))));
  return ink ? <img src={ink} alt="" onLoad={(e) => setRatio(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))} style={{ height, width: Math.round(height * ratio) }} /> : <span style={{ width: 90, height: 60 }} />;
}
/** Logos of the sponsors moving slowly in one line, all in one style. The top package comes first. */
export function LogoStrip({ list, children }: { list: Business[]; children?: ReactNode }) {
  const [still, setStill] = useState(false);
  if (!list.length) return null;
  // Each half is long enough to fill a wide screen, so the line never shows a gap.
  const half = Array.from({ length: Math.max(1, Math.ceil(9 / list.length)) }, () => list).flat();
  const items = (copy: number) => half.map((b, i) => { const first = copy === 0 && i < list.length; return <li key={`${copy}-${i}`} aria-hidden={first ? undefined : true}><Link to={`/business/${b.slug}`} tabIndex={first ? undefined : -1} aria-label={b.businessName} title={b.businessName}><StripLogo b={b} /></Link></li>; });
  return <div className="logo-strip">{children && <p className="logo-strip__text">{children}</p>}
    <div className="logo-strip__view"><ul className={still ? "is-still" : undefined} style={{ animationDuration: `${half.length * 5}s` }}>{items(0)}{items(1)}</ul></div>
    <button type="button" className="logo-strip__stop" aria-label={still ? "Move the logos" : "Stop the logos"} onClick={() => setStill(!still)}>{still ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}</button></div>;
}
export function SponsorLogos({ page, below }: { page: LogoKey; /** Under the content of a page. */ below?: boolean }) {
  const { open } = useParts();
  return open(page) ? <Logos below={below} /> : null;
}
function Logos({ below }: { below?: boolean }) {
  const { sponsors } = useSponsors();
  if (!sponsors.length) return null;
  return <section aria-labelledby="our-sponsors" style={below ? { maxWidth: 1120, margin: "0 auto", padding: "8px 20px 48px", boxSizing: "border-box" } : { marginTop: 48 }}><h2 id="our-sponsors" style={{ color: "#1a4d2e", fontFamily: "'Playfair Display', serif", fontSize: 24, margin: "0 0 6px" }}>Our sponsors</h2><LogoStrip list={sponsors} /></section>;
}
