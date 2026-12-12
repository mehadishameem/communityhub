import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'

/** One error shape for every failure: { error: { code, message, fields? } }. */
export class AppError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string>
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
  }
}

export const badRequest = (message: string, fields?: Record<string, string>) => new AppError(400, 'validation', message, fields)
export const unauthorized = (message = 'Please log in') => new AppError(401, 'unauthorized', message)
export const forbidden = (message = 'You do not have permission to do this') => new AppError(403, 'forbidden', message)
export const notFound = (message = 'Not found') => new AppError(404, 'not_found', message)

export const notFoundRoute: RequestHandler = (_req, _res, next) => next(notFound('No such address'))

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    const fields = Object.fromEntries(err.issues.map((i) => [i.path.join('.'), i.message]))
    res.status(400).json({ error: { code: 'validation', message: 'Some fields are not valid', fields } })
    return
  }
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.fields } })
    return
  }
  // Body too large or broken JSON from express.json()
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500
  if (status < 500) {
    res.status(status).json({ error: { code: 'bad_request', message: err.expose ? err.message : 'Bad request' } })
    return
  }
  req.log?.error({ err }, 'unhandled error')
  // Never leak internals (stack traces, query text) to the client.
  res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong. Please try again.' } })
}
