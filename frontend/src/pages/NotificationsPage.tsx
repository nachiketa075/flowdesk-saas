import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Bell, CheckCheck, CheckCircle2, Loader2 } from "lucide-react";

import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatRelativeTime } from "@/features/notifications/formatRelativeTime";
import { NOTIFICATION_TYPE_ICON } from "@/features/notifications/typeIcons";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadNotificationCount,
} from "@/features/notifications/hooks";
import { getErrorMessage } from "@/utils/errors";
import type { Notification } from "@/types/notification";

const PAGE_SIZE = 20;

// Only entity types with a real detail route get a clickable notification --
// everything else stays readable but non-navigational rather than guessing a URL.
const ENTITY_ROUTES: Partial<Record<string, string>> = {
  product: "/products",
  order: "/orders",
  customer: "/customers",
  supplier: "/suppliers",
  invoice: "/invoices",
};

function entityHref(notification: Notification): string | null {
  if (!notification.entity_type || !notification.entity_id) return null;
  const base = ENTITY_ROUTES[notification.entity_type];
  return base ? `${base}/${notification.entity_id}` : null;
}

type Filter = "all" | "unread";

function NotificationRow({ notification, onMarkRead }: { notification: Notification; onMarkRead: (id: string) => void }) {
  const { icon: Icon, className } = NOTIFICATION_TYPE_ICON[notification.type] ?? NOTIFICATION_TYPE_ICON.SYSTEM;
  const href = entityHref(notification);

  const handleClick = () => {
    if (!notification.is_read) onMarkRead(notification.id);
  };

  const rowClassName = `flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-500 motion-reduce:transition-none dark:hover:bg-gray-800/50 ${
    notification.is_read ? "bg-transparent" : "bg-blue-50/60 dark:bg-blue-500/5"
  }`;

  const content = (
    <>
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${className}`}
      >
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span
            className={`break-words text-sm ${notification.is_read ? "font-medium text-gray-700 dark:text-gray-300" : "font-semibold text-gray-900 dark:text-gray-100"}`}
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
        <span className="mt-1 block break-words text-sm text-gray-500 dark:text-gray-400">{notification.message}</span>
        <span className="mt-1.5 block text-xs text-gray-400 dark:text-gray-500">
          {formatRelativeTime(notification.created_at)}
        </span>
      </span>
    </>
  );

  if (href) {
    return (
      <Link to={href} onClick={handleClick} className={rowClassName}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={handleClick} className={rowClassName}>
      {content}
    </button>
  );
}

function NotificationRowSkeleton() {
  return (
    <div className="flex items-start gap-3 px-5 py-4">
      <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
      <div className="flex-1">
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="mt-2 h-3 w-full max-w-sm" />
        <Skeleton className="mt-2 h-2.5 w-16" />
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch, isFetching } = useNotifications({
    page,
    pageSize: PAGE_SIZE,
    unreadOnly: filter === "unread",
  });
  const { data: unreadCount } = useUnreadNotificationCount();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items = data?.items ?? [];
  const hasUnread = (unreadCount ?? 0) > 0;

  function changeFilter(next: Filter) {
    setFilter(next);
    setPage(1);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Notifications</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Stay updated on important business activity.
          </p>
        </div>
        {hasUnread && (
          <button
            type="button"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-brand-600 transition hover:bg-brand-50 disabled:opacity-50 dark:text-brand-400 dark:hover:bg-brand-500/10"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all as read
          </button>
        )}
      </div>

      <div
        role="group"
        aria-label="Filter notifications"
        className="mt-6 inline-flex rounded-lg border border-gray-200 bg-white p-1 dark:border-gray-800 dark:bg-gray-900"
      >
        {(
          [
            { value: "all", label: "All" },
            { value: "unread", label: "Unread" },
          ] as const
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={filter === option.value}
            onClick={() => changeFilter(option.value)}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition motion-reduce:transition-none ${
              filter === option.value
                ? "bg-brand-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading && (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {[0, 1, 2, 3].map((i) => (
              <NotificationRowSkeleton key={i} />
            ))}
          </div>
        )}

        {!isLoading && isError && (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
            <AlertCircle className="h-6 w-6 text-red-500" />
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Couldn't load notifications</p>
            <p className="max-w-xs text-sm text-gray-500 dark:text-gray-400">{getErrorMessage(error)}</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-2 flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
            >
              {isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Retry
            </button>
          </div>
        )}

        {!isLoading && !isError && items.length === 0 && filter === "all" && (
          <EmptyState icon={Bell} title="No notifications yet" description="Business activity will show up here." />
        )}

        {!isLoading && !isError && items.length === 0 && filter === "unread" && (
          <EmptyState
            icon={CheckCircle2}
            title="You're all caught up"
            description="There are no unread notifications right now."
          />
        )}

        {!isLoading && !isError && items.length > 0 && (
          <div key={`${filter}-${page}`} className="divide-y divide-gray-100 opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100 dark:divide-gray-800">
            {items.map((notification) => (
              <NotificationRow key={notification.id} notification={notification} onMarkRead={(id) => markRead.mutate(id)} />
            ))}
          </div>
        )}

        {data && !isLoading && !isError && items.length > 0 && (
          <Pagination meta={data.meta} onPageChange={setPage} itemLabel="notifications" />
        )}
      </Card>
    </div>
  );
}
