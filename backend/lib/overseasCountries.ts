// GOV-03/09/14: overseas chapters grouped by country. A country appears by itself as soon as an approved member lives there; the office adds the contact person later.
import { countryCode, countryName, HOME_COUNTRY } from "./countries";
type Chapter = { id: string; country: string; flag: string; city: string; established: string; coordinator: string; phone: string; email: string; members: number };
type Row = { country: string; name: string; city: string; memberNo: string; photo: string | null; post: string | null; open: boolean };
export type OverseasCountry = { country: string; code: string; members: number; registered: number; chapters: Array<Omit<Chapter, "flag" | "members">>; people: Array<Omit<Row, "country" | "open">> };
export function overseasCountries(chapters: Chapter[], members: Row[]): OverseasCountry[] {
  const map = new Map<string, OverseasCountry>(), said = new Map<string, number>();
  const at = (value: string, flag = "") => { const code = countryCode(flag, value), country = countryName(value) || value.trim(); if (!country || country === HOME_COUNTRY) return null; const key = code || country.toLowerCase(); if (!map.has(key)) map.set(key, { country, code, members: 0, registered: 0, chapters: [], people: [] }); return { key, row: map.get(key)! }; };
  for (const { flag, members: number, ...c } of chapters) { const found = at(c.country, flag); if (!found) continue; found.row.chapters.push({ ...c, country: found.row.country, city: c.city.trim(), coordinator: c.coordinator.trim(), phone: c.phone.trim(), email: c.email.trim() }); said.set(found.key, (said.get(found.key) || 0) + (Number(number) || 0)); }
  // Names and photos only of members whose card is public; everyone else is only counted.
  for (const { country, open, ...person } of members) { const found = at(country); if (!found) continue; found.row.registered++; if (open) found.row.people.push(person); }
  for (const [key, row] of map) row.members = Math.max(said.get(key) || 0, row.registered);
  return [...map.values()].sort((a, b) => b.members - a.members || a.country.localeCompare(b.country));
}
