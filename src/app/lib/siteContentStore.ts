// GOV-02/14: the wording and offices saved in Admin, read once and shared by every public page.
import { useSyncExternalStore } from "react";
import { footerOffice, readOffices, readPage, type Office } from "../../../backend/lib/siteContent";
import { apiClient } from "./apiClient";
import { getSiteSettings, subscribeSiteSettings } from "./settingsStore";

type Saved = { pages: Record<string, unknown>; offices: Office[] | null };
const KEY = "araian_site_content";
const remembered = (): Saved | null => { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && typeof v.pages === "object" ? v : null; } catch { return null; } };

let saved: Saved = remembered() || { pages: {}, offices: null };
let ready = Boolean(remembered());
let revision = 0;
const listeners = new Set<() => void>();
const publish = () => { revision++; listeners.forEach((fn) => fn()); };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
// Phone, email and social links come from Site Settings; the same pages follow them.
subscribeSiteSettings(publish);

export async function loadSiteContent() {
  try {
    const next = await apiClient<Saved>("/site-content", { cache: "no-store" });
    if (next && typeof next.pages === "object") {
      saved = next;
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Storage can be full or off. */ }
    }
  } catch { /* The last known wording stays on the page. */ }
  ready = true;
  publish();
}

const useRevision = () => useSyncExternalStore(subscribe, () => revision);
export function usePageText(id: string) { useRevision(); return readPage(id, saved.pages[id]); }
export function useOffices(): Office[] { useRevision(); return readOffices(saved.offices, getSiteSettings()).filter((office) => office.active); }
export function useFooterOffice() { return footerOffice(useOffices()); }
/** False only on a first visit, until the saved wording arrives, so old wording never flashes. */
export function useContentReady() { useRevision(); return ready; }
/** A bare "https://twitter.com" is not the Anjuman's page, so it is not shown as a link. */
export const socialLink = (url?: string) => { try { const u = new URL(String(url || "")); return u.pathname.replace(/\//g, "") ? u.href : ""; } catch { return ""; } };
