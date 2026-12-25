import { CSSProperties, useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";

function isPrivateMatrimonialFile(src?: string | null) {
  return Boolean(src && src.startsWith("/api/matrimonial/private-file/"));
}

function requestUrl(src: string) {
  const endpoint = src.replace(/^\/api/, "");
  const path = endpoint.split("?")[0];
  const query = endpoint.includes("?") ? endpoint.slice(endpoint.indexOf("?") + 1) : "";
  const encoded = path.replace(/^\/+/, "").split("/").filter(Boolean).map(encodeURIComponent).join("__");
  return `/api/__proxy__${encoded}${query ? `?${query}` : ""}`;
}

function authToken() {
  if (typeof window === "undefined") return null;
  const isAdminPage = window.location.pathname.startsWith("/admin");
  const admin = sessionStorage.getItem("araian_admin_token");
  const member = localStorage.getItem("araian_member_token");
  return isAdminPage ? (admin || member) : (member || admin);
}

/** The private photo itself, for a PDF that the family makes from its own file. */
export async function privateImageBlob(src: string) {
  const token = authToken(); if (!isPrivateMatrimonialFile(src) || !token) throw new Error("Photo not available");
  const r = await fetch(requestUrl(src), { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  const blob = r.ok ? await r.blob() : null; if (!blob?.type.startsWith("image/")) throw new Error("Photo not available"); return blob;
}

/** Loads a private photo with the sign-in of this person. */
export function usePrivateImage(src?: string | null) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false), [pdf, setPdf] = useState(false);
  const privateFile = isPrivateMatrimonialFile(src);

  useEffect(() => {
    setFailed(false);
    setObjectUrl(null);
    if (!src || !privateFile) return;
    const controller = new AbortController();
    let createdUrl: string | null = null;
    (async () => {
      try {
        const token = authToken();
        if (!token) throw new Error("Authentication required");
        const response = await fetch(requestUrl(src), {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Private image access denied");
        const blob = await response.blob();
        createdUrl = URL.createObjectURL(blob);
        setPdf(blob.type === "application/pdf");
        setObjectUrl(createdUrl);
      } catch (error: any) {
        if (error?.name !== "AbortError") setFailed(true);
      }
    })();
    return () => {
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src, privateFile]);

  return { url: privateFile ? objectUrl : src || null, failed, pdf, privateFile };
}

export function SecureMatrimonialImage({
  src,
  alt,
  style,
  className,
  placeholder = "Private image",
}: {
  src?: string | null;
  alt: string;
  style?: CSSProperties;
  className?: string;
  placeholder?: string;
}) {
  const { url, failed, pdf, privateFile } = usePrivateImage(src);
  if (!src || failed || (privateFile && !url)) {
    return (
      <div className={className} style={{ ...style, display: "grid", placeItems: "center", background: "#f3f6f4", color: "#6b756e", textAlign: "center", overflow: "hidden" }} title={failed ? "Private image is not available to this session" : placeholder}>
        <div><LockKeyhole size={18}/><div style={{ fontSize: 12, marginTop: 3 }}>{failed ? "Private / locked" : placeholder}</div></div>
      </div>
    );
  }

  if (pdf && url) return <a className={className} href={url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} style={{ ...style, display: "grid", placeItems: "center", minHeight: 60, padding: 10, boxSizing: "border-box", background: "#f3f6f4", color: "#1a4d2e", fontWeight: 700 }}>Open PDF</a>;
  return <img className={className} src={url || undefined} alt={alt} style={style}/>;
}
