import { createApp } from '../src/app.js'

export const TEST_SECRET = 'test-secret-that-is-long-enough-for-hs256-ok'
export const APP_ORIGIN = 'http://localhost:5173'

export const testApp = (options: { loginLimit?: number; createLimit?: number } = { loginLimit: 1000, createLimit: 1000 }) =>
  createApp({ APP_URL: [APP_ORIGIN], LOG_LEVEL: 'silent', NODE_ENV: 'test', JWT_SECRET: TEST_SECRET, AUDIT_HASH_SECRET: 'audit-secret-for-tests-long-enough-1234' }, options)
