// GOV-02/03/14: one record for the wording of the public website and the Anjuman's offices.
// This file holds the rules only, so the website, the admin screen and the server all read content the same way.
import { CONTENT_PAGES } from "./siteContentDefaults";

export type ContentItem = Record<string, string>;
export type ContentValue = string | string[] | ContentItem[];
export type ContentValues = Record<string, ContentValue>;
export interface ContentField {
  key: string;
  label: string;
  type: "text" | "long" | "list" | "items" | "image";
  value: ContentValue;
  item?: Array<{ key: string; label: string; type: string }>;
  help?: string;
  required?: boolean;
  /** The cards link to fixed pages, so their number does not change. */
  fixed?: boolean;
}
export interface ContentPage { id: string; title: string; path: string; group: string; note?: string; fields: ContentField[] }

export const OFFICE_TYPES = ["Secretariat", "Central office", "District office", "Regional office", "Foreign office", "Other office"] as const;
export interface Office {
  id: string; type: string; name: string; address: string; city: string; country: string;
  phone: string; whatsapp: string; email: string; hours: string; mapUrl: string; active: boolean; inFooter: boolean;
}

export const SOCIAL_SITES = ["Facebook", "YouTube", "Instagram", "X / Twitter", "LinkedIn", "TikTok", "WhatsApp Channel", "Telegram", "Threads", "Pinterest", "Other"] as const;
export interface SocialLink { site: string; label: string; url: string }
export interface Interview { id: string; name: string; post: string; title: string; url: string; date: string; summary: string; active: boolean }
/** Records kept beside the page wording. Each has its own screen in Site Settings. */
export const CONTENT_LISTS = ["offices", "social", "interviews"] as const;

export { CONTENT_PAGES };
export const contentPage = (id: string) => CONTENT_PAGES.find((page) => page.id === id);

const LIMIT = { text: 300, long: 12000, list: 80 };
const clean = (value: unknown) => String(value ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim();
export const safeImage = (url: string) => /^(https:\/\/|\/api\/files\/|\/uploads\/)\S+$/i.test(url);
export const safeLink = (url: string) => /^https:\/\/\S+$/i.test(url);

export class ContentError extends Error {}
const text = (value: unknown, long: boolean, label: string) => {
  if (value !== undefined && value !== null && typeof value !== "string") throw new ContentError(`${label} must be text.`);
  const out = clean(value), max = long ? LIMIT.long : LIMIT.text;
  if (out.length > max) throw new ContentError(`${label} is too long. The limit is ${max} letters.`);
  return out;
};

/** Checks a saved page. Unknown fields are refused, so a typing error in a request can not be stored. */
export function checkPage(id: string, input: unknown): ContentValues {
  const page = contentPage(id);
  if (!page) throw new ContentError("This page can not be edited here.");
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ContentError("No page text was received.");
  const raw = input as Record<string, unknown>, out: ContentValues = {};
  const extra = Object.keys(raw).find((key) => !page.fields.some((field) => field.key === key));
  if (extra) throw new ContentError("The page has a field that is not known. Refresh and try again.");
  for (const field of page.fields) {
    const value = raw[field.key];
    if (value === undefined) throw new ContentError(`${field.label} is missing. Refresh and try again.`);
    if (field.type === "list" || field.type === "items") {
      if (!Array.isArray(value)) throw new ContentError(`${field.label} must be a list.`);
      if (value.length > LIMIT.list) throw new ContentError(`${field.label} can have ${LIMIT.list} entries at most.`);
      if (field.type === "list") { out[field.key] = value.map((v) => text(v, false, field.label)).filter(Boolean); continue; }
      const rows = value.map((row) => {
        if (!row || typeof row !== "object") throw new ContentError(`${field.label} has an entry that can not be read.`);
        return Object.fromEntries(field.item!.map((part) => [part.key, text((row as any)[part.key], part.type === "long", part.label)]));
      });
      if (field.fixed && rows.length !== (field.value as ContentItem[]).length) throw new ContentError(`${field.label}: the number of cards can not change.`);
      out[field.key] = field.fixed ? rows : rows.filter((row) => Object.values(row).some(Boolean));
      continue;
    }
    const line = text(value, field.type === "long", field.label);
    if (field.required && !line) throw new ContentError(`${field.label} can not be empty.`);
    if (field.type === "image" && line && !safeImage(line)) throw new ContentError(`${field.label}: upload a picture.`);
    out[field.key] = line;
  }
  return out;
}

/** Saved wording over the first wording. A field added later shows its first wording until it is edited. */
export function readPage(id: string, saved?: unknown): Record<string, any> {
  const page = contentPage(id);
  const out: Record<string, any> = Object.fromEntries((page?.fields || []).map((field) => [field.key, field.value]));
  if (!saved || typeof saved !== "object") return out;
  for (const field of page?.fields || []) {
    const value = (saved as any)[field.key];
    const list = field.type === "list" || field.type === "items";
    if (list ? Array.isArray(value) : typeof value === "string") out[field.key] = value;
  }
  return out;
}

export const paragraphs = (value: string) => String(value || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

export function checkOffices(input: unknown): Office[] {
  if (!Array.isArray(input) || !input.length) throw new ContentError("Keep at least one office.");
  if (input.length > 100) throw new ContentError("100 offices at most.");
  const ids = new Set<string>();
  const list = input.map((row: any, i): Office => {
    const at = `Office ${i + 1}`;
    if (!row || typeof row !== "object") throw new ContentError(`${at} can not be read.`);
    const office: Office = {
      id: text(row.id, false, "Office"), type: text(row.type, false, "Type"), name: text(row.name, false, `${at} name`),
      address: text(row.address, true, `${at} address`), city: text(row.city, false, "City"), country: text(row.country, false, "Country"),
      phone: text(row.phone, false, "Phone"), whatsapp: text(row.whatsapp, false, "WhatsApp"), email: text(row.email, false, "Email"),
      hours: text(row.hours, true, "Office hours"), mapUrl: text(row.mapUrl, true, "Map link"), active: row.active !== false, inFooter: row.inFooter === true,
    };
    if (!/^[\w-]{1,60}$/.test(office.id) || ids.has(office.id)) throw new ContentError(`${at} can not be read. Refresh and try again.`);
    ids.add(office.id);
    if (!(OFFICE_TYPES as readonly string[]).includes(office.type)) throw new ContentError(`${at}: choose the type of office.`);
    if (!office.name) throw new ContentError(`${at}: write the office name.`);
    if (!office.address) throw new ContentError(`${office.name}: write the address.`);
    if (office.address.length > 500) throw new ContentError(`${office.name}: the address is too long.`);
    if (office.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(office.email)) throw new ContentError(`${office.name}: the email is not correct.`);
    for (const [name, value] of [["phone", office.phone], ["WhatsApp number", office.whatsapp]]) if (value && !/^\+?[\d\s()-]{7,25}$/.test(value)) throw new ContentError(`${office.name}: the ${name} is not correct.`);
    if (office.mapUrl && !safeLink(office.mapUrl)) throw new ContentError(`${office.name}: the map link must start with https://`);
    return office;
  });
  const footer = list.filter((office) => office.inFooter);
  if (footer.length !== 1 || !footer[0].active) throw new ContentError("Choose one office that is shown on the website for the footer.");
  return list;
}

/** Before the offices are first saved, the one address in Site Settings is the office. */
export function readOffices(saved: unknown, settings: { address?: string; contactPhone?: string; contactEmail?: string }): Office[] {
  if (Array.isArray(saved) && saved.length) return saved as Office[];
  return [{ id: "secretariat", type: "Secretariat", name: "Central Secretariat", address: settings.address || "", city: "Faisalabad", country: "Pakistan",
    phone: settings.contactPhone || "", whatsapp: "", email: settings.contactEmail || "", hours: "", mapUrl: "", active: true, inFooter: true }];
}
export const footerOffice = (offices: Office[]) => offices.find((office) => office.active && office.inFooter) || offices.find((office) => office.active);

export function checkSocial(input: unknown): SocialLink[] {
  if (!Array.isArray(input) || input.length > 20) throw new ContentError("20 social media links at most.");
  const seen = new Set<string>();
  return input.map((row: any, i) => {
    const link = { site: text(row?.site, false, "Social media"), label: text(row?.label, false, "Name"), url: text(row?.url, false, "Link") }, name = link.label || link.site || `Link ${i + 1}`;
    if (!(SOCIAL_SITES as readonly string[]).includes(link.site)) throw new ContentError(`Link ${i + 1}: choose the social media.`);
    if (link.site === "Other" && !link.label) throw new ContentError(`Link ${i + 1}: write its name.`);
    let url: URL;
    try { url = new URL(link.url); } catch { throw new ContentError(`${name}: paste the full link, starting with https://`); }
    if (url.protocol !== "https:") throw new ContentError(`${name}: paste the full link, starting with https://`);
    if (!url.pathname.replace(/\//g, "") && link.site !== "Other") throw new ContentError(`${name}: this opens the front page of ${link.site}. Paste the link of the Anjuman's own page.`);
    if (seen.has(url.href)) throw new ContentError(`${name}: this link is already in the list.`);
    seen.add(url.href);
    return link;
  });
}
/** Before the list is first saved, the four links in the older settings are used if they open a page of their own. */
export function readSocial(saved: unknown, settings: { facebookUrl?: string; twitterUrl?: string; instagramUrl?: string; linkedinUrl?: string }): SocialLink[] {
  if (Array.isArray(saved)) return saved as SocialLink[];
  const own = (url?: string) => { try { const u = new URL(String(url || "")); return u.protocol === "https:" && Boolean(u.pathname.replace(/\//g, "")); } catch { return false; } };
  return ([["Facebook", settings.facebookUrl], ["X / Twitter", settings.twitterUrl], ["Instagram", settings.instagramUrl], ["LinkedIn", settings.linkedinUrl]] as const).filter(([, url]) => own(url)).map(([site, url]) => ({ site, label: "", url: url! }));
}

/** YouTube video number from any normal YouTube link, or "" when it is not a video. */
export function youtubeId(value: string): string {
  try {
    const u = new URL(value), host = u.hostname.replace(/^(www|m)\./, "");
    const id = host === "youtu.be" ? u.pathname.slice(1).split("/")[0] : host === "youtube.com" ? u.searchParams.get("v") || u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/)?.[1] || "" : "";
    return /^[\w-]{6,20}$/.test(id) ? id : "";
  } catch { return ""; }
}
export function checkInterviews(input: unknown): Interview[] {
  if (!Array.isArray(input) || input.length > 300) throw new ContentError("300 interviews at most.");
  const ids = new Set<string>();
  return input.map((row: any, i) => {
    const v: Interview = { id: text(row?.id, false, "Interview"), name: text(row?.name, false, "Name"), post: text(row?.post, false, "Post"), title: text(row?.title, false, "Title"), url: text(row?.url, false, "Video link"), date: text(row?.date, false, "Date"), summary: text(row?.summary, true, "Summary"), active: row?.active !== false };
    const at = v.name || `Interview ${i + 1}`;
    if (!/^[\w-]{1,60}$/.test(v.id) || ids.has(v.id)) throw new ContentError(`${at} can not be read. Refresh and try again.`);
    ids.add(v.id);
    if (!v.name) throw new ContentError(`Interview ${i + 1}: write the person's name.`);
    if (!youtubeId(v.url)) throw new ContentError(`${at}: paste the link of one YouTube video.`);
    if (v.date && !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) throw new ContentError(`${at}: choose the date.`);
    if (v.summary.length > 1500) throw new ContentError(`${at}: the summary is too long.`);
    return v;
  });
}
