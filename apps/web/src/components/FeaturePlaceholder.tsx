interface FeaturePlaceholderProps {
  title: string;
  milestone: string;
  description: string;
}

export function FeaturePlaceholder({ title, milestone, description }: FeaturePlaceholderProps) {
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
          {milestone}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">{title}</h1>
      </div>
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 text-sm text-[var(--color-ink-muted)]">
        {description}
      </div>
    </section>
  );
}
