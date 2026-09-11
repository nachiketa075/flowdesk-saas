import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as notificationsApi from "@/api/notifications";

export function useNotifications(params: { page?: number; pageSize?: number; unreadOnly?: boolean } = {}, enabled = true) {
  return useQuery({
    queryKey: ["notifications", "list", params],
    queryFn: () => notificationsApi.listNotifications(params),
    enabled,
  });
}

export function useUnreadNotificationCount(enabled = true) {
  return useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: notificationsApi.getUnreadNotificationCount,
    enabled,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markNotificationRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markAllNotificationsRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
}
