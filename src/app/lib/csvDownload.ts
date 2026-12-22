// GOV-05/14: one CSV rule for every admin table download.
// - UTF-8 with BOM so Excel shows Urdu and accented names correctly
// - every cell quoted; cells starting with = + - @ (or tab/CR) are prefixed with ' so a
//   spreadsheet never runs them as formulas (CSV injection)
// - the file name carries the date so repeated downloads do not overwrite each other

export type CsvValue = string | number | boolean | null | undefined | Date;

export function csvCell(value: CsvValue): string {
  let text = value instanceof Date ? value.toISOString().slice(0, 10) : value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function toCsv(headers: string[], rows: CsvValue[][]): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function downloadCsv(baseName: string, headers: string[], rows: CsvValue[][]) {
  const stamp = new Date().toISOString().slice(0, 10);
  const safe = baseName.replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-") || "export";
  const blob = new Blob(["\uFEFF" + toCsv(headers, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safe}-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
