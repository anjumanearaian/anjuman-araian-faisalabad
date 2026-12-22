import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router";
import logo from "../../../imports/logo.png";
import { fetchHomepageStatistics } from "../../lib/memberDirectoryStore";
import { getSiteSettings, subscribeSiteSettings, type MembershipTier } from "../../lib/settingsStore";

/** Settings hold fees as text such as "Rs. 3,000 once"; show the amount only. */
function feeAmount(tier: MembershipTier) {
  const amount = String(tier.fee || "").match(/Rs\.?\s*([\d,]+)/i)?.[1];
  return amount ? `Rs ${amount}` : tier.fee;
}

// GOV-03/09: public invitation only. Fees come from the admin's settings and the
// member count from the homepage API; the card is a sample and holds no member data.
export default function JoinSection() {
  const settings = useSyncExternalStore(subscribeSiteSettings, getSiteSettings, getSiteSettings);
  const [members, setMembers] = useState(0);

  useEffect(() => {
    let live = true;
    fetchHomepageStatistics()
      .then((stats) => { if (live) setMembers(stats.approvedMembers); })
      .catch(() => { /* the heading reads correctly without the count */ });
    return () => { live = false; };
  }, []);

  const lifetime = settings.membershipTiers?.find((tier) => tier.type === "life");
  const annual = settings.membershipTiers?.find((tier) => tier.type === "ordinary");

  return <section className="home-join" aria-labelledby="home-join-title">
    <svg className="home-join__curve" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 40C420 -20 940 100 1440 20V90H0Z" fill="#d6ae57" />
      <path d="M0 54C420 -4 940 112 1440 34V90H0Z" fill="#123d27" />
    </svg>
    <div className="home-shell home-join__grid">
      <div>
        <h2 id="home-join-title">{members > 0 ? `${members.toLocaleString("en-US")} members have joined.` : "Join our community."} Your place is waiting.</h2>
        <div className="home-join__fees">
          {lifetime && <p className="home-join__fee home-join__fee--gold"><strong>{feeAmount(lifetime)}</strong>Lifetime member, paid once</p>}
          {annual && <p className="home-join__fee"><strong>{feeAmount(annual)}</strong>Annual member, each year</p>}
        </div>
        <Link className="home-join__button" to="/member/register">Become a member</Link>
      </div>
      <div className="home-join__card" role="img" aria-label="Sample of the digital member card, with your photo, name and membership">
        <div className="home-join__card-top"><img src={logo} alt="" width={56} height={56} loading="lazy" /><span>Anjuman-e-Araian Faisalabad</span></div>
        <div className="home-join__card-body">
          <div className="home-join__photo">Your photo</div>
          <p><strong>Your name</strong>Lifetime Member<small>Your own digital card, checked by QR code</small></p>
        </div>
      </div>
    </div>
  </section>;
}
