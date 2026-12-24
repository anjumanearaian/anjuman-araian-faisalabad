import { AtSign, Facebook, Globe, Instagram, Linkedin, MessageCircle, Music2, Pin, Send, Twitter, Youtube } from "lucide-react";
import { readBusinessSocial } from "../lib/businessSocial";
import { useSocialLinks } from "../lib/siteContentStore";

const ICONS: Record<string, typeof Globe> = { Facebook, YouTube: Youtube, Instagram, "X / Twitter": Twitter, LinkedIn: Linkedin, TikTok: Music2, "WhatsApp Channel": MessageCircle, Telegram: Send, Threads: AtSign, Pinterest: Pin };
/** A business's own social pages, when its package includes them. */
export function BusinessSocial({ text, name }: { text?: string; name: string }) {
  const links = readBusinessSocial(text);
  return links.length ? <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 2 }}>{links.map((l) => { const Icon = ICONS[l.site] || Globe; return <a key={l.url} href={l.url} target="_blank" rel="noreferrer nofollow" aria-label={`${name} on ${l.site}`} title={l.site} style={{ display: "inline-grid", placeItems: "center", width: 36, height: 36, color: "#1a4d2e" }}><Icon size={18} /></a>; })}</span> : null;
}
/** Every social media link saved in Admin, in the saved order. */
export function SocialIcons({ size, style }: { size: number; style: React.CSSProperties }) {
  return <>{useSocialLinks().map((link) => { const Icon = ICONS[link.site] || Globe, name = link.label || link.site; return <a key={link.url} href={link.url} target="_blank" rel="noreferrer me" aria-label={name} title={name} style={style}><Icon size={size} /></a>; })}</>;
}
