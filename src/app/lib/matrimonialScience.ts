// AEA-MAT-05 · Research-based compatibility module (optional, private). GOV-03/09/12.
// Keys and scoring keys must match backend/lib/matrimonialScience.ts (checked by tests).
// Basis (summarised in docs/MATRIMONIAL_2_0_RELEASE.md):
//  · Values & life expectations: similarity (homogamy) in values, roles and life plans is among the most
//    consistent predictors of marital satisfaction; explicit deal-breakers prevent late-stage breakdowns.
//  · Conflict, communication & emotional style: mismatched conflict styles (e.g. pursue–withdraw) predict
//    friction (Gottman; Christensen). Measured as preferences, NOT as clinical or mental-health questions.
//  · Personality: Mini-IPIP (Donnellan et al., 2006; IPIP items are public domain). Similarity effects on
//    satisfaction are modest, so it carries the lowest weight. Emotional steadiness is shown only to the
//    candidate and is never used to rank people.
// Nothing here is a diagnosis. Raw answers are never shown to other families.

export type Scale = { key: string; label: string; urdu: string; low: string; high: string };

export const VALUE_ITEMS: Scale[] = [
  { key: "livingArrangement", label: "Living arrangement after marriage", urdu: "شادی کے بعد رہائش", low: "Separate home", high: "Joint family home" },
  { key: "wifeCareer", label: "Wife's work / career after marriage", urdu: "شادی کے بعد بیوی کی ملازمت / کیریئر", low: "Prefer home-focused", high: "Fully support a career" },
  { key: "childrenTimeline", label: "Children", urdu: "بچوں کے بارے میں سوچ", low: "Soon after marriage", high: "After some years / undecided" },
  { key: "residenceAbroad", label: "Where to settle", urdu: "مستقل رہائش کہاں", low: "Stay in home city", high: "Settle abroad" },
  { key: "householdRoles", label: "Household roles", urdu: "گھریلو ذمہ داریوں کی تقسیم", low: "Traditional roles", high: "Fully shared roles" },
  { key: "furtherStudies", label: "Spouse's further studies", urdu: "شریکِ حیات کی مزید تعلیم", low: "Not a priority", high: "Must be supported" },
];

export const EMOTIONAL_ITEMS: Scale[] = [
  { key: "conflictApproach", label: "When we disagree, I prefer to…", urdu: "اختلاف کی صورت میں میں چاہتا/چاہتی ہوں کہ…", low: "Take time alone first", high: "Talk it through straight away" },
  { key: "emotionalExpression", label: "Expressing feelings", urdu: "جذبات کا اظہار", low: "Keep feelings private", high: "Share feelings openly" },
  { key: "stressCoping", label: "When I am stressed, I…", urdu: "پریشانی میں میں…", low: "Need quiet and space", high: "Want company and support" },
  { key: "reconciliation", label: "After an argument, I…", urdu: "ناراضگی کے بعد میں…", low: "Need time before making up", high: "Make up quickly" },
  { key: "closeness", label: "Togetherness", urdu: "ساتھ وقت گزارنا", low: "Value personal space", high: "Prefer doing most things together" },
  { key: "readiness", label: "I feel ready for marriage now", urdu: "میں اس وقت شادی کے لیے تیار محسوس کرتا/کرتی ہوں", low: "Not fully yet", high: "Completely ready" },
];

// Mini-IPIP 20 items (public domain, IPIP). r = reverse-keyed. Trait: E, A, C, N, I.
export const PERSONALITY_ITEMS: { key: string; trait: "E" | "A" | "C" | "N" | "I"; r: boolean; en: string; ur: string }[] = [
  { key: "p1", trait: "E", r: false, en: "I am the life of gatherings.", ur: "میں محفلوں میں رونق ہوتا/ہوتی ہوں۔" },
  { key: "p2", trait: "A", r: false, en: "I sympathise with others' feelings.", ur: "میں دوسروں کے احساسات کو سمجھتا/سمجھتی ہوں۔" },
  { key: "p3", trait: "C", r: false, en: "I get chores done right away.", ur: "میں کام فوراً نمٹا دیتا/دیتی ہوں۔" },
  { key: "p4", trait: "N", r: false, en: "I have frequent mood swings.", ur: "میرا موڈ اکثر بدلتا رہتا ہے۔" },
  { key: "p5", trait: "I", r: false, en: "I have a vivid imagination.", ur: "میرا تخیل بہت زرخیز ہے۔" },
  { key: "p6", trait: "E", r: true, en: "I don't talk a lot.", ur: "میں زیادہ بات نہیں کرتا/کرتی۔" },
  { key: "p7", trait: "A", r: true, en: "I am not interested in other people's problems.", ur: "مجھے دوسروں کے مسائل میں دلچسپی نہیں ہوتی۔" },
  { key: "p8", trait: "C", r: true, en: "I often forget to put things back in their place.", ur: "میں اکثر چیزیں واپس اپنی جگہ رکھنا بھول جاتا/جاتی ہوں۔" },
  { key: "p9", trait: "N", r: true, en: "I am relaxed most of the time.", ur: "میں زیادہ تر پُرسکون رہتا/رہتی ہوں۔" },
  { key: "p10", trait: "I", r: true, en: "I am not interested in abstract ideas.", ur: "مجھے گہرے یا نظریاتی خیالات میں دلچسپی نہیں۔" },
  { key: "p11", trait: "E", r: false, en: "I talk to many different people at gatherings.", ur: "محفلوں میں میں بہت سے لوگوں سے بات کرتا/کرتی ہوں۔" },
  { key: "p12", trait: "A", r: false, en: "I feel others' emotions.", ur: "میں دوسروں کے جذبات محسوس کرتا/کرتی ہوں۔" },
  { key: "p13", trait: "C", r: false, en: "I like order.", ur: "مجھے ترتیب اور نظم پسند ہے۔" },
  { key: "p14", trait: "N", r: false, en: "I get upset easily.", ur: "میں جلدی پریشان ہو جاتا/جاتی ہوں۔" },
  { key: "p15", trait: "I", r: true, en: "I have difficulty understanding abstract ideas.", ur: "مجھے نظریاتی باتیں سمجھنے میں مشکل ہوتی ہے۔" },
  { key: "p16", trait: "E", r: true, en: "I keep in the background.", ur: "میں پس منظر میں رہنا پسند کرتا/کرتی ہوں۔" },
  { key: "p17", trait: "A", r: true, en: "I am not really interested in others.", ur: "مجھے دوسروں میں زیادہ دلچسپی نہیں ہوتی۔" },
  { key: "p18", trait: "C", r: true, en: "I make a mess of things.", ur: "مجھ سے اکثر کام بگڑ جاتے ہیں۔" },
  { key: "p19", trait: "N", r: true, en: "I seldom feel low.", ur: "میں کم ہی اداس ہوتا/ہوتی ہوں۔" },
  { key: "p20", trait: "I", r: true, en: "I do not have a good imagination.", ur: "میرا تخیل زیادہ اچھا نہیں۔" },
];

export const TRAIT_LABELS: Record<string, { en: string; ur: string; low: string; high: string }> = {
  E: { en: "Sociability", ur: "ملنساری", low: "Quiet, reserved", high: "Outgoing, talkative" },
  A: { en: "Warmth", ur: "ہمدردی", low: "Matter-of-fact", high: "Warm, caring" },
  C: { en: "Organisation", ur: "نظم و ضبط", low: "Flexible, spontaneous", high: "Organised, dependable" },
  N: { en: "Emotional steadiness", ur: "جذباتی ٹھہراؤ", low: "Feels things strongly", high: "Calm, even-tempered" },
  I: { en: "Curiosity", ur: "تجسس", low: "Practical, down-to-earth", high: "Imaginative, curious" },
};

// Trait score 1–5 (N is reported as steadiness = 6 − neuroticism). Null until all 4 items answered.
export function traitScores(answers: Record<string, unknown> | undefined | null) {
  const out: Record<string, number | null> = {};
  for (const t of ["E", "A", "C", "N", "I"]) {
    const items = PERSONALITY_ITEMS.filter(i => i.trait === t);
    const vals = items.map(i => { const v = Number(answers?.[i.key]); return v >= 1 && v <= 5 ? (i.r ? 6 - v : v) : NaN; });
    if (vals.some(v => Number.isNaN(v))) { out[t] = null; continue; }
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    out[t] = Math.round((t === "N" ? 6 - mean : mean) * 10) / 10;
  }
  return out;
}

export const CATEGORY_LABELS: Record<string, string> = {
  corePreferences: "Partner preferences",
  marriageTiming: "Marriage timing",
  behaviorLifestyle: "Lifestyle answers",
  valuesExpectations: "Values & life expectations",
  emotionalCompatibility: "Conflict & emotional style",
  personality: "Personality similarity",
};
