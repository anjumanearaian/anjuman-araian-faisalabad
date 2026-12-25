// The chosen answer waits here until the form is sent; apiClient adds it to that one request.
import { heardForm, HEARD_HEADER } from "../../../backend/lib/heardAbout";
let answer = "";
export const setHeard = (value: string) => { answer = value; };
export function heardHeaders(method: string, endpoint: string, body: unknown): Record<string, string> {
  if (!answer || typeof body !== "string") return {};
  let data: any = null; try { data = JSON.parse(body); } catch { /* not a form */ }
  return heardForm(method, endpoint, data) ? { [HEARD_HEADER]: answer } : {};
}
