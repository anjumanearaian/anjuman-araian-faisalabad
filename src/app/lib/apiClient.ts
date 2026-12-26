// The frontend and backend are deployed together on the same Vercel project.
// Always use the same-origin /api prefix so preview/stale deployment URLs or an
// outdated VITE_API_URL cannot send requests to the wrong deployment.
import { heardHeaders } from "./heardAnswer";
export const API_BASE_URL = "/api";

export class ApiError extends Error {
  public details?: Record<string, string[]>;
  public status?: number;
  constructor(message: string, details?: Record<string, string[]>, status?: number) {
    super(message);
    this.name = "ApiError";
    this.details = details;
    this.status = status;
  }
}

function getAuthToken(endpoint: string) {
  const adminToken = typeof window !== "undefined" ? sessionStorage.getItem("araian_admin_token") : null;
  const memberToken = typeof window !== "undefined" ? localStorage.getItem("araian_member_token") : null;
  const onAdminScreen = typeof window !== "undefined" && window.location.pathname.startsWith("/admin");

  // GOV-03/09: read-only self metadata must never inherit an admin session.
  const [pathname,query=""] = endpoint.split("?",2);
  if (pathname === "/matrimonial-lifecycle" && new URLSearchParams(query).get("action")==="self_meta") return memberToken || null;

  // On admin screens always prefer the scoped admin session, especially for
  // confidential matrimonial file uploads where audit attribution matters.
  if (onAdminScreen && adminToken) return adminToken;

  const memberFirst =
    ["/members/me", "/members/register", "/members/login", "/matrimonial/submit", "/matrimonial/mine", "/businesses/submit", "/businesses/price-group"].includes(endpoint) ||
    endpoint.startsWith("/shop/mine") || endpoint.startsWith("/businesses/mine") || /^\/coupons\/(mine|number|desk)\//.test(endpoint) || endpoint.startsWith("/matrimonial/mine/") || endpoint.startsWith("/matrimonial/legacy-consent/acknowledge") || endpoint.startsWith("/matrimonial/family-draft") || endpoint.startsWith("/matrimonial/service-quote") || endpoint.startsWith("/matrimonial/referral-") ||
    // Outside /admin this route saves the candidate's own references; an open admin session must not be used for it.
    endpoint.startsWith("/matrimonial-lifecycle") ||
    endpoint.startsWith("/matrimonial/published") ||
    endpoint.startsWith("/matrimonial/matches") ||
    endpoint === "/matrimonial/saved" ||
    endpoint.startsWith("/matrimonial/private-upload") ||
    endpoint.startsWith("/matrimonial/private-file") ||
    (endpoint.startsWith("/forms/") && !endpoint.startsWith("/forms/admin/")) ||
    (endpoint.startsWith("/matrimonial/match-requests") && !endpoint.startsWith("/matrimonial/match-requests/admin"));

  if (memberFirst) return memberToken || adminToken || null;
  return adminToken || memberToken || null;
}

function expireAdminSession() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem("araian_admin_token");
  sessionStorage.removeItem("araian_admin_role");
  window.dispatchEvent(new Event("araian-admin-session-expired"));
}

function needsNestedProxy(endpoint: string) {
  const pathname = endpoint.split("?")[0];
  if (pathname === "/members/register") return false;
  return pathname.split("/").filter(Boolean).length > 1;
}

function buildRequestUrl(endpoint: string) {
  if (!needsNestedProxy(endpoint)) return `${API_BASE_URL}${endpoint}`;
  const question = endpoint.indexOf("?");
  const pathname = question >= 0 ? endpoint.slice(0, question) : endpoint;
  const queryString = question >= 0 ? endpoint.slice(question + 1) : "";
  const encodedPath = pathname.replace(/^\/+/, "").split("/").filter(Boolean).map((part) => encodeURIComponent(part)).join("__");
  return `${API_BASE_URL}/__proxy__${encodedPath}${queryString ? `?${queryString}` : ""}`;
}

function friendlyStatusMessage(status: number, requestUrl: string) {
  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 403) return "You do not have permission to perform this action.";
  if (status === 404) return `The requested service (${requestUrl}) is not available on this deployment.`;
  if (status === 409) return "This action conflicts with the current record. Refresh the page and try again.";
  if (status === 429) return "Too many requests were sent. Please wait a moment and try again.";
  if (status >= 500) return "The server could not complete this request. Please try again shortly.";
  return `Request failed (HTTP ${status}).`;
}

// The same form pressed twice while it is still being sent shares one request and one answer.
const sending = new Map<string, Promise<unknown>>();
export function apiClient<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const method = String(options.method || "GET").toUpperCase();
  if (method === "GET" || (options.body && typeof options.body !== "string")) return request<T>(endpoint, options);
  const key = `${method} ${endpoint} ${options.body || ""}`, busy = sending.get(key) as Promise<T> | undefined;
  if (busy) return busy;
  const job = request<T>(endpoint, options).finally(() => sending.delete(key));
  sending.set(key, job); return job;
}
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const adminToken = typeof window !== "undefined" ? sessionStorage.getItem("araian_admin_token") : null;
  const token = getAuthToken(endpoint);
  const headers: Record<string, string> = { ...(options.headers as Record<string, string> || {}) };

  if (!(options.body instanceof FormData) && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;
  Object.assign(headers, heardHeaders(String(options.method || "GET"), endpoint, options.body));
  if (options.body instanceof FormData) delete headers["Content-Type"];

  const requestUrl = buildRequestUrl(endpoint);
  let response: Response;
  try { response = await fetch(requestUrl, { ...options, headers }); }
  catch { throw new ApiError("Unable to reach the server. Check your internet connection and try again.", undefined, 0); }

  if (!response.ok) {
    if (response.status === 401 && adminToken && token === adminToken) expireAdminSession();
    let errorMessage = friendlyStatusMessage(response.status, requestUrl);
    let details: Record<string, string[]> | undefined;
    try {
      const errorData = await response.json();
      if (typeof errorData?.error === "string" && errorData.error.trim()) errorMessage = errorData.error;
      if (errorData?.details) details = errorData.details;
    } catch {}
    throw new ApiError(errorMessage, details, response.status);
  }

  const text = await response.text();
  if (!text) return {} as T;
  try { return JSON.parse(text) as T;
  } catch { return text as any as T; }
}
