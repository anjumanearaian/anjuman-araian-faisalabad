// GOV-04/14: a dollar fee with its rupees at today's rate.
import { useEffect, useState } from "react";
import { apiClient } from "../lib/apiClient";

export type DollarRate = { day: string; rate: number; byOffice: boolean };
export const rupeesOf = (dollars: number, rate: number) => Math.ceil(Math.round(dollars * rate * 100) / 100);
export const rs = (n: number) => `Rs. ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
/** undefined: still asking. null: no rate, so only the dollars show. */
export function useDollarRate(needed: boolean) {
  const [rate, setRate] = useState<DollarRate | null | undefined>(undefined);
  useEffect(() => { if (!needed) return; let live = true; apiClient<{ rate: DollarRate | null }>("/dollar-rate").then((r) => { if (live) setRate(r.rate); }).catch(() => { if (live) setRate(null); }); return () => { live = false; }; }, [needed]);
  return rate;
}
export function DollarFee({ dollars, rate }: { dollars: number; rate: DollarRate | null | undefined }) {
  const date = rate && new Date(rate.day + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return <div role="status" style={{ background: "#e4f0e8", borderRadius: 10, padding: 16, margin: "16px 0", color: "#1f2b24", fontSize: 16, lineHeight: 1.6 }}>
    <strong style={{ display: "block", color: "#1a4d2e", fontSize: 20 }}>Your fee: ${dollars.toLocaleString("en-US")}{rate && ` = ${rs(rupeesOf(dollars, rate.rate))}`}</strong>
    {rate ? <>Please send {rs(rupeesOf(dollars, rate.rate))} to one of the accounts below. One dollar is {rs(rate.rate)} on {date}. On another day the amount in rupees can be different.</> : rate === null ? <>The dollar rate is not ready now. Please send the rupees of ${dollars.toLocaleString("en-US")} at today's bank rate.</> : "Checking today's dollar rate…"}
    {rate && !rate.byOffice && <span style={{ display: "block", fontSize: 14 }}><a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" style={{ color: "#1a4d2e" }}>Rates By Exchange Rate API</a></span>}
  </div>;
}
