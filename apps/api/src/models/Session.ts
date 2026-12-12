import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * One logged-in browser. Only hashes of refresh tokens are stored. The previous hash is kept so a
 * stolen, already-used refresh token is noticed (and the session is shut).
 * MongoDB deletes the record automatically once expiresAt passes.
 */
const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    communityId: { type: Schema.Types.ObjectId, required: true },
    refreshHash: { type: String, required: true, unique: true },
    prevRefreshHash: { type: String, index: true },
    device: { type: String, default: 'Unknown device' },
    ip: { type: String },
    lastSeenAt: { type: Date, default: () => new Date() },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    revokeReason: { type: String, enum: ['logout', 'logout_others', 'password_changed', 'reuse', 'removed', 'admin'] },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export type SessionDoc = InferSchemaType<typeof sessionSchema> & { _id: Types.ObjectId; createdAt: Date }
export const Session = model('Session', sessionSchema)
