// GOV-03/14: every business logo on the website is shown by this one component, so all of them follow the same standard.
import { useEffect, useState } from "react";
import { fitLogo, logoPadding, type LogoFit } from "../lib/logoFit";

export function useLogo(src?: string | null) {
  const [fit, setFit] = useState<{ src: string; fit: LogoFit | null } | null>(null);
  useEffect(() => { if (!src) return; let live = true; fitLogo(src).then((f) => { if (live) setFit({ src, fit: f }); }); return () => { live = false; }; }, [src]);
  return src && fit?.src === src ? fit.fit : null;
}
type Props = { name: string; logo?: string | null; icon?: string | null; /** Height of the frame. */ size: number; /** Widest a wide logo may get. */ max?: number; /** "strip" shows the full logo; "small" prefers the round icon. */ use?: "small" | "strip"; border?: string; label?: boolean };
export function BusinessLogo({ name, logo, icon, size, max, use = "small", border = "1px solid #dfe6e1", label = true }: Props) {
  const src = use === "strip" ? logo || icon : icon || logo, fit = useLogo(src), shape = fit?.shape || "square", wide = shape === "wide";
  const width = wide ? Math.min(max || size * 2, size * 2) : size, height = wide ? Math.min(size, Math.round(width / 1.7)) : size;
  return <span data-logo-shape={fit ? shape : undefined} style={{ display: "inline-grid", placeItems: "center", flex: "none", width, height, boxSizing: "border-box", borderRadius: shape === "round" ? "50%" : Math.max(6, Math.round(size * 0.13)), border, background: fit?.plate || "#fff", overflow: "hidden" }}>
    {src ? <img src={fit?.url || src} alt={label ? `${name} logo` : ""} style={{ display: "block", width: "100%", height: "100%", minWidth: 0, minHeight: 0, boxSizing: "border-box", objectFit: "contain", padding: `${Math.round(height * logoPadding(shape))}px ${Math.round(height * logoPadding(shape))}px` }} />
      : <span aria-hidden style={{ color: "#1a4d2e", fontFamily: "'Playfair Display', serif", fontWeight: 700, fontSize: size * 0.4, lineHeight: 1 }}>{name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>}
  </span>;
}

/** Shown under the upload boxes: how the logo will look, and what to improve. */
export function LogoCheck({ name, logo, icon }: { name: string; logo?: string; icon?: string }) {
  const a = useLogo(logo), b = useLogo(icon), notes: string[] = [];
  if (!logo && !icon) return <p style={{ gridColumn: "1 / -1", margin: 0, fontSize: 14, lineHeight: 1.6, color: "#45544b" }}>Any shape of logo works. The website cuts empty margins and chooses a wide or a round frame by itself. The round icon is the small mark without the long name; it is optional.</p>;
  if (a?.empty || b?.empty) notes.push("This picture looks empty. Choose another file.");
  if (a && !a.empty && a.pixels < 250) notes.push(`The logo is only ${a.pixels} pixels wide and may look unclear. Upload a bigger one, 500 pixels or more.`);
  if (a?.shape === "wide" && !icon) notes.push("This is a wide logo, so its name is small in small places. Add a round icon to fix that.");
  if (b?.shape === "wide") notes.push("The icon is wide. Use only the mark, without the long name.");
  return <div style={{ gridColumn: "1 / -1", display: "grid", gap: 10, fontSize: 14, lineHeight: 1.6, color: "#33413a" }}><strong style={{ color: "#1a4d2e" }}>How it will look</strong>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "end" }}><span style={{ display: "grid", gap: 6, justifyItems: "start" }}><BusinessLogo name={name || "Logo"} logo={logo} icon={icon} size={84} max={160} use="strip" />Sponsors</span><span style={{ display: "grid", gap: 6, justifyItems: "start" }}><BusinessLogo name={name || "Logo"} logo={logo} icon={icon} size={64} />Directory and card</span></div>
    {notes.map((n) => <p key={n} role="status" style={{ margin: 0, padding: "8px 12px", borderRadius: 8, background: "#fff6e0", color: "#5c4310" }}>{n}</p>)}</div>;
}
