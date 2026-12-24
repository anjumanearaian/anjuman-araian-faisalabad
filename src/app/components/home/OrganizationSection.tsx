import { usePageText } from "../../lib/siteContentStore";
import { Link } from "react-router";
import { ArrowRight, BookOpen, HandHeart, Landmark } from "lucide-react";

export default function OrganizationSection() {
  const t = usePageText("home");
  const cards = [
    { icon: Landmark, ...t.about_cards[0], link: "/history" },
    { icon: BookOpen, ...t.about_cards[1], link: "/constitution" },
    { icon: HandHeart, ...t.about_cards[2], link: "/vision-mission" },
  ];
  return <section className="home-section"><div className="home-shell"><div className="home-heading"><div><span className="home-eyebrow home-eyebrow--green">{t.about_eyebrow}</span><h2>{t.about_heading}</h2></div></div><div className="home-info-grid">{cards.map(({ icon: Icon, ...card }) => <Link to={card.link} key={card.link}><Icon size={26} /><h3>{card.title}</h3><p>{card.text}</p><span>Learn more <ArrowRight size={15} /></span></Link>)}</div></div></section>;
}
