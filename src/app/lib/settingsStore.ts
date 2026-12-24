import { applicantFees, readMembershipFees, type BusinessFee, type PromoRate, type MembershipFee } from "../../../backend/lib/membershipFees";
import { registerMembershipLabels } from "./membershipCategory";

export interface PaymentMethod {
  id: string;
  bankName: string;
  accountTitle: string;
  accountNo: string;
}

export type MembershipTier = MembershipFee;

export interface MatrimonialPackage {
  id: string;
  name: string;
  fee: string;
  description: string;
  isFeatured: boolean;
}

export interface SiteSettings {
  /** Which parts of the website are open; missing until the server has answered. */ parts?: Partial<Record<string, boolean>>;
  whatsappNumber: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  facebookUrl: string;
  twitterUrl: string;
  instagramUrl: string;
  linkedinUrl: string;
  heroSlides?: string[];
  paymentMethods?: PaymentMethod[];
  membershipTiers?: MembershipTier[];
  matrimonialPackages?: MatrimonialPackage[];
  businessPackages?: BusinessFee[];
  promoRates?: PromoRate[];
  constitutionPdfUrl?: string;
  constitutionPdfName?: string;
  memorandumPdfUrl?: string;
  memorandumPdfName?: string;
  rulesPdfUrl?: string;
  rulesPdfName?: string;
}

const defaultSettings: SiteSettings = {
  whatsappNumber: "923008655522",
  contactEmail: "anjumanearaianfaisalabad@gmail.com",
  contactPhone: "+92 300 865 5522",
  address: "Central Secretariat, Anjuman-e-Araian, Faisalabad, Pakistan",
  facebookUrl: "https://facebook.com",
  twitterUrl: "https://twitter.com",
  instagramUrl: "https://instagram.com",
  linkedinUrl: "https://linkedin.com",
  // Never fall back to demo bank/wallet details. If official payment details are
  // not configured, the public forms ask the applicant to contact the office.
  paymentMethods: [],
  membershipTiers: readMembershipFees(null),
  matrimonialPackages: [
    { id: "mp1", name: "Member Matrimonial Application", fee: "Rs. 5,000 once", description: "For an approved member or their son/daughter; member data is prefilled.", isFeatured: false },
    { id: "mp2", name: "Non-Member Matrimonial Application", fee: "Rs. 15,000 once", description: "For a new applicant, including verification and office processing.", isFeatured: false }
  ]
};

let cachedSettings: SiteSettings = defaultSettings;
const settingsListeners = new Set<() => void>();
let settingsRevision = 0;
let settingsRequest: Promise<SiteSettings> | undefined;

function publishSettings(settings: SiteSettings) {
  cachedSettings = settings;
  settingsListeners.forEach((listener) => listener());
  return cachedSettings;
}

// GOV-02/03/14: the server sends the approved fee list; the same reader is used here, so older cached answers also work.
function normaliseTiers(list: unknown): MembershipTier[] {
  const tiers = readMembershipFees(list);
  registerMembershipLabels(tiers);
  return tiers;
}
/** Categories shown to applicants: active, open for applications and with a fee set. */
export const publicTiers = (list: MembershipTier[] | undefined) => applicantFees(list || []);

export function subscribeSiteSettings(listener: () => void) {
  settingsListeners.add(listener);
  return () => { settingsListeners.delete(listener); };
}

import { apiClient } from "./apiClient";

const DEMO_PAYMENT_NUMBERS = new Set([
  "0123456789",
  "03000000000",
]);

function normalizeAccountNo(value: string) {
  return String(value || "").replace(/[^0-9a-z]/gi, "").toLowerCase();
}

function publicSafePaymentMethods(methods: unknown): PaymentMethod[] {
  if (!Array.isArray(methods)) return [];
  return methods.filter((method: any) => {
    const bankName = String(method?.bankName || "").trim();
    const accountTitle = String(method?.accountTitle || "").trim();
    const accountNo = String(method?.accountNo || "").trim();
    if (!bankName || !accountTitle || !accountNo) return false;
    return !DEMO_PAYMENT_NUMBERS.has(normalizeAccountNo(accountNo));
  });
}

export async function fetchSiteSettings(options: { throwOnError?: boolean } = {}): Promise<SiteSettings> {
  try {
    if (!settingsRequest) {
      const revision = settingsRevision;
      settingsRequest = apiClient<SiteSettings>("/settings", { cache: "no-store" }).then((data) => {
        // A read started before an admin save must not restore the old accounts.
        if (revision !== settingsRevision) return cachedSettings;
        return publishSettings({
          ...defaultSettings, ...data,
          paymentMethods: publicSafePaymentMethods(data.paymentMethods),
          membershipTiers: normaliseTiers(data.membershipTiers ?? defaultSettings.membershipTiers),
          matrimonialPackages: data.matrimonialPackages ?? defaultSettings.matrimonialPackages,
        });
      }).finally(() => { settingsRequest = undefined; });
    }
    return await settingsRequest;
  } catch (e) {
    if (options.throwOnError) throw e;
    console.error("Failed to fetch settings:", e);
    return cachedSettings;
  }
}

export async function updateSiteSettings(settings: Partial<SiteSettings>): Promise<SiteSettings> {
  const data = await apiClient("/settings", {
    method: "PUT",
    // Fees are left out: they change only through an approved proposal.
    body: JSON.stringify({ ...settings, parts: undefined, membershipTiers: undefined, businessPackages: undefined, promoRates: undefined, matrimonialPackages: undefined }),
  }) as SiteSettings;
  settingsRevision++;
  return publishSettings({ ...cachedSettings, ...data, membershipTiers: data.membershipTiers ? normaliseTiers(data.membershipTiers) : cachedSettings.membershipTiers, paymentMethods: publicSafePaymentMethods(data.paymentMethods ?? settings.paymentMethods ?? cachedSettings.paymentMethods) });
}

export function getSiteSettings(): SiteSettings {
  return cachedSettings;
}

export function saveSiteSettings(settings: SiteSettings) {
  settingsRevision++;
  publishSettings({ ...settings, paymentMethods: publicSafePaymentMethods(settings.paymentMethods) });
}
