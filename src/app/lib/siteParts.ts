// GOV-02/14: which parts of the website are open. The answer comes with the site settings.
import { useSyncExternalStore } from "react";
import { partOfPage, partOpen, readParts, SITE_PARTS, type PartKey, type Parts } from "../../../backend/lib/sitePartList";
import { apiClient } from "./apiClient";
import { fetchSiteSettings, getSiteSettings, subscribeSiteSettings } from "./settingsStore";

export function useParts() {
  const saved = useSyncExternalStore(subscribeSiteSettings, () => getSiteSettings().parts), parts = readParts(saved);
  const open = (key: PartKey) => partOpen(parts, key);
  return { /** The server has answered. */ known: Boolean(saved), parts, open, openPage: (path: string) => { const key = partOfPage(path); return !key || open(key); } };
}
export const partInfo = (key: PartKey) => SITE_PARTS.find((p) => p.key === key)!;
export async function setPart(key: PartKey, open: boolean) { const done = await apiClient<{ parts: Parts }>("/site-parts", { method: "PUT", body: JSON.stringify({ key, open }) }); await fetchSiteSettings(); return done.parts; }
