import api from "./client";
import type { HackathonDirectoryResponse } from "@/types/hackathon-directory";

export async function getHackathonDirectory(hackathonId: number) {
  const response = await api.get<HackathonDirectoryResponse>(
    `/hackathons/${hackathonId}/directory`,
  );
  return response.data;
}

export async function removeHackathonParticipant(
  hackathonId: number,
  userId: number,
): Promise<void> {
  await api.delete(`/hackathons/${hackathonId}/participants/${userId}`);
}
