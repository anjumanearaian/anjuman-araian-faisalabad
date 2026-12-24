// GOV-09: visit counts for the office. Only daily totals are kept. No name, internet address, cookie or personal history.
const PAGES = ["about", "history", "vision-mission", "constitution", "leadership-messages", "founders", "ex-presidents", "members", "cabinet", "advisory-board", "updates", "media", "interviews", "overseas", "contact", "business", "bazaar", "item", "offer", "coupon", "services", "matrimonial", "rishtas", "rishta", "member", "developer", "privacy-policy", "terms", "cookie-policy", "payment-refund-policy", "disclaimer"];
/** Known public pages only, with ids and names removed, so private addresses are never written and the table stays small. */
export function visitPage(path: unknown): string | null {
  const parts = String(path || "").split(/[?#]/)[0].split("/").filter(Boolean);
  if (!parts.length) return "/";
  if (parts[0] === "p") return null;
  if (!PAGES.includes(parts[0])) return null;
  if (parts[0] === "member") return parts[1] === "register" || parts[1] === "login" ? `/member/${parts[1]}` : null;
  if (parts[0] === "business" && parts[1] === "submit") return "/business/submit";
  if (parts[0] === "business" && parts[1]) return "/business (one business)";
  if (parts[0] === "item") return "/item (one item)";
  if (parts[0] === "offer") return "/offer (one coupon)";
  if (parts[0] === "coupon") return "/coupon (one number)";
  if (parts[0] === "updates" && parts[1]) return "/updates (one post)";
  if (parts[0] === "rishta") return "/rishta (one profile)";
  return "/" + parts[0];
}
export function visitSource(referrer: unknown): string {
  if (!referrer) return "Direct or app";
  let host = "";
  try { host = new URL(String(referrer)).hostname.replace(/^www\./, ""); } catch { return "Other website"; }
  if (/(^|\.)anjumanearaian\.org$/.test(host)) return "Direct or app";
  const match = ([[/(^|\.)google\./, "Google"], [/bing\.com$/, "Bing"], [/(facebook\.com|fb\.com|fb\.me)$/, "Facebook"], [/(youtube\.com|youtu\.be)$/, "YouTube"], [/instagram\.com$/, "Instagram"], [/(whatsapp\.com|wa\.me)$/, "WhatsApp"], [/(twitter\.com|x\.com|^t\.co)$/, "X / Twitter"], [/(linkedin\.com|lnkd\.in)$/, "LinkedIn"], [/tiktok\.com$/, "TikTok"], [/(chatgpt\.com|claude\.ai|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com)$/, "AI assistants"]] as Array<[RegExp, string]>);
  if (host === "gemini.google.com") return "AI assistants";
  return match.find(([test]) => test.test(host))?.[1] || "Other website";
}
export const visitDevice = (agent: string) => (/iPad|Tablet/i.test(agent) || (/Android/i.test(agent) && !/Mobile/i.test(agent)) ? "Tablet" : /Mobi|iPhone|Android/i.test(agent) ? "Phone" : "Computer");
export const isBot = (agent: string) => !agent || /bot|crawl|spider|slurp|preview|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch|facebookexternalhit|whatsapp\//i.test(agent);
export const visitCountry = (header: unknown) => (/^[A-Z]{2}$/.test(String(header || "")) ? String(header) : "Unknown");
