import express, { Request, Response } from "express";
import prisma from "../lib/prisma";
import { requireAdmin } from "../middleware/auth";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { sendEmail, emailFrame, MASTER_EMAIL } from "../lib/email";

const router = express.Router();


// GET /api/messages
// Fetch messages (Admin)
router.get("/", requireAdmin, async (req: Request, res: Response) => {
  try {
    const page = Number(String(req.query.page || "1")) || 1;
    const limit = Number(String(req.query.limit || "20")) || 20;

    const skip = (page - 1) * limit;

    const filter = String(req.query.filter || "");
    const startDateQuery = String(req.query.startDate || "");
    const endDateQuery = String(req.query.endDate || "");

    const whereClause: any = {};

    const now = new Date();

    if (filter === "today") {
      const start = new Date();
      start.setHours(0, 0, 0, 0);

      whereClause.createdAt = {
        gte: start,
      };

    } else if (filter === "yesterday") {

      const startToday = new Date();
      startToday.setHours(0,0,0,0);

      const startYesterday = new Date(startToday);
      startYesterday.setDate(startYesterday.getDate() - 1);

      whereClause.createdAt = {
        gte: startYesterday,
        lt: startToday,
      };

    } else if (filter === "week") {

      const start = new Date();
      start.setDate(start.getDate() - 7);
      start.setHours(0,0,0,0);

      whereClause.createdAt = {
        gte: start,
      };

    } else if (startDateQuery && endDateQuery) {

      const start = new Date(startDateQuery);
      start.setHours(0,0,0,0);

      const end = new Date(endDateQuery);
      end.setHours(23,59,59,999);

      whereClause.createdAt = {
        gte: start,
        lte: end,
      };

    } else if (startDateQuery) {

      const start = new Date(startDateQuery);
      start.setHours(0,0,0,0);

      whereClause.createdAt = {
        gte: start,
      };

    } else if (endDateQuery) {

      const end = new Date(endDateQuery);
      end.setHours(23,59,59,999);

      whereClause.createdAt = {
        lte: end,
      };
    }


    const [messages, total] = await Promise.all([

      prisma.message.findMany({
        where: whereClause,
        orderBy:{
          createdAt:"desc"
        },
        skip,
        take:limit,
      }),

      prisma.message.count({
        where:whereClause
      })

    ]);


    res.json({
      messages,
      pagination:{
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });


  } catch(error){

    console.error(
      "Failed to fetch messages:",
      error
    );

    res.status(500).json({
      error:"Failed to fetch messages"
    });

  }
});




// POST /api/messages
// Public message submission
router.post("/", async (req: Request, res: Response)=>{

  try {

    const {
      type,
      name,
      email,
      phone = "",
      message
    }: {
      type:string;
      name:string;
      email:string;
      phone?:string;
      message:string;
    } = req.body;


    if(!type || !name || !email || !message){

      return res.status(400).json({
        error:"Missing required fields"
      });

    }


    const newMessage = await prisma.message.create({

      data:{
        type,
        name,
        email,
        phone,
        message,
        status:"unread"
      }

    });


    // Tell the office. The hosting stops work once the response is sent, so the email is awaited; a mail
    // problem never loses the saved message.
    const number = whatsappNumber(newMessage.phone);
    await sendEmail(MASTER_EMAIL, "New website message · " + String(newMessage.name).replace(/\s+/g, " ").slice(0, 80),
      emailFrame("New message from " + esc(newMessage.name), `<p>Type: ${esc(newMessage.type)}<br>Email: ${esc(newMessage.email)}<br>Phone: ${esc(newMessage.phone || "Not given")}</p>${paragraphs(String(newMessage.message))}<p>Open Admin → Messages to reply by email${number ? " or WhatsApp" : ""}.</p>`))
      .catch((error) => console.error("[MESSAGE_OFFICE_EMAIL_FAILED]", error?.code || "MAIL_FAILED"));

    res.status(201).json(newMessage);


  }catch(error){

    console.error(
      "Failed to submit message:",
      error
    );


    res.status(500).json({
      error:"Failed to submit message"
    });

  }

});





// ─── GOV-03/09/14: conversation thread ────────────────────────────────────────
// The admin replies here; the reply is emailed to the sender with a signed link. Through that link the
// sender reads the conversation and answers; the answer joins the same thread and the admin is notified.
// The link reveals only this one conversation and never any admin email or other member data.
const SITE = (process.env.PUBLIC_SITE_URL || "https://anjumanearaian.org").replace(/\/$/, "");
function threadToken(id: string, email: string) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw Object.assign(new Error("Replies are not configured."), { status: 503 });
  return createHmac("sha256", secret).update("message-thread:" + id + ":" + email.trim().toLowerCase()).digest("base64url").slice(0, 32);
}
function tokenOk(id: string, email: string, token: unknown) {
  const expected = Buffer.from(threadToken(id, email)), given = Buffer.from(String(token || ""));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
// Pakistani numbers: 03xx… / 3xx… / +92… / 0092… → 92xxxxxxxxxx. Other international numbers are kept as dialled.
export function whatsappNumber(raw: unknown): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (/^03\d{9}$/.test(d)) d = "92" + d.slice(1);
  else if (/^3\d{9}$/.test(d)) d = "92" + d;
  return /^\d{10,15}$/.test(d) ? d : null;
}
const paragraphs = (t: string) => esc(t).split(/\n{2,}/).map((p) => "<p>" + p.replace(/\n/g, "<br>") + "</p>").join("");
type Reply = { id: string; direction: string; body: string; authorName: string | null; channel: string; emailSent: boolean; createdAt: Date };
async function repliesFor(id: string): Promise<Reply[]> {
  return prisma.$queryRaw<Reply[]>`SELECT id, direction, body, "authorName", channel, "emailSent", "createdAt" FROM "MessageReply" WHERE "messageId" = ${id} ORDER BY "createdAt", id`;
}

router.get("/:id/thread", requireAdmin, async (req: Request, res: Response) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const id = String(req.params.id);
    const message = await prisma.message.findUnique({ where: { id } });
    if (!message) return void res.sendStatus(404);
    const [replies, earlier] = await Promise.all([
      repliesFor(id),
      prisma.message.findMany({ where: { email: { equals: message.email, mode: "insensitive" }, id: { not: id } }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, message: true, status: true, createdAt: true } }),
    ]);
    if (message.status === "unread") await prisma.message.update({ where: { id }, data: { status: "read" } }).catch(() => {});
    res.json({ message, replies, otherMessages: earlier });
  } catch (error) { console.error("thread", error); res.status(500).json({ error: "Could not load the conversation." }); }
});

router.post("/:id/reply", requireAdmin, async (req: Request, res: Response) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const id = String(req.params.id);
    const { body, channel } = z.object({ body: z.string().trim().min(2).max(5000), channel: z.enum(["email", "whatsapp"]).default("email") }).strict().parse(req.body);
    const message = await prisma.message.findUnique({ where: { id } });
    if (!message) return void res.sendStatus(404);
    const user = (req as any).user || {};
    const admin = user.id ? await prisma.admin.findUnique({ where: { id: user.id }, select: { username: true } }).catch(() => null) : null;
    const link = SITE + "/messages/conversation/" + encodeURIComponent(id) + "?t=" + threadToken(id, message.email);
    let sent = false, whatsappUrl: string | null = null;
    if (channel === "whatsapp") {
      const number = whatsappNumber(message.phone);
      if (!number) return void res.status(400).json({ error: "This sender has no valid mobile number for WhatsApp." });
      const text = `Assalam-o-Alaikum ${message.name},\n\n${body}\n\n— Anjuman-e-Araian Faisalabad\n\nView or reply to this conversation: ${link}`;
      whatsappUrl = "https://wa.me/" + number + "?text=" + encodeURIComponent(text);
    } else {
      try {
        sent = Boolean((await sendEmail(message.email, "Reply from Anjuman-e-Araian Faisalabad",
          emailFrame("Reply to your message", `<p>Dear ${esc(message.name)},</p>${paragraphs(body)}<p style="margin-top:18px"><a href="${esc(link)}" style="background:#1a4d2e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">View the conversation and reply</a></p><p style="color:#6b7280;font-size:13px">Please reply using the button above so your answer is kept with this conversation.</p><hr style="border:none;border-top:1px solid #e5e7eb"><p style="color:#6b7280;font-size:13px"><strong>Your message:</strong><br>${esc(message.message).replace(/\n/g, "<br>")}</p>`)))?.sent);
      } catch { sent = false; }
    }
    const [row] = await prisma.$queryRaw<Reply[]>`INSERT INTO "MessageReply" ("messageId", direction, body, "authorAdminId", "authorName", channel, "emailSent") VALUES (${id}, 'admin', ${body}, ${user.id || null}, ${admin?.username || "Anjuman-e-Araian Faisalabad"}, ${channel}, ${sent}) RETURNING id, direction, body, "authorName", channel, "emailSent", "createdAt"`;
    if (message.status === "unread") await prisma.message.update({ where: { id }, data: { status: "read" } });
    res.status(201).json({ reply: row, emailSent: sent, whatsappUrl });
  } catch (error) {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: "Write a reply (2–5000 characters)." });
    console.error("reply", error); res.status(500).json({ error: "Could not save the reply." });
  }
});

// The sender answered on WhatsApp or by phone — the admin logs it so the record stays complete.
router.post("/:id/log-sender-reply", requireAdmin, async (req: Request, res: Response) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const id = String(req.params.id);
    const { body } = z.object({ body: z.string().trim().min(2).max(5000) }).strict().parse(req.body);
    const message = await prisma.message.findUnique({ where: { id }, select: { id: true, name: true } });
    if (!message) return void res.sendStatus(404);
    const user = (req as any).user || {};
    const [row] = await prisma.$queryRaw<Reply[]>`INSERT INTO "MessageReply" ("messageId", direction, body, "authorAdminId", "authorName", channel) VALUES (${id}, 'sender', ${body}, ${user.id || null}, ${message.name}, 'whatsapp') RETURNING id, direction, body, "authorName", channel, "emailSent", "createdAt"`;
    res.status(201).json({ reply: row });
  } catch (error) {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: "Paste their reply (2–5000 characters)." });
    res.status(500).json({ error: "Could not save it." });
  }
});

// Public — sender's side, through the signed link only.
router.get("/public/conversation/:id", async (req: Request, res: Response) => {
  res.set("Cache-Control", "private, no-store");
  res.set("X-Robots-Tag", "noindex, nofollow");
  try {
    const id = String(req.params.id);
    const message = await prisma.message.findUnique({ where: { id }, select: { id: true, name: true, email: true, message: true, createdAt: true } });
    if (!message || !tokenOk(id, message.email, req.query.t)) return void res.status(404).json({ error: "This conversation link is not valid." });
    const replies = await repliesFor(id);
    res.json({ name: message.name, message: message.message, createdAt: message.createdAt,
      replies: replies.map((r) => ({ id: r.id, from: r.direction === "admin" ? "Anjuman-e-Araian Faisalabad" : message.name, mine: r.direction === "sender", body: r.body, createdAt: r.createdAt })) });
  } catch (error: any) { res.status(error?.status || 500).json({ error: "Could not load the conversation." }); }
});

router.post("/public/conversation/:id", async (req: Request, res: Response) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const id = String(req.params.id);
    const { body } = z.object({ body: z.string().trim().min(2).max(3000) }).strict().parse(req.body);
    const message = await prisma.message.findUnique({ where: { id }, select: { id: true, name: true, email: true } });
    if (!message || !tokenOk(id, message.email, req.query.t)) return void res.status(404).json({ error: "This conversation link is not valid." });
    // Simple flood guard: at most 10 sender answers per conversation per day.
    const [recent] = await prisma.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "MessageReply" WHERE "messageId" = ${id} AND direction = 'sender' AND "createdAt" > now() - interval '1 day'`;
    if ((recent?.n || 0) >= 10) return void res.status(429).json({ error: "Too many replies today. Please try again tomorrow." });
    await prisma.$executeRaw`INSERT INTO "MessageReply" ("messageId", direction, body, "authorName", channel) VALUES (${id}, 'sender', ${body}, ${message.name}, 'website')`;
    await prisma.message.update({ where: { id }, data: { status: "unread" } });
    await sendEmail(MASTER_EMAIL, "New reply in a message conversation · " + message.name,
      emailFrame("New reply from " + esc(message.name), paragraphs(body) + "<p>Open Admin → Messages to continue the conversation.</p>")).catch(() => {});
    res.status(201).json({ saved: true });
  } catch (error) {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: "Write your reply (2–3000 characters)." });
    res.status(500).json({ error: "Could not send your reply." });
  }
});

// PATCH /api/messages/:id/status

router.patch(
"/:id/status",
requireAdmin,
async(req:Request,res:Response)=>{

try{

const id = String(req.params.id);

const status = String(req.body.status || "");


if(!status){

return res.status(400).json({
error:"Status is required"
});

}


const updated = await prisma.message.update({

where:{
id
},

data:{
status
}

});


res.json(updated);


}catch(error){

console.error(
"Failed to update status:",
error
);


res.status(500).json({
error:"Failed to update message status"
});

}

});





// DELETE /api/messages/:id

router.delete(
"/:id",
requireAdmin,
async(req:Request,res:Response)=>{

try{

const id = String(req.params.id);


await prisma.message.delete({

where:{
id
}

});


res.json({
success:true
});


}catch(error){

console.error(
"Failed to delete message:",
error
);


res.status(500).json({
error:"Failed to delete message"
});

}

});



export default router;
