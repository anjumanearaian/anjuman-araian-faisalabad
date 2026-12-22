// AEA-MAT-03 / GOV-03/09/12. Owner-approved affidavit (حلفیہ بیان), 22 Dec 2026.
// The exact text is versioned; a signed declaration stores the version, never a free-text copy.
// Keep identical to backend/lib/matrimonialAffidavit.ts (checked by tests/matrimonial-affidavit.cjs).
export const AFFIDAVIT_VERSION = "AEA-HALF-1";
export const AFFIDAVIT_RELATIONS = ["Self", "Father", "Mother", "Brother", "Sister", "Guardian"] as const;
export const AFFIDAVIT_UR = [
  "میں اللہ تعالیٰ کو حاضر و ناظر جان کر حلفاً اقرار کرتا / کرتی ہوں کہ:",
  "میں مسلمان ہوں اور حضرت محمد صلی اللہ علیہ وآلہ وسلم کو اللہ تعالیٰ کا آخری نبی اور رسول مانتا / مانتی ہوں، اور ختمِ نبوت پر مکمل اور غیر مشروط ایمان رکھتا / رکھتی ہوں۔",
  "اس بائیو ڈیٹا میں امیدوار کے بارے میں دی گئی تمام معلومات اور جمع کرائی گئی تمام دستاویزات (شناختی کارڈ، تصاویر، تعلیمی اسناد، حوالہ جات) درست اور اصل ہیں۔ ان میں کوئی جھوٹ، غلط بیانی یا کوئی بات چھپائی نہیں گئی۔",
  "امیدوار کی ازدواجی حیثیت درست بیان کی گئی ہے۔",
  "یہ رشتہ امیدوار کی اپنی مکمل رضامندی سے دیا جا رہا ہے۔",
  "کسی بھی معلومات میں تبدیلی کی صورت میں انجمن کو فوراً آگاہ کروں گا / گی۔",
  "اگر کوئی معلومات غلط ثابت ہوئی تو انجمن کو پروفائل معطل یا منسوخ کرنے کا مکمل اختیار ہوگا، اور اس کی تمام تر ذمہ داری مجھ پر ہوگی۔",
] as const;
export const AFFIDAVIT_EN = [
  "I solemnly declare, believing Allah to be present and watching (Hazir-o-Nazir), that:",
  "I am a Muslim, I believe in Hazrat Muhammad (peace be upon him) as the last Prophet and Messenger of Allah, and I have complete and unconditional faith in the finality of Prophethood (Khatm-e-Nabuwwat).",
  "All information about the candidate in this biodata and all documents submitted (CNIC, photographs, educational certificates, references) are true and genuine; nothing false, misleading or concealed has been given.",
  "The candidate's marital status has been stated correctly.",
  "This proposal is made with the candidate's own full consent.",
  "I will inform the Anjuman immediately of any change in this information.",
  "If any information is found to be false, the Anjuman may suspend or cancel the profile, and the full responsibility will be mine.",
] as const;
