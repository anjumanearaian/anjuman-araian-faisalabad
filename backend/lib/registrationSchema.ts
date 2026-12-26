// GOV-03/09. One validation contract for draft progress and submission.
import { z } from "zod";
const urlOrBase64 = z.string().refine(
  (s) => s.startsWith("http") || s.startsWith("/uploads/") || s.startsWith("/api/files/") || s.startsWith("data:image/"),
  { message: "Must be a valid uploaded file URL" }
);

export const ChildSchema = z.object({
  fullName: z.string().min(1).max(120),
  dob: z.string().max(30).optional().default(""),
  education: z.string().max(150).optional().default(""),
  gender: z.enum(["male", "female", ""]).optional(),
});

export const RegisterSchema = z.object({
  fullName: z.string().min(2).max(100),
  fatherName: z.string().min(2).max(100),
  cnic: z.string().regex(/^\d{5}-\d{7}-\d{1}$/, "CNIC format: 12345-1234567-1"),
  dob: z.string().min(1),
  gender: z.enum(["male", "female", "other"]),
  bloodGroup: z.string().optional().default(""),
  email: z.string().email(),
  phone: z.string().regex(/^\+?[0-9\s-]{10,20}$/, "Invalid phone number"),
  whatsapp: z.string().optional().default(""),
  whatsappPublic: z.boolean().optional().default(false),
  address: z.string().min(5).max(300),
  localArea: z.string().max(150).optional().default(""),
  city: z.string().min(2).max(100),
  district: z.string().max(100).optional().or(z.literal("")),
  province: z.string().max(100),
  country: z.string().max(100).optional().default("Pakistan"),
  occupation: z.string().min(2).max(150),
  education: z.string().min(2).max(150),
  designation: z.string().max(150).optional().default(""),
  institutionName: z.string().max(200).optional().default(""),
  businessName: z.string().max(200).optional().default(""),
  memberCell: z.enum(["male", "women"]).optional().default("male"),
  membershipType: z.string().min(1),
  familyInfoPublic: z.boolean().optional().default(false),
  referrerMemberId: z.string().uuid().nullable().optional(),
  photoUrl: urlOrBase64,
  cnicFrontUrl: urlOrBase64,
  cnicBackUrl: urlOrBase64,
  paymentProofUrl: urlOrBase64,
  paymentSenderName: z.string().trim().max(150).optional(),
  paymentMethod: z.string().trim().max(100).optional(),
  paymentReference: z.string().trim().max(200).optional(),
  additionalPhotos: z.array(urlOrBase64).optional().default([]),
  children: z.array(ChildSchema).max(20).optional().default([]),
  familyInfo: z.object({
    fatherName: z.string().optional(),
    familyBranch: z.string().optional(),
    caste: z.string().max(150).optional(),
    religiousSect: z.string().max(150).optional(),
    spouseName: z.string().optional(),
    childrenCount: z.string().optional(),
    childrenDetails: z.string().optional(),
    familyContactName: z.string().optional(),
    familyContactNumber: z.string().optional(),
    familyCity: z.string().optional(),
    emergencyContactName: z.string().optional(),
    emergencyContactNumber: z.string().optional(),
    emergencyRelationship: z.string().optional(),
  }).optional(),
});


export function draftProgress(data: any) {
  const f = data?.form || {};
  const input = { ...f, gender: String(f.gender || "").toLowerCase(),
    cnic: String(f.cnic || "").replace(/-/g,"").replace(/^(\d{5})(\d{7})(\d)$/, "$1-$2-$3"),
    children: data?.children, familyInfo: data?.family, referrerMemberId: data?.selectedReferrer?.id ?? null };
  const required = Object.entries(RegisterSchema.shape).filter(([,schema]) => !schema.safeParse(undefined).success);
  const valid = required.filter(([key,schema]) => typeof input[key] === "string" && schema.safeParse(input[key].trim()).success);
  return RegisterSchema.safeParse(input).success && valid.length === required.length ? 100 :
    Math.min(99, Math.floor(100 * valid.length / required.length));
}
