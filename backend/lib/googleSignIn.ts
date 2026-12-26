// GOV-01/09: checks a Google sign-in. Google signs the credential; the server checks the signature, that it was made for this website, and its time.
import { OAuth2Client } from "google-auth-library";

export const googleClientId = () => { const id = String(process.env.GOOGLE_CLIENT_ID || "").trim(); return /^[\w-]+\.apps\.googleusercontent\.com$/.test(id) ? id : ""; };
const fail = (status: number, message: string) => Object.assign(new Error(message), { status });
export type GooglePerson = { email: string; name?: string; ownsAddress: boolean };

export async function googlePerson(credential: unknown): Promise<GooglePerson> {
  const audience = googleClientId();
  if (!audience) throw fail(503, "Google sign-in is not configured.");
  if (typeof credential !== "string" || !credential || credential.length > 4096) throw fail(400, "Google credential is required.");
  let person: { email?: string; email_verified?: boolean; name?: string; hd?: string } | undefined;
  try { person = (await new OAuth2Client(audience).verifyIdToken({ idToken: credential, audience })).getPayload(); } catch { throw fail(401, "Google sign-in could not be verified. Please try again."); }
  if (!person?.email || !person.email_verified) throw fail(401, "A verified Google email is required.");
  const email = person.email.trim().toLowerCase();
  // Google itself runs the mailbox only for Gmail and for Workspace addresses (hd). The office accepts only those.
  return { email, name: person.name, ownsAddress: email.endsWith("@gmail.com") || Boolean(person.hd) };
}
