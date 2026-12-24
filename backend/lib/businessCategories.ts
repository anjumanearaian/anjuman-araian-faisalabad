// GOV-02/05/09: business categories have one list, changed in Admin, Business Directory. The newest saved entry in
// GovernanceAuditLog is the record, so earlier lists and the name of the person who changed them stay on file.
export const DEFAULT_CATEGORIES = ["Agriculture and Farming", "Livestock, Dairy and Poultry", "Food and Restaurants", "Retail and Wholesale", "Textiles and Clothing", "Industrial Manufacturing & Chemicals", "Real Estate and Construction", "Furniture and Home", "Electronics and Mobile", "Automotive and Transport", "Logistics and Transport", "Technology and Software", "Healthcare and Medical", "Education and Training", "Banking, Finance and Insurance", "Professional Services", "Media, Printing and Advertising", "Travel and Tourism", "Events and Wedding Services", "Beauty and Personal Care", "Jewellery", "Energy and Solar"];
export const CATEGORY_MODULE = "business_categories";
export const isOther = (v: unknown) => /^(other|others)$/i.test(String(v ?? "").trim());
const tidy = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
export type CategoryRow = { was: string | null; name: string };
/** Checks a new list. The same name on two rows joins them. Returns the list, and which businesses must move. */
export function planCategories(rows: unknown, current: string[]): { list: string[]; moves: Array<[string, string]>; error?: string } {
  const none = { list: [] as string[], moves: [] as Array<[string, string]> };
  if (!Array.isArray(rows) || !rows.length || rows.length > 80) return { ...none, error: "Keep between 1 and 80 categories." };
  const list: string[] = [], moves: Array<[string, string]> = [];
  for (const r of rows) {
    const name = tidy(r?.name), was = r?.was == null ? null : String(r.was);
    if (name.length < 2 || name.length > 60 || /[<>]/.test(name)) return { ...none, error: `Write each category with 2 to 60 letters${name ? ` (“${name.slice(0, 30)}”)` : ""}.` };
    if (isOther(name) && !(was !== null && isOther(was))) return { ...none, error: "“Other” is already offered on the form. Write the real category." };
    if (was !== null && !current.includes(was)) return { ...none, error: "The list changed. Refresh and try again." };
    const kept = list.find((x) => x.toLowerCase() === name.toLowerCase()) || name;
    if (!list.includes(kept) && !isOther(kept)) list.push(kept);
    if (was !== null && was !== kept) moves.push([was, kept]);
  }
  return { list, moves };
}
export async function savedCategories(db: any): Promise<{ list: string[]; version: string | null }> {
  const [row] = await db.$queryRaw`SELECT id, "afterData" FROM "GovernanceAuditLog" WHERE module = ${CATEGORY_MODULE} ORDER BY "createdAt" DESC, id DESC LIMIT 1`;
  const list = row?.afterData?.list;
  return { list: Array.isArray(list) && list.length ? list.map(String) : DEFAULT_CATEGORIES, version: row?.id ?? null };
}
