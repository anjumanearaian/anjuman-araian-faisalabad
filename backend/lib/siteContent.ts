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
