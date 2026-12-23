// GOV-03/09: a request for office contact about a lawyer. Never permission to share the file with a lawyer.
// Topic and time values match src/app/lib/matrimonialLegalRequest.ts (checked by tests/matrimonial-form-ux.mjs).
import { z } from "zod";
export const LEGAL_TOPIC_LABELS = {
  advice: "Legal advice",
  check_family: "Check the other family",
  nikah_nama: "Nikah nama or marriage papers",
  documents: "Document check",
  divorce_papers: "Divorce or earlier marriage papers",
  recommend: "Wants to recommend a lawyer",
  other: "Other",
} as const;
export type LegalTopic = keyof typeof LEGAL_TOPIC_LABELS;
export const LegalRequestSchema = z.object({
  topic: z.enum(Object.keys(LEGAL_TOPIC_LABELS) as [LegalTopic, ...LegalTopic[]]),
  callTime: z.enum(["any", "morning", "afternoon", "evening"]),
  note: z.string().trim().max(500),
  agreed: z.literal(true),
  noticeVersion: z.string().max(40),
}).strict();
