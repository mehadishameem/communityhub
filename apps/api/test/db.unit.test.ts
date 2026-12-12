import { describe, expect, it } from 'vitest'
import { databaseName } from '../src/db.js'

describe('database name', () => {
  it('uses the name in the connection string', () => {
    expect(databaseName('mongodb+srv://u:p@c.x.mongodb.net/communityhub?retryWrites=true')).toBe('communityhub')
    expect(databaseName('mongodb://localhost:27017/communityhub_test?replicaSet=rs0')).toBe('communityhub_test')
  })
  it('falls back to "communityhub" instead of MongoDB\'s "test"', () => {
    expect(databaseName('mongodb+srv://u:p@c.x.mongodb.net/?retryWrites=true&w=majority')).toBe('communityhub')
    expect(databaseName('mongodb+srv://u:p@c.x.mongodb.net')).toBe('communityhub')
  })
})
