// GOV-02/14: the doors to the business parts. A part that the office closes loses its button here at once (Admin, Settings, Open and close).
import { Link } from "react-router";
import { Building2, ShoppingBag, TicketPercent } from "lucide-react";
import { useParts } from "../lib/siteParts";

const DOORS = [
  { key: "business", to: "/business", text: "Go to Business directory", icon: Building2 },
  { key: "coupons", to: "/updates?section=offers", text: "Go to Discount coupons", icon: TicketPercent },
  { key: "bazaar", to: "/bazaar", text: "Go to Araian Bazaar", icon: ShoppingBag },
] as const;
export function BusinessLinks({ skip }: { skip?: "business" }) {
  const { open } = useParts(), list = DOORS.filter((d) => d.key !== skip && open(d.key));
  return list.length ? <nav aria-label="Business pages" style={{ display: "flex", flexWrap: "wrap", gap: 10, margin: "0 0 26px" }}>{list.map(({ key, to, text, icon: Icon }) => <Link key={key} to={to} style={{ display: "inline-flex", alignItems: "center", gap: 9, minHeight: 48, boxSizing: "border-box", padding: "10px 18px", border: "1px solid #1a4d2e", borderRadius: 9, background: "white", color: "#1a4d2e", fontSize: 16, fontWeight: 700, textDecoration: "none" }}><Icon size={19} aria-hidden="true"/>{text}</Link>)}</nav> : null;
}
