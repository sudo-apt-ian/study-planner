import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Shield, Trash2, UserPlus } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { useAuth } from '@/features/auth/AuthProvider';
import { apiFetch } from '@/lib/api';

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'member' | 'admin';
  createdAt: string;
}

interface AdminUsersResponse {
  users: AdminUser[];
}

interface UpdateRoleResponse {
  user: AdminUser;
}

type Role = 'member' | 'admin';

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function AdminPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);

  const usersQuery = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => {
      const res = await apiFetch<AdminUsersResponse>('/admin/users');
      return res.users;
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: Role }) => {
      const res = await apiFetch<UpdateRoleResponse>(`/admin/users/${id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      return res.user;
    },
    onMutate: async ({ id }) => {
      setPendingId(id);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<AdminUser[]>(['admin', 'users'], (old) =>
        old?.map((item) => (item.id === updated.id ? updated : item)),
      );
    },
    onSettled: () => {
      setPendingId(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiFetch<void>(`/admin/users/${id}`, { method: 'DELETE' });
    },
    onSuccess: (_data, id) => {
      queryClient.setQueryData<AdminUser[]>(['admin', 'users'], (old) =>
        old?.filter((item) => item.id !== id),
      );
      toast({ message: 'Account deleted.', tone: 'success' });
      setDeleteTarget(null);
    },
  });

  if (user?.role !== 'admin') {
    return <Navigate to="/decks" replace />;
  }

  const users = usersQuery.data ?? [];
  const adminCount = users.filter((item) => item.role === 'admin').length;
  const error =
    updateRoleMutation.error instanceof Error
      ? updateRoleMutation.error.message
      : updateRoleMutation.error
        ? 'Could not update this account.'
        : null;
  const deleteError =
    deleteMutation.error instanceof Error
      ? deleteMutation.error.message
      : deleteMutation.error
        ? 'Could not delete this account.'
        : null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-accent)]">
          Admin
        </p>
        <h1 className="mt-1 font-serif-display text-3xl text-[var(--color-ink)]">
          Account management
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--color-ink-muted)]">
          Review accounts and promote or demote members. Only admins can access this page, and
          the last admin cannot be removed.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-4 py-2.5 text-sm text-[var(--color-danger)]"
        >
          {error}
        </div>
      )}

      {deleteError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-4 py-2.5 text-sm text-[var(--color-danger)]"
        >
          {deleteError}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
            <Shield className="h-4 w-4 text-[var(--color-ink-muted)]" aria-hidden="true" />
            Accounts
          </h2>
          <span className="text-xs text-[var(--color-ink-muted)]">
            {usersQuery.isLoading ? 'Loading...' : `${users.length} total`}
          </span>
        </div>

        {usersQuery.isLoading ? (
          <div className="p-4 text-sm text-[var(--color-ink-muted)]">Loading accounts...</div>
        ) : usersQuery.error ? (
          <div className="p-4 text-sm text-[var(--color-danger)]">
            Could not load accounts. Please refresh.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-[var(--color-surface-subtle)] text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Account</th>
                  <th className="px-4 py-2.5 font-semibold">Role</th>
                  <th className="px-4 py-2.5 font-semibold">Created</th>
                  <th className="px-4 py-2.5 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {users.map((account) => (
                  <tr key={account.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[var(--color-ink)]">{account.name}</p>
                      <p className="text-xs text-[var(--color-ink-muted)]">{account.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <label className="sr-only" htmlFor={`role-${account.id}`}>
                        Role for {account.email}
                      </label>
                      <select
                        id={`role-${account.id}`}
                        value={account.role}
                        disabled={pendingId === account.id || updateRoleMutation.isPending}
                        onChange={(event) =>
                          void updateRoleMutation.mutateAsync({
                            id: account.id,
                            role: event.target.value as Role,
                          })
                        }
                        className="min-h-[38px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] disabled:opacity-60 cursor-pointer"
                      >
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--color-ink-muted)]">
                      {formatDate(account.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(account)}
                        disabled={
                          account.id === user.id ||
                          (account.role === 'admin' && adminCount <= 1)
                        }
                        title={
                          account.id === user.id
                            ? 'You cannot delete your own account'
                            : account.role === 'admin' && adminCount <= 1
                              ? 'Cannot delete the last admin'
                              : 'Delete account'
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--color-danger-border)] px-2.5 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={() => navigate('/decks')}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] cursor-pointer"
      >
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        Back to decks
      </button>

      {deleteTarget && (
        <ConfirmDialog
          title="Delete account?"
          description={`This permanently deletes ${deleteTarget.email} and their study data. This cannot be undone.`}
          confirmLabel="Delete account"
          pending={deleteMutation.isPending}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void deleteMutation.mutate(deleteTarget.id)}
        />
      )}
    </div>
  );
}