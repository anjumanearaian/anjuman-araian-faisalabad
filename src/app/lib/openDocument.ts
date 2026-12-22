// GOV-09: send the session token only to known, same-origin document routes.
export function isStoredDocument(url: string) {
  return /^\/api\/(?:files|matrimonial\/private-file)\/[a-f\d-]+$/i.test(url);
}

export async function openDocument(url: string) {
  if (!isStoredDocument(url)) {
    if (/^(https?:\/\/|\/uploads\/|data:image\/)/i.test(url)) window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  const tab = window.open("about:blank", "_blank");
  if (!tab) return window.alert("Allow pop-ups to open this document.");
  tab.opener = null;
  tab.document.body.textContent = "Loading document…";
  try {
    const token = location.pathname.startsWith("/admin")
      ? sessionStorage.getItem("araian_admin_token") : localStorage.getItem("araian_member_token");
    if (!token) throw new Error();
    const response = await fetch(url, { headers: { Authorization: "Bearer " + token }, cache: "no-store", redirect: "error" });
    if (!response.ok) throw new Error();
    const blob = await response.blob();
    if (!/^(application\/pdf|image\/(jpeg|png|webp|gif))$/i.test(blob.type)) throw new Error();
    const objectUrl = URL.createObjectURL(blob);
    tab.location.replace(objectUrl);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch {
    if (!tab.closed) tab.document.body.textContent = "This document is unavailable or access has expired.";
  }
}

/** Loads a document for side-by-side viewing. Private files need the session token; the caller revokes the URL. */
export async function loadDocumentPreview(url: string): Promise<{ src: string; image: boolean }> {
  if (!isStoredDocument(url)) return { src: url, image: !/\.pdf($|\?)/i.test(url) };
  const token = location.pathname.startsWith("/admin") ? sessionStorage.getItem("araian_admin_token") : localStorage.getItem("araian_member_token");
  const response = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {}, cache: "no-store", redirect: "error" });
  if (!response.ok) throw new Error("This document is unavailable.");
  const blob = await response.blob();
  const image = /^image\/(jpeg|png|webp|gif)$/i.test(blob.type);
  return { src: image ? URL.createObjectURL(blob) : "", image };
}
