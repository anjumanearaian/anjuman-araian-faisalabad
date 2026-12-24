// GOV-09: tells the server that a public page was opened. No name, number or cookie is sent. The browser only remembers
// the date, so that one person is counted once a day.
let entered = false, last = "";
export function countVisit(path: string) {
  try {
    if (path === last || path.startsWith("/admin") || sessionStorage.getItem("araian_admin_token") || navigator.webdriver) return;
    last = path;
    const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
    let newToday = false;
    try { newToday = localStorage.getItem("araian_visit_day") !== today; localStorage.setItem("araian_visit_day", today); } catch { /* Storage is off: count the page only. */ }
    let entry = !entered;
    try { entry = entry && !sessionStorage.getItem("araian_visit"); sessionStorage.setItem("araian_visit", "1"); } catch { /* As above. */ }
    entered = true;
    void fetch("/api/visits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, newToday, entry, referrer: entry ? document.referrer.slice(0, 600) : "" }), keepalive: true }).catch(() => {});
  } catch { /* Counting never disturbs the page. */ }
}
