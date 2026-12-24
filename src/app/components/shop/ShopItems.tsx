// GOV-03/14: the cards of things for sale, the same on the directory, a business page and an item page.
import { Link } from "react-router";
import { Armchair, BadgeCheck, BookOpen, BrickWall, Building2, Car, HeartPulse, Package, Scale, Shirt, Smartphone, Sprout, Tractor, UtensilsCrossed, Wrench } from "lucide-react";
import { priceText, sectionName, type PublicItem } from "../../../../backend/lib/shopTypes";
import "../../../styles/shop.css";

export const SECTION_ICONS: Record<string, typeof Car> = { vehicles: Car, clothing: Shirt, home: Armchair, building: BrickWall, property: Building2, electronics: Smartphone, machinery: Tractor, farming: Sprout, food: UtensilsCrossed, health: HeartPulse, books: BookOpen, legal: Scale, services: Wrench, other: Package };
export function ItemCards({ list, seller = true }: { list: PublicItem[]; seller?: boolean }) {
  return <ul className="shop-grid">{list.map((x) => { const Icon = SECTION_ICONS[x.section] || Package; return <li key={x.id}><Link to={`/item/${x.slug}`} className="shop-card">
    <span className="shop-card__photo">{x.photos[0] ? <img src={x.photos[0]} alt="" loading="lazy" /> : <Icon size={46} aria-hidden />}{x.condition === "used" && <span className="shop-card__tag">Used</span>}{x.photos.length > 1 && <span className="shop-card__count">{x.photos.length} photos</span>}</span>
    <span className="shop-card__text"><strong className="shop-card__price">{priceText(x)}{x.price && x.priceNote ? <small dir="auto"> {x.priceNote}</small> : null}</strong><span className="shop-card__title" dir="auto">{x.title}</span><span className="shop-card__muted">{seller ? <><span dir="auto">{x.business.name}</span>, {x.business.city}{x.business.member && <span className="shop-member"><BadgeCheck size={15} aria-hidden /> Anjuman member</span>}</> : sectionName(x.section)}</span></span>
  </Link></li>; })}</ul>;
}
