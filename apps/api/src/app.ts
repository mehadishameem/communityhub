import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { pinoHttp } from 'pino-http'
import { randomUUID } from 'node:crypto'
import type { Config } from './config.js'
import { errorHandler, notFoundRoute } from './lib/errors.js'
import { healthRouter } from './modules/health/routes.js'
import { settingsRouter } from './modules/data/settings.js'
import { membersRouter } from './modules/data/members.js'
import { moneyRouter } from './modules/data/money.js'
import { teamRouter } from './modules/data/team.js'
import { importRouter } from './modules/data/import.js'
import { authRouter } from './modules/auth/routes.js'
import { activityRouter } from './modules/activity/routes.js'
import { configureActivity } from './modules/activity/record.js'

/** Builds the Express app. Kept separate from server.ts so tests can use it without a port. */
export function createApp(config: Pick<Config, 'APP_URL' | 'LOG_LEVEL' | 'NODE_ENV' | 'JWT_SECRET' | 'AUDIT_HASH_SECRET'> & { TRUST_PROXY_HOPS?: number }, options: { loginLimit?: number } = {}) {
  configureActivity(config.AUDIT_HASH_SECRET)
  const app = express()
  app.disable('x-powered-by')
  // Needed for real client IPs (rate limits, activity log). The website reaches the API through
  // Vercel's /api forwarding and then Render's proxy, so production uses 2.
  app.set('trust proxy', config.TRUST_PROXY_HOPS ?? 1)

  app.use(
    pinoHttp({
      level: config.LOG_LEVEL,
      genReqId: (req, res) => {
        const id = (req.headers['x-request-id'] as string) || randomUUID()
        res.setHeader('x-request-id', id)
        return id
      },
      // Never write secrets to the logs.
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    }),
  )
  app.use(helmet())
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || config.APP_URL.includes(origin)),
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '400kb' }))
  app.use(cookieParser())
  app.use('/api/', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false }))

  const v1 = express.Router()
  v1.use(healthRouter)
  v1.use(settingsRouter(config.JWT_SECRET))
  v1.use(membersRouter(config.JWT_SECRET))
  v1.use(moneyRouter(config.JWT_SECRET))
  v1.use(importRouter(config.JWT_SECRET))
  v1.use(teamRouter({ jwtSecret: config.JWT_SECRET, production: config.NODE_ENV === 'production' }))
  v1.use(activityRouter(config.JWT_SECRET))
  v1.use(authRouter({ jwtSecret: config.JWT_SECRET, production: config.NODE_ENV === 'production', appOrigins: config.APP_URL, loginLimit: options.loginLimit }))
  app.use('/api/v1', v1)

  app.use(notFoundRoute)
  app.use(errorHandler)
  return app
}
