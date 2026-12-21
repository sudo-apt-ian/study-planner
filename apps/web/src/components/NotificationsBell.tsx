import { Bell, CheckCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/features/notifications/notificationsApi';

interface NotificationsBellProps {
  compact?: boolean;
  align?: 'left' | 'right';
}

export function NotificationsBell({
  compact = false,
  align = 'left',
}: NotificationsBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const notificationsQuery = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    () =>
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported',
  );
  const seenIds = useRef(new Set<string>());
  const initialized = useRef(false);

  useEffect(() => {
    const items = notificationsQuery.data?.notifications ?? [];
    if (!initialized.current) {
      for (const item of items) seenIds.current.add(item.id);
      initialized.current = true;
      return;
    }
    if (permission !== 'granted' || document.visibilityState !== 'visible') return;

    for (const item of items) {
      if (seenIds.current.has(item.id) || item.readAt) continue;
      seenIds.current.add(item.id);
      try {
        new Notification(item.title, { body: item.body });
      } catch {
        // Notification creation can fail in embedded contexts; the bell still works.
      }
    }
  }, [notificationsQuery.data, permission]);

  function enableNotifications(): void {
    if (!('Notification' in window)) return;
    Notification.requestPermission().then((next) => setPermission(next));
  }

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function handleMarkRead(id: string): void {
    markRead.mutate(id);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        className={
          compact
            ? 'relative flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--color-border)] text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer'
            : 'relative flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer'
        }
      >
        <span className="flex items-center gap-3">
          <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!compact && <span>Notifications</span>}
        </span>

        {unreadCount > 0 ? (
          <span
            className={
              compact
                ? 'absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--color-danger)] px-1 text-[10px] font-bold text-white'
                : 'grid h-5 min-w-5 place-items-center rounded-full bg-[var(--color-danger)] px-1.5 text-[11px] font-bold text-white'
            }
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          className={`absolute top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] shadow-xl ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">Notifications</h2>
            <button
              type="button"
              onClick={() => markAll.mutate()}
              disabled={markAll.isPending || unreadCount === 0}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-2 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </button>
            {permission === 'granted' ? (
              <span className="text-[10px] font-medium text-[var(--color-ink-muted)]">
                Desktop alerts on
              </span>
            ) : permission === 'denied' ? (
              <span className="text-[10px] font-medium text-[var(--color-danger)]">
                Alerts blocked
              </span>
            ) : (
              <button
                type="button"
                onClick={enableNotifications}
                className="rounded-md px-2 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
              >
                {permission === 'unsupported'
                  ? 'Alerts unavailable'
                  : 'Enable alerts'}
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {notificationsQuery.isLoading ? (
              <p className="p-4 text-sm text-[var(--color-ink-muted)]">Loading notifications…</p>
            ) : notificationsQuery.isError ? (
              <p className="p-4 text-sm text-[var(--color-danger)]">
                Could not load notifications.
              </p>
            ) : (notificationsQuery.data?.notifications.length ?? 0) === 0 ? (
              <p className="p-4 text-sm text-[var(--color-ink-muted)]">You’re all caught up.</p>
            ) : (
              notificationsQuery.data?.notifications.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => {
                    handleMarkRead(notification.id);
                    setOpen(false);
                  }}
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
