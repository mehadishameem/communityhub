import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app.js'

const app = createApp({ APP_URL: ['https://communityhub.vercel.app'], LOG_LEVEL: 'silent', NODE_ENV: 'test' })

describe('API basics (no database)', () => {
  it('answers unknown addresses with the standard error shape', async () => {
    const res = await request(app).get('/api/v1/nope')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: { code: 'not_found', message: 'No such address' } })
  })

  it('reports the database as down on the health check', async () => {
    const res = await request(app).get('/api/v1/health')
    expect(res.status).toBe(503)
    expect(res.body).toMatchObject({ ok: false, db: 'disconnected' })
  })

  it('sends security headers and a request id, and hides Express', async () => {
    const res = await request(app).get('/api/v1/health')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['strict-transport-security']).toBeDefined()
    expect(res.headers['x-request-id']).toBeTruthy()
    expect(res.headers['x-powered-by']).toBeUndefined()
  })

  it('lets only the app itself call the API from a browser', async () => {
    const ok = await request(app).get('/api/v1/health').set('Origin', 'https://communityhub.vercel.app')
    expect(ok.headers['access-control-allow-origin']).toBe('https://communityhub.vercel.app')
    const other = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example')
    expect(other.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('rejects broken JSON with a 400, not a crash', async () => {
    const res = await request(app).post('/api/v1/health').set('Content-Type', 'application/json').send('{"oops"')
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('bad_request')
  })
})
