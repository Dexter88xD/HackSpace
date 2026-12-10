export interface ApiKeyMetadata {
  id: string;
  createdAt: string;
}

export interface IssuedApiKey extends ApiKeyMetadata {
  apiKey: string;
}
