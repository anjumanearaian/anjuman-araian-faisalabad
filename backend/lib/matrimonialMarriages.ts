// GOV-03/11: one marriage is one couple, even when both families had a file. Two files are joined only when the
// office closed both as married through the Anjuman and an introduction between them had been accepted.
export function countMarriages(files: string[], accepted: { a: string; b: string }[]): number {
  const open = new Set(files); let couples = 0;
  // Newest accepted introduction first; every file is used once.
  for (const { a, b } of accepted) if (a !== b && open.has(a) && open.has(b)) { open.delete(a); open.delete(b); couples++; }
  return couples + open.size;
}
