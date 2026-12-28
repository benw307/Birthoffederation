import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/**/*.test.ts'],
    // games of hundreds of turns and thousands of battles
    testTimeout: 600_000
  }
});
