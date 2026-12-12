import { Router } from 'express'
import { dbState } from '../../db.js'

export const healthRouter = Router()

/** Used by Render's health check and by people checking the server is awake. */
healthRouter.get('/health', (_req, res) => {
  const db = dbState()
  res.status(db === 'connected' ? 200 : 503).json({ ok: db === 'connected', db, version: process.env.npm_package_version ?? '0.1.0' })
})
