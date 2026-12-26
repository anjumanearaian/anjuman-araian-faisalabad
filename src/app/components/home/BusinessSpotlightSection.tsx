import { usePageText } from "../../lib/siteContentStore";
import { Link } from "react-router";
import { ArrowRight, Building2 } from "lucide-react";
import { BusinessLinks } from "../BusinessLinks";
import { OffersBlock } from "../Offers";
import { LogoStrip, useSponsors } from "../SponsorLogos";
import { useParts } from "../../lib/siteParts";

export default function BusinessSpotlightSection() {
  const t = usePageText("home"), { sponsors } = useSponsors(), { open } = useParts();
  // Araian Bazaar is a part of its own: its button stays when only the directory is closed.
  if (!open("business")) return open("bazaar") ? <section className="home-section home-business-section"><div className="home-shell"><BusinessLinks /></div></section> : null;
  return <section className="home-section home-business-section home-business-slider-section">
    <div className="home-shell">
      <div className="home-heading">
        <div><span className="home-eyebrow home-eyebrow--green">{t.partners_eyebrow}</span><h2>{t.partners_heading}</h2><p className="home-business-intro">{t.partners_text}</p></div>
        <Link to="/business">View Business Community <ArrowRight size={17} /></Link>
      </div>
      <BusinessLinks />
      {!open("logos_home") ? null : sponsors.length ? <LogoStrip list={sponsors} />
        : <div className="home-partner-empty"><Building2 size={28}/><div><strong>Our sponsors</strong><p>Approved businesses with a sponsor package appear here by themselves with their logo.</p></div></div>}
      <OffersBlock limit={6} style={{ marginTop: 44 }} />
    </div>
  </section>;
}
