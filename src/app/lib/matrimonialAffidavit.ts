// AEA-MAT-03 / GOV-03/09/12. Owner-approved affidavit (حلفیہ بیان), 22 Dec 2026.
// Version 2 (owner decision, 23 Dec 2026) adds the four lines on the Anjuman's role and the families' own responsibility.
// Version 3 (owner decision, 25 Dec 2026): a line of its own for a relative, publication of the basic facts, both families see each other, references and lawyers.
// The exact text is versioned; a signed declaration stores the version, never a free-text copy.
// Keep identical to backend/lib/matrimonialAffidavit.ts (checked by tests/matrimonial-affidavit.cjs).
export const AFFIDAVIT_VERSION = "AEA-HALF-3";
export const AFFIDAVIT_RELATIONS = ["Self", "Father", "Mother", "Brother", "Sister", "Grandfather", "Grandmother", "Uncle", "Aunt", "Guardian"] as const;
export const AFFIDAVIT_UR = [
  "میں اللہ تعالیٰ کو حاضر و ناظر جان کر حلفاً اقرار کرتا / کرتی ہوں کہ:",
  "میں مسلمان ہوں اور حضرت محمد صلی اللہ علیہ وآلہ وسلم کو اللہ تعالیٰ کا آخری نبی اور رسول مانتا / مانتی ہوں، اور ختمِ نبوت پر مکمل اور غیر مشروط ایمان رکھتا / رکھتی ہوں۔",
  "فارم میں دی گئی تمام معلومات، تصاویر اور کاغذات درست اور اصل ہیں۔ ازدواجی حیثیت بھی درست لکھی گئی ہے۔ کوئی بات چھپائی نہیں گئی۔",
  "کسی بھی معلومات میں تبدیلی ہوئی تو فائل خود درست کروں گا / گی یا انجمن کو فوراً بتاؤں گا / گی۔ غلط معلومات کی پوری ذمہ داری مجھ پر ہوگی اور انجمن فائل بند کر سکتی ہے۔",
  "انجمن اس فائل کی بنیادی معلومات (فائل نمبر، لڑکا یا لڑکی، عمر، قد، وزن، شہر، تعلیم، کام، ازدواجی حیثیت، خاندان کی قسم اور پسند) اپنی ویب سائٹ، ڈیش بورڈ، واٹس ایپ، گروپس اور سوشل میڈیا پر دینے کی مجاز ہے۔ نام، تصویر، فون نمبر، پتہ اور شناختی کارڈ کبھی عام نہیں کیے جائیں گے۔",
  "جس خاندان کی درخواست منظور کی جائے گی، وہ اور ہم ایک دوسرے کی پوری پروفائل دیکھ سکیں گے، اور اس کا ریکارڈ دونوں کے پاس اور انجمن کے پاس رہے گا۔",
  "حوالہ جات دینا ضروری ہے، مگر ان کی جانچ انجمن کی ذمہ داری نہیں۔ دوسرے خاندان کی چھان بین میں خود کروں گا / گی۔",
  "انجمن آرائیاں فیصل آباد صرف خاندانوں کو آپس میں ملاتی ہے۔ وہ کسی کے کردار، آمدنی، صحت، ماضی یا کاغذات کی ضمانت نہیں دیتی۔",
  "رشتہ طے ہونا یا نہ ہونا، نکاح، لین دین اور بعد کے تمام معاملات دونوں خاندانوں کے ذاتی معاملات ہیں۔ انجمن کا ان سے کوئی تعلق نہیں اور وہ ان کی ذمہ دار نہیں۔",
  "وکیل چاہیے ہو تو انجمن صرف اپنے وکلا کی فہرست دے گی۔ فیس، کام اور ہر بات میرے اور وکیل کے درمیان ہوگی۔",
  "میں نے یہ باتیں سمجھ کر، اپنی مرضی سے، اپنے نام کے ساتھ آن لائن منظور کی ہیں۔",
] as const;
export const AFFIDAVIT_EN = [
  "I solemnly declare, believing Allah to be present and watching (Hazir-o-Nazir), that:",
  "I am a Muslim, I believe in Hazrat Muhammad (peace be upon him) as the last Prophet and Messenger of Allah, and I have complete and unconditional faith in the finality of Prophethood (Khatm-e-Nabuwwat).",
  "All information, photos and papers in this form are true and genuine. The marital status is correct. Nothing has been hidden.",
  "If anything changes I will correct the file or tell the Anjuman at once. I am fully responsible for wrong information, and the Anjuman may close the file.",
  "The Anjuman is authorised to publish the basic facts of this file (file number, boy or girl, age, height, weight, city, education, work, marital status, family type and wishes) on its website, dashboard, WhatsApp, groups and social media. Name, photo, phone number, address and CNIC are never made public.",
  "A family whose request is approved and our side can see each other's full profile. A record of this stays with both families and with the Anjuman.",
  "References must be given, but checking them is not the Anjuman's responsibility. I will check the other family myself.",
  "Anjuman-e-Araian Faisalabad only connects families with each other. It does not guarantee anyone's character, income, health, past or papers.",
  "Whether a match is agreed or not, the nikah, money matters and everything after it are personal matters of the two families. The Anjuman has no connection with them and is not responsible for them.",
  "If I want a lawyer, the Anjuman only gives the list of its lawyers. The fee, the work and everything else are between me and the lawyer.",
  "I have understood these points and accept them online, by my own choice and under my own name.",
] as const;
// The second line of the declaration depends on who signs: the candidate, or a relative who sends the form for a grown-up candidate.
export const AFFIDAVIT_SIGNER = {
  self: {
    ur: "میں خود امیدوار ہوں، میری عمر ۱۸ سال یا اس سے زیادہ ہے، اور میں یہ فارم اپنی مکمل مرضی سے دے رہا / رہی ہوں۔",
    en: "I am the candidate myself, I am 18 or older, and I send this form with my own full consent.",
  },
  relative: {
    ur: "میں امیدوار کا قریبی رشتہ دار ہوں۔ امیدوار کی عمر ۱۸ سال یا اس سے زیادہ ہے۔ میں نے امیدوار سے پوچھ لیا ہے، امیدوار اپنی مکمل مرضی سے راضی ہے اور اس نے مجھے یہ فارم دینے کی اجازت دی ہے۔ گھر والوں کو بھی اس کا علم ہے۔ اس بیان کی پوری ذمہ داری میری ہے۔",
    en: "I am a close relative of the candidate. The candidate is 18 or older. I have asked the candidate, who fully agrees and has allowed me to send this form. The candidate's household knows about it. I am fully responsible for this statement.",
  },
} as const;
/** The complete text in the order it is read and signed. */
export const affidavitLines = (relation: string, lang: "ur" | "en"): string[] => {
  const [opening, ...rest] = lang === "ur" ? AFFIDAVIT_UR : AFFIDAVIT_EN;
  return [opening, AFFIDAVIT_SIGNER[relation === "Self" ? "self" : "relative"][lang], ...rest];
};
