import api from "./client";
import type { ApiKeyMetadata, IssuedApiKey } from "@/types/api-key";

export async function listApiKeys(): Promise<ApiKeyMetadata[]> {
  const response = await api.get<ApiKeyMetadata[]>("/users/me/api-keys");
  return response.data;
}

export async function issueApiKey(): Promise<IssuedApiKey> {
  const response = await api.post<IssuedApiKey>("/users/me/api-keys");
  return response.data;
}

export async function revokeApiKey(id: string): Promise<void> {
  await api.delete(`/users/me/api-keys/${id}`);
}
