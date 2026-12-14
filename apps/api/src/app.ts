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
import { exportRouter } from './modules/data/export.js'
import { bloodRouter } from './modules/data/blood.js'
import { platformRouter } from './modules/platform/routes.js'
import { accountRouter } from './modules/auth/extra.js'
import { configureMail } from './lib/mail.js'
import { configureFiles } from './lib/files.js'
import { authRouter } from './modules/auth/routes.js'
import { activityRouter } from './modules/activity/routes.js'
import { configureActivity } from './modules/activity/record.js'

/** Builds the Express app. Kept separate from server.ts so tests can use it without a port. */
export function createApp(config: Pick<Config, 'APP_URL' | 'LOG_LEVEL' | 'NODE_ENV' | 'JWT_SECRET' | 'AUDIT_HASH_SECRET'> & Partial<Pick<Config, 'TRUST_PROXY_HOPS' | 'AUTO_APPROVE_COMMUNITIES' | 'GOOGLE_CLIENT_ID' | 'BREVO_API_KEY' | 'MAIL_FROM' | 'MAIL_FROM_NAME' | 'R2_ACCOUNT_ID' | 'R2_ACCESS_KEY_ID' | 'R2_SECRET_ACCESS_KEY' | 'R2_BUCKET'>>, options: { loginLimit?: number; createLimit?: number; resetLimit?: number } = {}) {
  configureActivity(config.AUDIT_HASH_SECRET)
  configureFiles({ accountId: config.R2_ACCOUNT_ID, accessKeyId: config.R2_ACCESS_KEY_ID, secretAccessKey: config.R2_SECRET_ACCESS_KEY, bucket: config.R2_BUCKET })
  configureMail({ apiKey: config.BREVO_API_KEY, from: config.MAIL_FROM, fromName: config.MAIL_FROM_NAME })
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
      exposedHeaders: ['Content-Disposition'],
    }),
  )
  app.use(express.json({ limit: '400kb' }))
  app.use(cookieParser())
  app.use('/api/', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false }))

  // Caching. Pages everyone sees the same way (community profile, funds, appeals, notices, totals,
  // expenses, dues) may be kept by Vercel's edge for 30 seconds and served while refreshing, but
  // only for visitors who are not logged in, and only successful answers. Everything else: no-store.
  const SHARED = /^\/communities\/[^/]+\/(public|funds|campaigns|notices|reports\/summary|expenses|dues)$/
  app.use('/api/v1', (req, res, next) => {
    const shared = req.method === 'GET' && !req.get('authorization') && SHARED.test(req.path) && !('_u' in req.query)
    const json = res.json.bind(res)
    res.json = (body) => {
      if (!res.get('Cache-Control')) res.set('Cache-Control', shared && res.statusCode === 200 ? 'public, max-age=0, s-maxage=30, stale-while-revalidate=120' : 'private, no-store')
      return json(body)
    }
    next()
  })

  const v1 = express.Router()
  v1.use(healthRouter)
  v1.use(settingsRouter(config.JWT_SECRET))
  v1.use(membersRouter(config.JWT_SECRET))
  v1.use(moneyRouter(config.JWT_SECRET))
  v1.use(importRouter(config.JWT_SECRET))
  v1.use(exportRouter(config.JWT_SECRET))
  v1.use(bloodRouter(config.JWT_SECRET))
  v1.use(teamRouter({ jwtSecret: config.JWT_SECRET, production: config.NODE_ENV === 'production' }))
  v1.use(activityRouter(config.JWT_SECRET))
  v1.use(platformRouter({ jwtSecret: config.JWT_SECRET, production: config.NODE_ENV === 'production', autoApprove: config.AUTO_APPROVE_COMMUNITIES === '1', createLimit: options.createLimit }))
  v1.use(accountRouter({ jwtSecret: config.JWT_SECRET, production: config.NODE_ENV === 'production', googleClientId: config.GOOGLE_CLIENT_ID, resetLimit: options.resetLimit }))
  v1.use(authRouter({ jwtSecret: config.JWT_SECRET, production: config.NODE_ENV === 'production', appOrigins: config.APP_URL, loginLimit: options.loginLimit }))
  app.use('/api/v1', v1)

  app.use(notFoundRoute)
  app.use(errorHandler)
  return app
}
