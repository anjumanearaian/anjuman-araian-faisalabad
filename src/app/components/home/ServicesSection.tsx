import { usePageText } from "../../lib/siteContentStore";
import { Link } from "react-router";
import { useParts } from "../../lib/siteParts";
import { BriefcaseBusiness, Globe2, HeartHandshake, UserPlus } from "lucide-react";

const services = [
  { icon: UserPlus, link: "/member/register" },
  { icon: HeartHandshake, link: "/matrimonial" },
  { icon: BriefcaseBusiness, link: "/business" },
  { icon: Globe2, link: "/overseas" },
];
export default function ServicesSection() {
  const t = usePageText("home"), { openPage } = useParts(); return <section className="home-section home-section--soft"><div className="home-shell"><div className="home-heading"><div><span className="home-eyebrow home-eyebrow--green">{t.services_eyebrow}</span><h2>{t.services_heading}</h2></div></div><div className="home-services">{services.map((card, i) => ({ ...card, ...t.services_cards[i] })).filter((card) => openPage(card.link)).map(({ icon: Icon, ...s }) => <Link to={s.link} key={s.link}><Icon size={25} /><div><h3>{s.title}</h3><p>{s.text}</p></div></Link>)}</div></div></section>; }
