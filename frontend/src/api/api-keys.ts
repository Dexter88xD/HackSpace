import api from "./client";

export interface ApiKeyMetadata {
  id: string;
  createdAt: string;
}

export interface IssuedApiKey extends ApiKeyMetadata {
  apiKey: string;
}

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
