export interface PaymentMethod {
  id: string;
  bankName: string;
  accountTitle: string;
  accountNo: string;
}

export interface MembershipTier {
  id: string;
  type: string;
  name: string;
  fee: string;
  description: string;
}

export interface MatrimonialPackage {
  id: string;
  name: string;
  fee: string;
  description: string;
  isFeatured: boolean;
}

export interface SiteSettings {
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
  membershipTiers: [
    { id: "t1", type: "ordinary", name: "Annual Member", fee: "Rs. 1,000 / year", description: "Voting rights, welfare access and member directory" },
    { id: "t2", type: "life", name: "Life Member", fee: "Rs. 3,000 once", description: "Permanent membership with all regular-member benefits" },
    { id: "t5", type: "overseas_life", name: "Overseas Lifetime Member", fee: "USD — set price", description: "Permanent membership for Anjuman members living abroad" },
    { id: "t4", type: "overseas", name: "Overseas Annual Member", fee: "$100 / year", description: "International networking, overseas chapter access, newsletter" }
  ],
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

// GOV-03/14: tier "type" is always a canonical code; Patron is no longer offered; an Overseas Lifetime
// tier is added (price to be set by the admin) when the saved list does not have one yet.
function normaliseTiers(list: MembershipTier[] | undefined): MembershipTier[] {
  const tiers = (list || []).map((t) => ({ ...t, type: canonicalMembershipType(t.type) || t.type, name: /^(regular \/ )?annual member$|^ordinary member$/i.test(String(t.name || "")) ? "Annual Member" : t.name }))
    .filter((t) => t.type !== "patron");
  if (!tiers.some((t) => t.type === "overseas_life")) tiers.push({ id: "t5", type: "overseas_life", name: "Overseas Lifetime Member", fee: "USD — set price", description: "Permanent membership for Anjuman members living abroad" } as MembershipTier);
  return tiers;
}
/** Tiers shown to applicants: only those with a price set. */
export const publicTiers = (list: MembershipTier[] | undefined) => (list || []).filter((t) => !/set price/i.test(String(t.fee || "")));

export function subscribeSiteSettings(listener: () => void) {
  settingsListeners.add(listener);
  return () => { settingsListeners.delete(listener); };
}

import { apiClient } from "./apiClient";
import { canonicalMembershipType } from "./membershipCategory";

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
          // GOV-03/14: tier "type" is always a canonical category code (legacy saved values: "Annual Member", "Patron").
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
    body: JSON.stringify(settings),
  }) as SiteSettings;
  settingsRevision++;
  return publishSettings({ ...cachedSettings, ...data, paymentMethods: publicSafePaymentMethods(data.paymentMethods ?? settings.paymentMethods ?? cachedSettings.paymentMethods) });
}

export function getSiteSettings(): SiteSettings {
  return cachedSettings;
}

export function saveSiteSettings(settings: SiteSettings) {
  settingsRevision++;
  publishSettings({ ...settings, paymentMethods: publicSafePaymentMethods(settings.paymentMethods) });
}
