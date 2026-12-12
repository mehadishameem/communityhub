import { Router } from 'express'
import mongoose from 'mongoose'
import { dbState } from '../../db.js'

export const healthRouter = Router()

/** Used by Render's health check and by people checking the server is awake. */
healthRouter.get('/health', async (_req, res) => {
  const db = dbState()
  // Time of one round trip to the database: shows whether the API and the database are close.
  let dbMs: number | undefined
  if (db === 'connected') {
    const t0 = performance.now()
    await mongoose.connection.db!.admin().ping().catch(() => undefined)
    dbMs = Math.round(performance.now() - t0)
  }
  res.set('Cache-Control', 'no-store')
  res.status(db === 'connected' ? 200 : 503).json({ ok: db === 'connected', db, dbMs, version: process.env.npm_package_version ?? '0.1.0' })
})
