import { AtSign, Facebook, Globe, Instagram, Linkedin, MessageCircle, Music2, Pin, Send, Twitter, Youtube } from "lucide-react";
import { useSocialLinks } from "../lib/siteContentStore";

const ICONS: Record<string, typeof Globe> = { Facebook, YouTube: Youtube, Instagram, "X / Twitter": Twitter, LinkedIn: Linkedin, TikTok: Music2, "WhatsApp Channel": MessageCircle, Telegram: Send, Threads: AtSign, Pinterest: Pin };
/** Every social media link saved in Admin, in the saved order. */
export function SocialIcons({ size, style }: { size: number; style: React.CSSProperties }) {
  return <>{useSocialLinks().map((link) => { const Icon = ICONS[link.site] || Globe, name = link.label || link.site; return <a key={link.url} href={link.url} target="_blank" rel="noreferrer me" aria-label={name} title={name} style={style}><Icon size={size} /></a>; })}</>;
}
