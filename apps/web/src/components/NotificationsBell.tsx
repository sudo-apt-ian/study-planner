import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/features/notifications/notificationsApi';

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const notificationsQuery = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  function handleMarkRead(id: string): void {
    markRead.mutate(id);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        className="relative inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--color-danger)] px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute left-0 top-full z-30 mt-2 w-80 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">
              Notifications
            </h2>
            <button
              type="button"
              onClick={() => markAll.mutate()}
              disabled={markAll.isPending || unreadCount === 0}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:underline disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </button>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {notificationsQuery.isLoading ? (
              <p className="p-4 text-sm text-[var(--color-ink-muted)]">
                Loading notifications…
              </p>
            ) : notificationsQuery.isError ? (
              <p className="p-4 text-sm text-[var(--color-danger)]">
                Could not load notifications.
              </p>
            ) : (notificationsQuery.data?.notifications.length ?? 0) === 0 ? (
              <p className="p-4 text-sm text-[var(--color-ink-muted)]">
                You’re all caught up.
              </p>
            ) : (
              notificationsQuery.data?.notifications.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => handleMarkRead(notification.id)}
                  className={`flex w-full flex-col gap-1 border-b border-[var(--color-border)] px-4 py-3 text-left last:border-b-0 hover:bg-[var(--color-surface)] cursor-pointer ${
                    notification.readAt ? '' : 'bg-[var(--color-accent-soft)]'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--color-ink)]">
                      {notification.title}
                    </span>
                    {notification.readAt ? null : (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--color-accent)]" />
                    )}
                  </span>
                  <span className="text-xs text-[var(--color-ink-muted)]">
                    {notification.body}
                  </span>
                  <span className="text-[10px] uppercase tracking-wide text-[var(--color-ink-muted)]">
                    {new Date(notification.createdAt).toLocaleString()}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}