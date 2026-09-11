import { useEffect, useRef, useState } from "react";
import { AlertCircle, Bell, CheckCheck, CheckCircle2, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";

import { Dropdown } from "@/components/ui/Dropdown";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/utils/errors";
import { formatRelativeTime } from "./formatRelativeTime";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications, useUnreadNotificationCount } from "./hooks";
import { NOTIFICATION_TYPE_ICON } from "./typeIcons";
import type { Notification } from "@/types/notification";

const PANEL_PAGE_SIZE = 10;

function formatBadgeCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}

function NotificationItem({ notification, onMarkRead }: { notification: Notification; onMarkRead: (id: string) => void }) {
  const { icon: Icon, className } = NOTIFICATION_TYPE_ICON[notification.type] ?? NOTIFICATION_TYPE_ICON.SYSTEM;

  return (
    <button
      type="button"
      onClick={() => {
        if (!notification.is_read) onMarkRead(notification.id);
      }}
      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-gray-50 dark:hover:bg-gray-800/60 ${
        notification.is_read ? "bg-transparent" : "bg-blue-50/60 dark:bg-blue-500/5"
      }`}
    >
      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${className}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span
            className={`truncate text-sm ${notification.is_read ? "font-medium text-gray-700 dark:text-gray-300" : "font-semibold text-gray-900 dark:text-gray-100"}`}
          >
            {notification.title}
          </span>
          {!notification.is_read && (
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600 transition-opacity motion-reduce:transition-none dark:bg-brand-400"
            />
          )}
          {!notification.is_read && <span className="sr-only">(unread)</span>}
        </span>
        <span className="mt-0.5 block break-words text-xs text-gray-500 dark:text-gray-400">{notification.message}</span>
        <span className="mt-1 block text-[11px] text-gray-400 dark:text-gray-500">
          {formatRelativeTime(notification.created_at)}
        </span>
      </span>
    </button>
  );
}

function NotificationPanel({ onClose }: { onClose: () => void }) {
  const { data, isLoading, isError, error, refetch, isFetching } = useNotifications({ pageSize: PANEL_PAGE_SIZE });
  const { data: unreadCount } = useUnreadNotificationCount();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items = data?.items ?? [];
  const hasUnread = (unreadCount ?? 0) > 0;

  return (
    <div className="-my-1 flex w-80 max-w-[calc(100vw-2rem)] flex-col opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100 sm:w-96">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Notifications</h3>
        {hasUnread && (
          <button
            type="button"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
            className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 disabled:opacity-50 dark:text-brand-400 dark:hover:text-brand-300"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all as read
          </button>
        )}
      </div>

      <div className="max-h-96 overflow-y-auto">
        {isLoading && (
          <div className="flex flex-col gap-4 px-4 py-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-start gap-3">
                <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                <div className="flex-1 flex-col gap-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="mt-2 h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && isError && (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <AlertCircle className="h-5 w-5 text-red-500" />
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">Couldn't load notifications</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{getErrorMessage(error)}</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
            >
              {isFetching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Try again"}
            </button>
          </div>
        )}

        {!isLoading && !isError && items.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-500 dark:bg-emerald-500/10">
              <CheckCircle2 className="h-4 w-4" />
            </span>
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">You're all caught up</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">No notifications right now.</p>
          </div>
        )}

        {!isLoading &&
          !isError &&
          items.length > 0 &&
          items.map((notification) => (
            <NotificationItem key={notification.id} notification={notification} onMarkRead={(id) => markRead.mutate(id)} />
          ))}
      </div>

      <div className="border-t border-gray-100 px-4 py-2.5 text-center dark:border-gray-800">
        <Link
          to="/notifications"
          onClick={onClose}
          className="text-xs font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
        >
          View all notifications
        </Link>
      </div>
    </div>
  );
}

export function NotificationBell() {
  const { hasPermission } = useAuth();
  const canView = hasPermission("notifications:read");
  const { data: unreadCount } = useUnreadNotificationCount(canView);
  const previousCount = useRef<number | undefined>(unreadCount);
  const [ringKey, setRingKey] = useState(0);

  useEffect(() => {
    if (typeof unreadCount === "number" && typeof previousCount.current === "number" && unreadCount > previousCount.current) {
      setRingKey((key) => key + 1);
    }
    previousCount.current = unreadCount;
  }, [unreadCount]);

  if (!canView) return null;

  const badgeLabel = unreadCount && unreadCount > 0 ? formatBadgeCount(unreadCount) : null;

  return (
    <Dropdown
      trigger={({ toggle }) => (
        <button
          onClick={toggle}
          className="relative rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
          aria-label={badgeLabel ? `Notifications, ${unreadCount} unread` : "Notifications"}
        >
          <Bell key={ringKey} className={ringKey > 0 ? "h-[18px] w-[18px] motion-safe:animate-bell-ring" : "h-[18px] w-[18px]"} />
          {badgeLabel && (
            <span
              key={badgeLabel}
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100"
            >
              {badgeLabel}
            </span>
          )}
        </button>
      )}
    >
      {(close) => <NotificationPanel onClose={close} />}
    </Dropdown>
  );
}
