// GOV-04/05/12: how many rupees one US dollar is today. Asked once a day from a free public list and kept, so every payment keeps the rate of its own day.
import prisma from "./prisma";
import { karachiToday } from "./matrimonialBaselinePolicy";

export type DollarRate = { day: string; rate: number; byOffice: boolean };
/** Rupees are never rounded down, so the office does not receive less than the fee. */
export const inRupees = (dollars: number, rate: number) => Math.ceil(Math.round(dollars * rate * 100) / 100);
/** A sudden jump is more likely a mistake of the list than a real change, so it is not used without the office. */
export const believable = (rate: number, last?: number | null) => Number.isFinite(rate) && rate >= 50 && rate <= 5000 && (!last || Math.abs(rate / last - 1) <= 0.15);

const SOURCES: Array<[string, (d: any) => unknown]> = [
  ["https://open.er-api.com/v6/latest/USD", (d) => (d?.result === "success" && d.base_code === "USD" ? d.rates?.PKR : null)],
  ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json", (d) => d?.usd?.pkr],
];
async function askInternet(last?: number | null) {
  for (const [url, read] of SOURCES) {
    try { const res = await fetch(url, { signal: AbortSignal.timeout(4000) }); if (!res.ok) continue; const rate = Number(read(await res.json())); if (believable(rate, last)) return Math.round(rate * 10000) / 10000; } catch { /* the next list */ }
  }
  return null;
}
const shape = (r: any): DollarRate => ({ day: r.day, rate: Number(r.rate), byOffice: r.source === "office" });
/** The rate of a day, or of the nearest day before it, at most a week older. */
export async function rateOn(day: string): Promise<DollarRate | null> {
  const [row] = await prisma.$queryRaw<any[]>`SELECT to_char(day, 'YYYY-MM-DD') AS day, rate, source FROM "DollarRateDaily" WHERE day <= ${day}::date AND day > ${day}::date - 8 ORDER BY "DollarRateDaily".day DESC LIMIT 1`;
  return row ? shape(row) : null;
}
let quietUntil = 0, asking: Promise<DollarRate | null> | null = null;
/** Today's rate. Many people opening the form together ask the internet only once. */
export const dollarRate = () => (asking ??= todaysRate().finally(() => { asking = null; }));
async function todaysRate(): Promise<DollarRate | null> {
  const today = karachiToday(), saved = await rateOn(today);
  if (saved?.day === today || Date.now() < quietUntil) return saved;
  const rate = await askInternet(saved?.rate);
  if (rate === null) { quietUntil = Date.now() + 20 * 60000; return saved; }
  await prisma.$executeRaw`INSERT INTO "DollarRateDaily" (day, rate, source) VALUES (${today}::date, ${rate}, 'internet') ON CONFLICT (day) DO NOTHING`;
  return rateOn(today);
}
export async function setDollarRate(tx: Pick<typeof prisma, "$executeRaw">, rate: number, by: string) {
  const today = karachiToday();
  await tx.$executeRaw`INSERT INTO "DollarRateDaily" (day, rate, source, "setBy") VALUES (${today}::date, ${rate}, 'office', ${by}) ON CONFLICT (day) DO UPDATE SET rate = EXCLUDED.rate, source = 'office', "setBy" = EXCLUDED."setBy", "updatedAt" = CURRENT_TIMESTAMP`;
}
