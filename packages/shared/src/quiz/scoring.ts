export function calculateQuizPoints(isCorrect: boolean, responseTimeMs: number): number {
  if (!isCorrect) return 0;

  const elapsed = Math.max(0, Math.floor(responseTimeMs));
  return Math.max(50, 100 - Math.floor(elapsed / 1000));
}