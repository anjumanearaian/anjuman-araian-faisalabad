import nodemailer from "nodemailer";

export const OFFICIAL_EMAIL = process.env.OFFICIAL_EMAIL || "anjumanearaianfaisalabad@gmail.com";
export const MASTER_EMAIL = OFFICIAL_EMAIL;
export const INFO_EMAIL = process.env.INFO_EMAIL || "info@anjumanearaian.org";

export type EmailAttachment = {
  filename: string;
  content: Buffer | string;
  contentType?: string;
};

function smtpConfig() {
  const explicit = Boolean(process.env.SMTP_HOST || process.env.SMTP_USER || process.env.SMTP_PASSWORD);
  const host = explicit ? process.env.SMTP_HOST : "smtp.gmail.com";
  const user = explicit ? process.env.SMTP_USER : process.env.GMAIL_USER;
  const pass = explicit ? process.env.SMTP_PASSWORD : process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  const port = Number(process.env.SMTP_PORT || 587);
  return { host, user, pass, port };
}

export function emailConfigured() {
  const { host, user, pass, port } = smtpConfig();
  return Boolean(host && user && pass && Number.isInteger(port) && port > 0 && port <= 65535);
}

function transporter() {
  const { host, user, pass, port } = smtpConfig();
  if (!emailConfigured()) return null;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
}

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  attachments: EmailAttachment[] = [],
  text?: string,
) {
  // GOV-09: name@anjuman.local is an office filler for "no email"; never hand it to the mail server.
  if (/\.local$/i.test(to.trim())) return { sent: false, reason: "No real email address is saved for this recipient" };
  const mailer = transporter();

  if (!mailer) {
    if (process.env.NODE_ENV !== "production") console.info(`[email preview] ${to}: ${subject}`);
    return { sent: false, reason: "SMTP credentials are not configured" };
  }

  const result = await mailer.sendMail({
    from: `Anjuman-e-Araian Faisalabad <${OFFICIAL_EMAIL}>`,
    to,
    replyTo: OFFICIAL_EMAIL,
    subject,
    html, text,
    attachments: attachments.map((item) => ({
      filename: item.filename,
      content: item.content,
      contentType: item.contentType,
    })),
  });

  // GOV-05/12: SMTP acceptance is evidence of submission, not inbox delivery.
  const recipients = (result.accepted || []).map((value: string | { address?: string }) =>
    String(typeof value === "string" ? value : value.address || "").toLowerCase());
  const accepted = recipients.includes(to.trim().toLowerCase());
  return { sent: accepted, status: accepted ? "smtp_accepted" : "smtp_rejected",
    messageId: accepted ? result.messageId : undefined,
    reason: accepted ? undefined : "SMTP did not accept the recipient" };
}

export function emailFrame(title: string, body: string) {
  return `
  <div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden">
    <div style="background:#1a4d2e;color:#fff;padding:22px"><h2 style="margin:0">${title}</h2></div>
    <div style="padding:24px;color:#374151;line-height:1.7">
      ${body}
      <p style="margin-top:24px;color:#6b7280">Anjuman-e-Araian Faisalabad<br>${OFFICIAL_EMAIL}</p>
      <p style="margin-top:18px;padding-top:12px;border-top:1px solid #e5e7eb;color:#9ca3af;font-size:12px">Platform developed by Muhammad Atif Naseem · The Vet Connect · <a href="https://vetnewsandviews.com" style="color:#9ca3af">The Veterinary News &amp; Views</a> · <a href="https://anjumanearaian.org/developer" style="color:#9ca3af">About the developer</a></p>
    </div>
  </div>`;
}
