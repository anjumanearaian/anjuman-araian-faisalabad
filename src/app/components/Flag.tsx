import { countryCode, COUNTRIES } from "../lib/countries";
/** The flag of a country as a picture. Shows nothing when the country is not known. */
export function Flag({ flag, country, width = 40 }: { flag?: string; country?: string; width?: number }) {
  const code = countryCode(flag, country);
  if (!code) return null;
  const name = COUNTRIES.find(([c]) => c === code)?.[1] || country || "";
  return <img src={`/flags/${code}.svg`} alt={`Flag of ${name}`} width={width} height={Math.round(width * 0.75)} loading="lazy" style={{ width, height: Math.round(width * 0.75), objectFit: "cover", borderRadius: 4, border: "1px solid rgba(0,0,0,.12)", flex: "0 0 auto", display: "block" }} />;
}
