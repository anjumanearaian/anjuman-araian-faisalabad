import { usePageText } from "../../lib/siteContentStore";
import { Link } from "react-router";
import { ArrowRight, Building2 } from "lucide-react";
import { isTopPackage } from "../../../../backend/lib/membershipFees";
import { OffersBlock } from "../Offers";
import { BusinessLogo } from "../BusinessLogo";
import { PackageMarks } from "../PackageCards";
import { LogoRow, useSponsors } from "../SponsorLogos";

function discountPercent(value?: string) {
  const clean = String(value || "").trim();
  const standalone = clean.match(/^(\d+(?:\.\d+)?)\s*%?$/);
  if (standalone) return standalone[1];
  return clean.match(/(\d+(?:\.\d+)?)\s*%/)?.[1] || "";
}

export default function BusinessSpotlightSection() {
  const t = usePageText("home");
  const { packages, sponsors } = useSponsors();
  // The top package gets the large cards. Other sponsors follow as a row of logos.
  const top = sponsors.filter((b) => isTopPackage(packages[b.sponsorshipPackage])), display = top.length ? top : sponsors, others = top.length ? sponsors.filter((b) => !top.includes(b)) : [];
  const shouldScroll = display.length > 5;
  const sliderItems = shouldScroll ? [...display, ...display] : display;

  return <section className="home-section home-business-section home-business-slider-section">
    <div className="home-shell">
      <div className="home-heading">
        <div><span className="home-eyebrow home-eyebrow--green">{t.partners_eyebrow}</span><h2>{t.partners_heading}</h2><p className="home-business-intro">{t.partners_text}</p></div>
        <Link to="/business">View Business Community <ArrowRight size={17} /></Link>
      </div>
      {display.length ? <div className="home-partner-slider" aria-label="Business sponsors">
        <div className={`home-partner-track ${shouldScroll ? "home-partner-track--moving" : "home-partner-track--static"}`}>
          {sliderItems.map((business, index) => {
            const percent = discountPercent(business.discountOffer);
            return <Link to={`/business/${business.slug}`} className="home-partner-card" key={`${business.id}-${index}`} aria-label={`${business.businessName} business listing`}>
              <div className="home-partner-logo">
                <BusinessLogo name={business.businessName} logo={business.logoUrl} icon={business.iconUrl} use="strip" size={104} max={126} border="0" />
                {percent && <span className="home-partner-discount" aria-label={`${percent}% discount for Anjuman members`}>
                  <b>{percent}%</b>
                  <small>OFF</small>
                </span>}
              </div>
              <strong className="home-partner-name">{business.businessName}</strong>
              <PackageMarks p={packages[business.sponsorshipPackage]} small center />
            </Link>;
          })}
        </div>
      </div> : <div className="home-partner-empty"><Building2 size={28}/><div><strong>Our sponsors</strong><p>Approved businesses with a sponsor package appear here by themselves with their logo.</p></div></div>}
      {others.length > 0 && <div style={{ marginTop: 18 }}><LogoRow list={others} /></div>}
      <OffersBlock limit={6} style={{ marginTop: 44 }} />
    </div>
  </section>;
}
