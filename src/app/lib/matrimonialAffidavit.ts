// AEA-MAT-03 / GOV-03/09/12. Owner-approved affidavit (حلفیہ بیان), 22 Dec 2026.
// Version 2 (owner decision, 23 Dec 2026) adds the four lines on the Anjuman's role and the families' own responsibility.
// The exact text is versioned; a signed declaration stores the version, never a free-text copy.
// Keep identical to backend/lib/matrimonialAffidavit.ts (checked by tests/matrimonial-affidavit.cjs).
export const AFFIDAVIT_VERSION = "AEA-HALF-2";
export const AFFIDAVIT_RELATIONS = ["Self", "Father", "Mother", "Brother", "Sister", "Guardian"] as const;
export const AFFIDAVIT_UR = [
  "میں اللہ تعالیٰ کو حاضر و ناظر جان کر حلفاً اقرار کرتا / کرتی ہوں کہ:",
  "میں مسلمان ہوں اور حضرت محمد صلی اللہ علیہ وآلہ وسلم کو اللہ تعالیٰ کا آخری نبی اور رسول مانتا / مانتی ہوں، اور ختمِ نبوت پر مکمل اور غیر مشروط ایمان رکھتا / رکھتی ہوں۔",
  "اس بائیو ڈیٹا میں امیدوار کے بارے میں دی گئی تمام معلومات اور جمع کرائی گئی تمام دستاویزات (شناختی کارڈ، تصاویر، تعلیمی اسناد، حوالہ جات) درست اور اصل ہیں۔ ان میں کوئی جھوٹ، غلط بیانی یا کوئی بات چھپائی نہیں گئی۔",
  "امیدوار کی ازدواجی حیثیت درست بیان کی گئی ہے۔",
  "امیدوار کی عمر ۱۸ سال یا اس سے زیادہ ہے، امیدوار سے پوچھ لیا گیا ہے، اور یہ رشتہ امیدوار کی اپنی مکمل رضامندی سے دیا جا رہا ہے۔",
  "کسی بھی معلومات میں تبدیلی کی صورت میں انجمن کو فوراً آگاہ کروں گا / گی۔",
  "اگر کوئی معلومات غلط ثابت ہوئی تو انجمن کو پروفائل معطل یا منسوخ کرنے کا مکمل اختیار ہوگا، اور اس کی تمام تر ذمہ داری مجھ پر ہوگی۔",
  "انجمن آرائیاں فیصل آباد صرف خاندانوں کا آپس میں رابطہ کرواتی ہے۔ انجمن صرف شناختی کارڈ کو فارم سے ملاتی ہے۔ وہ کسی شخص کے کردار، آمدنی، صحت، ماضی یا حوالہ جات کی ضمانت نہیں دیتی۔",
  "دوسرے خاندان کی چھان بین میری اپنی ذمہ داری ہے۔ مزید تصدیق کے لیے میں اپنی مرضی سے وکیل کر سکتا / سکتی ہوں۔ وکیل کی فیس اور کام میرے اور وکیل کے درمیان ہوگا۔",
  "رشتہ طے ہونا یا نہ ہونا، نکاح، لین دین، شادی کی کامیابی یا ناکامی اور بعد کے تمام معاملات دونوں خاندانوں کے نجی معاملات ہیں۔ انجمن ان کی ذمہ دار نہیں ہوگی۔",
  "میں نے یہ باتیں سمجھ کر، اپنی مرضی سے، اپنے نام کے ساتھ آن لائن منظور کی ہیں۔",
] as const;
export const AFFIDAVIT_EN = [
  "I solemnly declare, believing Allah to be present and watching (Hazir-o-Nazir), that:",
  "I am a Muslim, I believe in Hazrat Muhammad (peace be upon him) as the last Prophet and Messenger of Allah, and I have complete and unconditional faith in the finality of Prophethood (Khatm-e-Nabuwwat).",
  "All information about the candidate in this biodata and all documents submitted (CNIC, photographs, educational certificates, references) are true and genuine; nothing false, misleading or concealed has been given.",
  "The candidate's marital status has been stated correctly.",
  "The candidate is 18 or older, has been asked, and this proposal is made with the candidate's own full consent.",
  "I will inform the Anjuman immediately of any change in this information.",
  "If any information is found to be false, the Anjuman may suspend or cancel the profile, and the full responsibility will be mine.",
  "Anjuman-e-Araian Faisalabad only connects families with each other. It only compares the CNIC with the form. It does not guarantee any person's character, income, health, past or references.",
  "Checking the other family is my own responsibility. For more checks I may hire a lawyer. The lawyer's fee and work are between me and the lawyer.",
  "Whether a match is agreed or not, the nikah, money matters, the success or failure of the marriage and everything after it are private matters of the two families. The Anjuman is not responsible for them.",
  "I have understood these points and accept them online, by my own choice and under my own name.",
] as const;
