import rateLimit from "express-rate-limit";

// Auth routes: strict in production, relaxed only for local development
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 10 : 1000,
  message: {
    error: "Too many login attempts. Please try again after 15 minutes.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Registration: max 3 attempts per hour in production
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 3 : 1000,
  message: {
    error:
      "Too many registration attempts. Please try again after 1 hour.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Public pages: many phones of one mobile company share one internet address, and one page needs about ten reads.
// Only reading of already public information gets the higher number; everything else keeps the old one.
const PUBLIC_READ = /^(files\/[0-9a-f-]{36}|settings|site-content|homepage(\/[\w-]+)?|media|content\/published|businesses\/(published|offers|price-group|profile\/[\w-]+)|shop\/(front|item\/[\w-]+)|data-hub\/public\/announcements|leadership(\/messages)?|activities|overseas)$/;
export const isPublicRead = (method: string, path: string) => method === "GET" && PUBLIC_READ.test(path.replace(/^\/+|\/+$/g, "").replace(/^__proxy__/, "").replace(/__/g, "/"));
export const publicReadLimiter = rateLimit({
  windowMs: 60 * 1000, max: 900, skip: (req) => !isPublicRead(req.method, req.path),
  message: { error: "Too many requests. Please slow down." }, standardHeaders: true, legacyHeaders: false,
});

// General API: max 100 requests per minute
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  skip: (req) => isPublicRead(req.method, req.path),
  message: {
    error: "Too many requests. Please slow down.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// File upload: allow authenticated admin bulk media workflows while retaining a protective ceiling
export const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 120 : 1000,
  message: {
    error: "Too many upload attempts. Please wait a few minutes and try again.",
  },
});
