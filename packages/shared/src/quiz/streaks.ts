export function calculateWeeklyStreak(weekStarts: string[]): number {
  const weeks = [
    ...new Set(
      weekStarts
        .map((value) => new Date(value).toISOString().slice(0, 10))
        .sort(),
    ),
  ];

  if (weeks.length === 0) return 0;

  let streak = 1;
  for (let index = weeks.length - 1; index > 0; index -= 1) {
    const current = Date.parse(`${weeks[index]}T00:00:00.000Z`);
    const previous = Date.parse(`${weeks[index - 1]}T00:00:00.000Z`);
    if (current - previous !== 7 * 24 * 60 * 60 * 1000) break;
    streak += 1;
  }

  return streak;
}