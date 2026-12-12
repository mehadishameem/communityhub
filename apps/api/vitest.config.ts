import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // Tests that need a real database run only when TEST_MONGODB_URI is set (CI starts a MongoDB service).
    testTimeout: 15000,
    // Database tests share one test database, so test files run one after another.
    fileParallelism: false,
    // Refuses to run database tests against a database whose name doesn't end in _test.
    setupFiles: ['./test/guard.ts'],
  },
})
