import type { AdminUser, AdminUsersPage } from "@/types/admin";
import api from "./client";
import type { UserRole } from "@/types/auth";

export async function getAdminUsers(params: {
  page: number;
  limit: number;
  search?: string;
}): Promise<AdminUsersPage> {
  const response = await api.get<AdminUsersPage>("/admin/users", { params });
  return response.data;
}

export async function getAdminUser(userId: number): Promise<AdminUser> {
  const response = await api.get<AdminUser>(`/admin/users/${userId}`);
  return response.data;
}

export async function updateUser(
  userId: number,
  data: { username: string; fullName: string },
): Promise<AdminUser> {
  const response = await api.patch<AdminUser>(`/admin/users/${userId}`, data);
  return response.data;
}

export async function updateUserRole(
  userId: number,
  role: UserRole,
): Promise<AdminUser> {
  const response = await api.patch<AdminUser>(`/admin/users/${userId}/role`, {
    role,
  });
  return response.data;
}

export async function deleteUser(userId: number): Promise<void> {
  await api.delete(`/admin/users/${userId}`);
}
