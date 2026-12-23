// GOV-09/12: match emails stay few. One family gets at most one match email in 24 hours, with a count instead of
// one email for each match, and none when a score goes down. Everything is always visible after sign-in.
import prisma from "./prisma";
import { emailFrame, sendEmail } from "./email";
import { planMatchMail, type Person } from "./matrimonialMatchPlan";
export async function sendMatchMail(current: Person, found: { target: Person; score: number }[]): Promise<number> {
  let sent = 0;
  for (const { person, count, best } of planMatchMail(current, found)) {
    const title = count > 1 ? `${count} new rishta matches` : "A new rishta match";
    const body = `<p>${count > 1 ? `<strong>${count}</strong> new matches are` : "A new match is"} available for file <strong>${person.profileCode}</strong>. Best match: <strong>${best}%</strong>.</p>
      <p dir="rtl" style="font-size:17px;line-height:2">آپ کی فائل کے لیے نیا میچ آیا ہے۔ لاگ اِن کر کے دیکھیں۔</p><p><a href="https://anjumanearaian.org/matrimonial/matches">See matches</a></p>
      <p style="color:#6b7280;font-size:13px">Name, photo and phone number are not in this email. You get this email at most once a day.</p>`;
    try {
      if (!(await sendEmail(String(person.accountEmail).trim(), title, emailFrame(title, body))).sent) continue;
      sent++;
      await prisma.$executeRaw`UPDATE "Matrimonial" SET "lastMatchNotificationAt"=CURRENT_TIMESTAMP WHERE "id"=${person.id}`;
    } catch { console.error("Match email failed"); }
  }
  return sent;
}
