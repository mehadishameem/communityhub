import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config.js'

const good = {
  MONGODB_URI: 'mongodb+srv://u:p@cluster0.example.mongodb.net/communityhub',
  APP_URL: 'https://communityhub.vercel.app, http://localhost:5173',
  JWT_SECRET: 'x'.repeat(40),
  AUDIT_HASH_SECRET: 'y'.repeat(40),
}

describe('settings check', () => {
  it('accepts good settings and fills defaults', () => {
    const c = loadConfig(good)
    expect(c.PORT).toBe(4000)
    expect(c.APP_URL).toEqual(['https://communityhub.vercel.app', 'http://localhost:5173'])
  })

  it('names every bad or missing setting', () => {
    expect(() => loadConfig({ ...good, MONGODB_URI: 'localhost', JWT_SECRET: 'short', AUDIT_HASH_SECRET: undefined })).toThrow(
      /MONGODB_URI[\s\S]*JWT_SECRET[\s\S]*AUDIT_HASH_SECRET/,
    )
  })
})
