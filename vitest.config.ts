import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Several tests simulate whole days on the homestead or play a game with a bot. They are
  // deterministic but slow on a shared CI runner, so the default 5 s per test is too tight.
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
