import type { PublicUser, SearchUser } from "@/types/user";
import api from "./client";

export async function getPublicProfile(userId: number): Promise<PublicUser> {
  const response = await api.get<PublicUser>(`/users/${userId}/public`);

  return response.data;
}

export async function searchUsers(query: string): Promise<SearchUser[]> {
  const response = await api.get<SearchUser[]>("/users/search", {
    params: { q: query },
  });

  return response.data;
}
