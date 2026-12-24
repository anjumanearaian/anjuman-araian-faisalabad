// GOV-14: one short code for everything people share: a post, an event, a photo album, an interview or a business.
// The code is worked out from the record itself, so nothing is stored and printed codes keep working.
export const SHORT_CODE = /^[0-9a-f]{8}$/;
const spread = (value: string) => { let h = 0x811c9dc5; for (const byte of new TextEncoder().encode(value)) h = Math.imul(h ^ byte, 0x01000193) >>> 0; return h.toString(16).padStart(8, "0"); };
export const shortCode = (id: string) => (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id) ? id.slice(0, 8).toLowerCase() : spread(id));
export const albumCode = (key: string) => spread("album:" + key);
export const interviewCode = (id: string) => spread("interview:" + id);
/** How people read and type it: 1A2B-3C4D. */
export const codeText = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`.toUpperCase();
export const cleanCode = (value: unknown) => String(value || "").toLowerCase().replace(/[^0-9a-z]/g, "");
const latin = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
/** Photos with the same title and date are one album. A title in Urdu keeps its own words, so two albums of one day stay apart. */
export const albumKey = (item: { title: string; date: string }) => `${latin(String(item.title || "")) || String(item.title || "").trim().toLowerCase() || "untitled"}__${String(item.date || "").slice(0, 10)}`;
export const postSlug = (title: string) => title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").trim().replace(/\s+/g, "-").replace(/-+/g, "-") || "update";
