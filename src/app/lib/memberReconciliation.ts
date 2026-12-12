// Verify the stored member's registry-visible state, not optimistic form data.
type RegistryState = {
  id?: string;
  membershipType?: string;
  status?: string;
  showOnPortal?: boolean;
  showOnWeb?: boolean;
};
export function registryMatchesSavedMember(
  rows: RegistryState[], id: string | undefined, expected: RegistryState,
): boolean {
  if (!id) return false;
  const matching = rows.filter((row) => row.id === id);
  if (matching.length !== 1) return false;
  const record = matching[0];
  return record.membershipType === expected.membershipType
    && record.status === expected.status
    && record.showOnPortal === expected.showOnPortal
    && record.showOnWeb === expected.showOnWeb;
}
