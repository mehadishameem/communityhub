import type { Request } from 'express'
import type { Types } from 'mongoose'
import { Activity } from '../../models/Activity.js'
import { describeDevice } from '../../lib/identity.js'

const DAY = 24 * 60 * 60 * 1000
/** How long each kind of record is kept (see the backend plan, section 7.4). Missing = forever. */
const RETENTION_DAYS: Record<string, number> = {
  'auth.login_failed': 90,
  'auth.login': 365,
  'auth.logout': 365,
  'auth.refresh_reuse': 365,
  'auth.sessions_revoked': 365,
  'auth.session_revoked': 365,
}

export interface ActivityInput {
  communityId: Types.ObjectId
  action: string
  actor?: { userId?: Types.ObjectId; name?: string; role?: string }
  entity?: { type: string; id?: Types.ObjectId; label?: string }
  changes?: { field: string; before: unknown; after: unknown }[]
  reason?: string
  meta?: Record<string, unknown>
}

/** Writes one activity record with the request's device, IP and id attached. */
export async function recordActivity(req: Request, input: ActivityInput) {
  const days = RETENTION_DAYS[input.action]
  await Activity.create({
    ...input,
    context: { ip: req.ip, device: describeDevice(req.get('user-agent')), requestId: String(req.id ?? '') },
    expireAt: days ? new Date(Date.now() + days * DAY) : undefined,
  })
}
