import { Schema, model, type InferSchemaType, type Types } from 'mongoose'
import { tenantPlugin } from '../lib/tenantPlugin.js'
import { AppError } from '../lib/errors.js'

/**
 * The activity log: who did what, to which item, what changed (before → after), why, when and
 * from which device.
 *
 * Permanent records (everything except login records) are numbered per community (`seq`) and
 * chained: each stores the previous record's hash and its own HMAC hash. Changing or removing any
 * record directly in the database breaks the chain, which the integrity check reports.
 *
 * Login records expire (see retention) and are therefore not part of the chain.
 *
 * Nothing in the app can update or delete a record: the hooks below refuse it.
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
    group: { type: String, required: true },
    entity: {
      type: { type: String },
      id: { type: Schema.Types.ObjectId },
      label: { type: String },
    },
    changes: [{ _id: false, field: String, before: Schema.Types.Mixed, after: Schema.Types.Mixed }],
    /** Full record before / after the change (secrets removed), for the detail view. */
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
    reason: { type: String, maxlength: 500 },
    /** Extra facts: masked login name, failure reason, new device… never secrets. */
    meta: { type: Schema.Types.Mixed },
    context: {
      ip: { type: String },
      device: { type: String },
      requestId: { type: String },
    },
    seq: { type: Number },
    prevHash: { type: String },
    hash: { type: String },
    /** Set only for records that may be removed later (login records). MongoDB removes them then. */
    expireAt: { type: Date },
  },
  { versionKey: false },
)
activitySchema.plugin(tenantPlugin)
activitySchema.index({ communityId: 1, at: -1 })
activitySchema.index({ communityId: 1, group: 1, at: -1 })
activitySchema.index({ communityId: 1, 'actor.userId': 1, at: -1 })
activitySchema.index({ communityId: 1, 'entity.type': 1, 'entity.id': 1, at: -1 })
activitySchema.index({ communityId: 1, 'meta.targetUserId': 1, at: -1 })
activitySchema.index({ communityId: 1, seq: 1 }, { unique: true, partialFilterExpression: { seq: { $type: 'number' } } })
activitySchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 })

export class ActivityImmutable extends AppError {
  constructor() {
    super(500, 'activity_immutable', 'Activity records cannot be changed or deleted')
  }
}

const refuse = () => {
  throw new ActivityImmutable()
}
for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace', 'deleteOne', 'deleteMany', 'findOneAndDelete'] as const) {
  activitySchema.pre(op, refuse)
}
activitySchema.pre('save', function () {
  if (!this.isNew) refuse()
})
activitySchema.pre('deleteOne', { document: true, query: false }, refuse)
activitySchema.pre('bulkWrite', refuse)

export type ActivityDoc = InferSchemaType<typeof activitySchema> & { _id: Types.ObjectId }
export const Activity = model('Activity', activitySchema)

/** The head of each community's chain: last number and last hash. */
const chainSchema = new Schema({ _id: { type: Schema.Types.ObjectId }, seq: { type: Number, required: true }, headHash: { type: String, required: true } }, { versionKey: false })
export const ActivityChain = model('ActivityChain', chainSchema)
