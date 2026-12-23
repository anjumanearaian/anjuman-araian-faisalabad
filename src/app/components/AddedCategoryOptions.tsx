import { useSyncExternalStore } from "react";
import { isAddedCategory } from "../lib/membershipCategory";
import { fetchSiteSettings, getSiteSettings, subscribeSiteSettings } from "../lib/settingsStore";
let asked = false;
/** Options for the categories the office added, placed after the fixed ones in every category list (GOV-03/14). */
export function AddedCategoryOptions() {
  const settings = useSyncExternalStore(subscribeSiteSettings, getSiteSettings, getSiteSettings);
  if (!asked) { asked = true; void fetchSiteSettings(); }
  return <>{(settings.membershipTiers || []).filter((t) => isAddedCategory(t.type) && t.active !== false).map((t) => <option key={t.type} value={t.type}>{t.name}</option>)}</>;
}
