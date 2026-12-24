// GOV-14: one public address for a business. The last 8 characters are its record number, so a changed name keeps old links and printed codes working.
export const businessSlug = (b: { id: string; businessName: string }) => {
  const name = b.businessName.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return `${name || "business"}-${b.id.replace(/-/g, "").slice(0, 8)}`;
};
export const slugKey = (slug: unknown) => /(?:^|-)([0-9a-f]{8})$/.exec(String(slug || "").toLowerCase())?.[1] || null;
export const COUPON_CODE = /^AEA-[A-Z0-9]{6}$/;
