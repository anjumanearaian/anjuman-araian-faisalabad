// GOV-03/09, owner decision 23 Dec 2026: a parent, brother, sister or other relative may submit a file
// from their own account, without the candidate's email. The relative declares by name that the adult candidate
// was asked and agrees, and takes responsibility for it. The office is not required to phone the candidate.
// The record always says which of the two it is: "familyConsent" (declared) or "officeConsent" (asked by the office).
// If the office does ask and the candidate refuses, the refusal wins and the family cannot resubmit over it.
import { z } from "zod";
export const GUARDIAN_RELATIONS = ["Son", "Daughter", "Brother", "Sister", "Nephew", "Niece", "Other family member"] as const;
export const isGuardianRelation = (v: unknown) => GUARDIAN_RELATIONS.some(r => r.toLowerCase() === String(v ?? "").trim().toLowerCase());
/** One spelling for "who is this form for", whatever capitals were sent. */
export const relationName = (v: unknown) => ["Self", ...GUARDIAN_RELATIONS].find(r => r.toLowerCase() === String(v ?? "").trim().toLowerCase());
export const GuardianSchema = z.object({
  candidatePhone: z.string().trim().regex(/^\+?[0-9\s-]{10,20}$/),
  candidateInformed: z.literal(true),
  noticeVersion: z.string().max(40),
}).strict();
export const CandidateConsentSchema = z.object({
  answer: z.enum(["agreed", "refused"]),
  method: z.enum(["phone", "in_person"]),
  /** False only for a file the office typed itself, when the family brought the answer. */ spokeToCandidate: z.boolean(),
  shareIntroduction: z.boolean(),
  note: z.string().trim().min(5).max(500),
  expectedUpdatedAt: z.string(),
}).strict();
// Facts written only by the server. A browser can never supply or change them.
export const SERVER_OWNED_PROFILE_KEYS = ["familyConsent", "officeConsent", "outcomeReport", "closure", "gallery", "noApproval"] as const;

export const SOURCES = ["anjuman", "other"] as const;
// Closing note shown to the family with their final answer.
export const CLOSING_NOTICE_VERSION = "2026-12-23-v1";
export const OutcomeReportSchema = z.object({
  accepted: z.literal(true),
  result: z.enum(["married_anjuman", "married_other", "stop_searching"]),
  rating: z.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(500).optional(),
}).strict().refine(v => v.result !== "married_anjuman" || v.rating !== undefined, { message: "Please choose 1 to 5 stars." });
