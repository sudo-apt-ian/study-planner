import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
  fileURLToPath(new URL('./QuizRoom.tsx', import.meta.url)),
  'utf8',
);

const firstEarlyReturn = source.indexOf('if (stateQuery.isLoading)');

describe('QuizRoom hook order', () => {
  it('keeps all hooks before the loading early return', () => {
    expect(firstEarlyReturn).toBeGreaterThan(-1);

    const afterEarlyReturn = source.slice(firstEarlyReturn);
    const hooksAfter = /\buse[A-Z][A-Za-z0-9_]*\s*\(/.test(afterEarlyReturn);
    expect(hooksAfter).toBe(false);
  });
});