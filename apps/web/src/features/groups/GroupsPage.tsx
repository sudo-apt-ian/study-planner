import { Users, Plus, Ticket, ArrowRight, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  useCreateGroup,
  useGroups,
  useJoinGroup,
} from './groupsApi';

function errorMessage(error: Error | null, fallback: string): string {
  return error?.message ?? fallback;
}

export function GroupsPage() {
  const navigate = useNavigate();
  const groupsQuery = useGroups();
  const createGroup = useCreateGroup();
  const joinGroup = useJoinGroup();
  const [searchParams] = useSearchParams();

  const [groupName, setGroupName] = useState('');
  const [inviteCode, setInviteCode] = useState(
    searchParams.get('invite') ?? '',
  );

  const groups = groupsQuery.data ?? [];
  const mutationError = createGroup.error ?? joinGroup.error;

  function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = groupName.trim();
    if (!name) return;
    createGroup.mutate(name, {
      onSuccess: (detail) => navigate(`/groups/${detail.group.id}`),
    });
  }

  function handleJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = inviteCode.trim();
    if (!code) return;
    joinGroup.mutate(code, {
      onSuccess: (detail) => navigate(`/groups/${detail.group.id}`),
    });
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl text-[var(--color-ink)]">Groups</h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Invite study partners and run live timed quizzes together.
          </p>
        </div>
      </header>

      {mutationError ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
        >
          {errorMessage(mutationError, 'Could not create or join a group')}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section
          aria-labelledby="create-group-heading"
          className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6"
        >
          <h2
            id="create-group-heading"
            className="flex items-center gap-2 text-lg font-semibold text-[var(--color-ink)]"
          >
            <Plus className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
            Create a group
          </h2>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            Start a study group and share the invite code with everyone who wants to join.
          </p>
          <form onSubmit={handleCreate} className="mt-4 space-y-3">
            <label
              htmlFor="group-name"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              Group name
            </label>
            <input
              id="group-name"
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              maxLength={120}
              placeholder="e.g. Thursday CS Study"
              className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              required
            />
            <button
              type="submit"
              disabled={createGroup.isPending || groupName.trim().length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
            >
              {createGroup.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              Create group
            </button>
          </form>
        </section>

        <section
          aria-labelledby="join-group-heading"
          className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6"
        >
          <h2
            id="join-group-heading"
            className="flex items-center gap-2 text-lg font-semibold text-[var(--color-ink)]"
          >
            <Ticket className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
            Join with a code
          </h2>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            Enter the 8-character invite code from someone already in the group.
          </p>
          <form onSubmit={handleJoin} className="mt-4 space-y-3">
            <label
              htmlFor="invite-code"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              Invite code
            </label>
            <input
              id="invite-code"
              value={inviteCode}
              onChange={(event) =>
                setInviteCode(
                  event.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8),
                )
              }
              placeholder="ABCD1234"
              maxLength={8}
              className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 font-mono text-sm tracking-widest text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              required
            />
            <button
              type="submit"
              disabled={joinGroup.isPending || inviteCode.trim().length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
            >
              {joinGroup.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              )}
              Join group
            </button>
          </form>
        </section>
      </div>

      <section aria-labelledby="your-groups-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="your-groups-heading"
            className="text-xl font-semibold text-[var(--color-ink)]"
          >
            Your groups
          </h2>
          <span className="text-sm text-[var(--color-ink-muted)]">
            {groups.length} {groups.length === 1 ? 'group' : 'groups'}
          </span>
        </div>

        {groupsQuery.isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-40 animate-pulse rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]"
              />
            ))}
          </div>
        ) : groupsQuery.isError ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
          >
            Could not load your groups. Please check your connection and try again.
          </div>
        ) : groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-10 text-center">
            <Users className="mx-auto h-8 w-8 text-[var(--color-ink-muted)]" aria-hidden="true" />
            <h3 className="mt-4 text-lg font-semibold text-[var(--color-ink)]">
              No groups yet
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-ink-muted)]">
              Create a group to start inviting friends and running group quizzes.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {groups.map((group) => (
              <Link
                key={group.id}
                to={`/groups/${group.id}`}
                className="group rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 transition hover:border-[var(--color-accent)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-semibold text-[var(--color-ink)]">
                      {group.name}
                    </h3>
                    <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
                      {group.memberCount} members
                      <span className="mx-1">·</span>
                      {group.myRole === 'owner' ? 'You host' : 'Member'}
                    </p>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-[var(--color-ink-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--color-accent)]"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-4 text-xs font-medium uppercase tracking-wider text-[var(--color-accent)]">
                  Open group
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}