// GOV-03/09: a request for office contact about a lawyer. Never permission to share the file with a lawyer.
export const LEGAL_NOTICE_VERSION = "2026-12-23-v1";
export const LEGAL_TOPICS = [
  { value: "advice", label: "I need legal advice", ur: "قانونی مشورہ چاہیے" },
  { value: "check_family", label: "Check the other family", ur: "دوسرے خاندان کی تصدیق" },
  { value: "nikah_nama", label: "Nikah nama or marriage papers", ur: "نکاح نامہ یا شادی کے کاغذات" },
  { value: "documents", label: "Check my documents", ur: "کاغذات کی جانچ" },
  { value: "divorce_papers", label: "Divorce or earlier marriage papers", ur: "طلاق یا سابقہ شادی کے کاغذات" },
  { value: "recommend", label: "I want to recommend a lawyer", ur: "میں کسی وکیل کا نام تجویز کرنا چاہتا / چاہتی ہوں" },
  { value: "other", label: "Something else", ur: "کوئی اور بات" },
] as const;
export const LEGAL_CALL_TIMES = [
  { value: "any", label: "Any time · کسی بھی وقت" },
  { value: "morning", label: "Morning · صبح" },
  { value: "afternoon", label: "Afternoon · دوپہر" },
  { value: "evening", label: "Evening · شام" },
] as const;
export type LegalRequest = { topic: string; callTime: string; note: string; agreed: true; noticeVersion: string };
