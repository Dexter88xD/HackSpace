import api from "./client";
import { uploadProgressHandler } from "./upload-progress";
import type { Profile } from "@/types/profile";
import type { ProfileFormData } from "@/schemas/profile.schema";
import { validateUploadFile } from "@/lib/upload-file-validation";

export async function getProfile(): Promise<Profile | null> {
  const response = await api.get("/users/me/profile");
  return response.data || null;
}

export async function createProfile(data: ProfileFormData): Promise<Profile> {
  const response = await api.post("/users/me/profile", data);
  return response.data;
}

export async function updateProfile(data: ProfileFormData): Promise<Profile> {
  const response = await api.patch("/users/me/profile", data);
  return response.data;
}

export async function uploadAvatar(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<string> {
  await validateUploadFile(file, ["JPG", "PNG"]);
  const data = new FormData();
  data.append("file", file);
  const response = await api.post<string>("/users/me/profile/avatar", data, {
    onUploadProgress: uploadProgressHandler(onProgress),
  });
  return response.data;
}

export async function deleteAvatar(): Promise<void> {
  await api.delete("/users/me/profile/avatar");
}
