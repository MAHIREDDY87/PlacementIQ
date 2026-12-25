import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    globalSetup: './tests/globalSetup.js',
    // One MongoDB server is shared; every test file gets its own database, so files run in parallel.
    env: { NODE_ENV: 'test', ALLOWED_EMAIL_DOMAINS: 'college.edu', CLIENT_ORIGIN: 'http://localhost:5173' },
    testTimeout: 20000,
    hookTimeout: 60000,
    maxWorkers: 4,
  },
});
