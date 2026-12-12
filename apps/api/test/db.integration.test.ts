import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import mongoose from 'mongoose'
import { connectDb, disconnectDb } from '../src/db.js'
import { createApp } from '../src/app.js'
import { Community } from '../src/models/Community.js'

// Runs only with a real MongoDB: in GitHub Actions, or locally with TEST_MONGODB_URI set.
const uri = process.env.TEST_MONGODB_URI
const app = createApp({ APP_URL: ['http://localhost:5173'], LOG_LEVEL: 'silent', NODE_ENV: 'test' })

describe.skipIf(!uri)('with a real database', () => {
  beforeAll(async () => {
    await connectDb(uri!)
    await mongoose.connection.dropDatabase()
    await Community.syncIndexes()
    await Community.create({ slug: 'gunaighor', name: { bn: 'গুনাইঘর কমিউনিটি ফাউন্ডেশন', en: 'Gunaighor Community Foundation' }, logoText: 'GCF' })
  })
  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDb()
  })

  it('reports healthy', async () => {
    const res = await request(app).get('/api/v1/health')
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
  })

  it('serves a community’s public details by its address', async () => {
    const res = await request(app).get('/api/v1/communities/GUNAIGHOR/public')
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ slug: 'gunaighor', logoText: 'GCF', name: { en: 'Gunaighor Community Foundation' } })
  })

  it('answers 404 for a community that does not exist', async () => {
    const res = await request(app).get('/api/v1/communities/nowhere/public')
    expect(res.status).toBe(404)
    expect(res.body.error.message).toBe('Community not found')
  })

  it('refuses two communities with the same address', async () => {
    await expect(Community.create({ slug: 'gunaighor' })).rejects.toThrow(/duplicate key/)
  })
})
