import { Schema, model, type InferSchemaType, type Types } from 'mongoose'
import { tenantPlugin } from '../lib/tenantPlugin.js'

/**
 * The activity log: who did what, to which item, what changed, when, from which device.
 * Step 2 writes login events. Step 3 adds the tamper-evident hash chain, the insert-only database
 * user, and records for every other change.
 *
 * There is deliberately no update or delete code anywhere for this model.
 */
const activitySchema = new Schema(
  {
    communityId: { type: Schema.Types.ObjectId, required: true, index: true, immutable: true },
    at: { type: Date, default: () => new Date(), required: true },
    actor: {
      userId: { type: Schema.Types.ObjectId },
      name: { type: String },
      role: { type: String },
    },
    action: { type: String, required: true },
    entity: {
      type: { type: String },
      id: { type: Schema.Types.ObjectId },
      label: { type: String },
    },
    changes: [{ _id: false, field: String, before: Schema.Types.Mixed, after: Schema.Types.Mixed }],
    reason: { type: String, maxlength: 500 },
    /** Extra facts: masked login name, failure reason, new device… never secrets. */
    meta: { type: Schema.Types.Mixed },
    context: {
      ip: { type: String },
      device: { type: String },
      requestId: { type: String },
    },
    /** Set only for records that may be removed later (login records). MongoDB removes them then. */
    expireAt: { type: Date },
  },
  { versionKey: false },
)
activitySchema.plugin(tenantPlugin)
activitySchema.index({ communityId: 1, at: -1 })
activitySchema.index({ communityId: 1, 'actor.userId': 1, at: -1 })
activitySchema.index({ communityId: 1, 'entity.type': 1, 'entity.id': 1, at: -1 })
activitySchema.index({ communityId: 1, 'meta.targetUserId': 1, at: -1 })
activitySchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 })

export type ActivityDoc = InferSchemaType<typeof activitySchema> & { _id: Types.ObjectId }
export const Activity = model('Activity', activitySchema)
