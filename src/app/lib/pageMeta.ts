// GOV-14: search and share details of one record page (a business or a coupon). Undone when the page closes.
export function setPageMeta(m: { title: string; description: string; path: string; image?: string | null; index?: boolean; data?: object }) {
  const url = "https://anjumanearaian.org" + m.path, robots = m.index === false ? "noindex, follow" : "index, follow", tag = (key: "name" | "property", name: string, content: string) => { let el = document.head.querySelector(`meta[${key}="${name}"]`); if (!el) { el = document.createElement("meta"); el.setAttribute(key, name); document.head.appendChild(el); } el.setAttribute("content", content); };
  document.title = `${m.title} | Anjuman-e-Araian Faisalabad`;
  for (const n of ["robots", "googlebot"]) tag("name", n, robots);
  tag("name", "description", m.description);
  for (const [n, v] of [["title", m.title], ["description", m.description], ["url", url], ["image", m.image ? new URL(m.image, "https://anjumanearaian.org").href : "https://anjumanearaian.org/og/anjuman-share.png"]]) { tag("property", "og:" + n, v); if (n !== "url") tag("name", "twitter:" + n, v); }
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]'); if (!link) { link = document.createElement("link"); link.rel = "canonical"; document.head.appendChild(link); } link.href = url;
  document.getElementById("araian-route-jsonld")?.remove();
  if (!m.data) return () => {};
  const script = document.createElement("script"); script.type = "application/ld+json"; script.id = "record-jsonld"; script.text = JSON.stringify({ "@context": "https://schema.org", ...m.data }); document.head.appendChild(script);
  return () => script.remove();
}
