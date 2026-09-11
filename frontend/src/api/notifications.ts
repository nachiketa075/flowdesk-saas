import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Notification } from "@/types/notification";

export async function listNotifications(
  params: { page?: number; pageSize?: number; unreadOnly?: boolean } = {},
): Promise<{ items: Notification[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<Notification[]>>("/notifications", {
    params: {
      page: params.page ?? 1,
      page_size: params.pageSize ?? 10,
      unread_only: params.unreadOnly || undefined,
    },
  });
  return { items: data.data, meta: data.meta! };
}

export async function getUnreadNotificationCount(): Promise<number> {
  const { data } = await apiClient.get<ApiSuccess<{ unread_count: number }>>("/notifications/unread-count");
  return data.data.unread_count;
}

export async function markNotificationRead(id: string): Promise<Notification> {
  const { data } = await apiClient.post<ApiSuccess<Notification>>(`/notifications/${id}/read`);
  return data.data;
}

export async function markAllNotificationsRead(): Promise<{ updated: number }> {
  const { data } = await apiClient.post<ApiSuccess<{ updated: number }>>("/notifications/read-all");
  return data.data;
}
