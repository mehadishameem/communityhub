import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/** A 6-digit password-reset code sent by email. Only its hash is stored; MongoDB deletes it after expiry. */
const resetCodeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    communityId: { type: Schema.Types.ObjectId, required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)
resetCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export type ResetCodeDoc = InferSchemaType<typeof resetCodeSchema> & { _id: Types.ObjectId; createdAt: Date }
export const ResetCode = model('ResetCode', resetCodeSchema)
