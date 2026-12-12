import { useEffect, useState, useSyncExternalStore } from "react";
import { fetchSiteSettings, getSiteSettings, subscribeSiteSettings } from "./settingsStore";

// Open forms refresh after an admin edits settings on another device or tab.
export function useSiteSettings() {
  const settings = useSyncExternalStore(subscribeSiteSettings, getSiteSettings, getSiteSettings);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let refreshing = false;
    let lastCheck = 0;
    setStatus("loading");
    const refresh = async () => {
      if (refreshing) return;
      refreshing = true;
      lastCheck = Date.now();
      try {
        await fetchSiteSettings({ throwOnError: true });
        if (active) setStatus("ready");
      } catch {
        if (active) setStatus("error");
      } finally { refreshing = false; }
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastCheck >= 30_000) void refresh();
    };
    void refresh();
    const timer = window.setInterval(refreshWhenVisible, 5 * 60_000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [retry]);

  return { settings, status, refresh: () => setRetry((value) => value + 1) };
}
