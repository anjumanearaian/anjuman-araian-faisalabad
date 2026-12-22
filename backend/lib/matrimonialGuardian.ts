// GOV-03/09, owner decision 23 Dec 2026: a parent, brother, sister or other relative may submit a file
// from their own account, without the candidate's email. The relative's word is not the candidate's
// consent: the office speaks to the candidate and records the answer before any approval or sharing.
import { z } from "zod";
export const GUARDIAN_RELATIONS = ["Son", "Daughter", "Brother", "Sister", "Other family member"] as const;
export const isGuardianRelation = (v: unknown) => (GUARDIAN_RELATIONS as readonly unknown[]).includes(v);
export const GuardianSchema = z.object({
  candidatePhone: z.string().trim().regex(/^\+?[0-9\s-]{10,20}$/),
  candidateInformed: z.literal(true),
  noticeVersion: z.string().max(40),
}).strict();
export const CandidateConsentSchema = z.object({
  answer: z.enum(["agreed", "refused"]),
  method: z.enum(["phone", "in_person"]),
  spokeToCandidate: z.literal(true),
  shareIntroduction: z.boolean(),
  note: z.string().trim().min(5).max(500),
  expectedUpdatedAt: z.string(),
}).strict();
// Facts written only by the server. A browser can never supply or change them.
export const SERVER_OWNED_PROFILE_KEYS = ["officeConsent", "outcomeReport", "closure"] as const;

export const SOURCES = ["anjuman", "other"] as const;
export const OutcomeReportSchema = z.object({
  result: z.enum(["married_anjuman", "married_other", "stop_searching"]),
  rating: z.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(500).optional(),
}).strict().refine(v => v.result !== "married_anjuman" || v.rating !== undefined, { message: "Please choose 1 to 5 stars." });
