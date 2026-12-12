// GOV-02: pre-16d2974 contracts for unrouted historical screens only.
import { apiClient } from "../apiClient";

export interface LeadershipProfile {
  id: string;
  memberId?: string | null;
  name: string;
  role: string;
  city: string;
  tier?: number;
  category: string;
  image?: string;
  period?: string;
  description?: string;
  isActive?: boolean;
  startedAt?: string | null;
  endedAt?: string | null;
}

export interface LeadershipMemberOption {
  id: string;
  memberNo: string;
  fullName: string;
  city: string;
  photoUrl?: string | null;
  occupation?: string | null;
  designation?: string | null;
  membershipType?: string | null;
}

export async function fetchLeadershipProfiles(includeInactive = false): Promise<LeadershipProfile[]> {
  return apiClient(includeInactive ? "/leadership/profiles/admin/all" : "/leadership/profiles") as Promise<LeadershipProfile[]>;
}

export async function searchLeadershipMembers(query: string): Promise<LeadershipMemberOption[]> {
  const q = query.trim();
  if (!q) return [];
  const result = await apiClient<{ members: LeadershipMemberOption[] }>(`/leadership/member-options?q=${encodeURIComponent(q)}`);
  return result.members || [];
}

export async function createLeadershipProfile(data: Partial<LeadershipProfile> | Partial<LeadershipProfile>[]) {
  return apiClient("/leadership/profiles", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

export async function updateLeadershipProfile(id: string, data: Partial<LeadershipProfile>) {
  return apiClient(`/leadership/profiles/${id}`, {
    method: "PUT",
    body: JSON.stringify(data)
  });
}

export async function deleteLeadershipProfile(id: string) {
  return apiClient(`/leadership/profiles/${id}`, {
    method: "DELETE"
  });
}
