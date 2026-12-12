import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A person. Not tied to one community: the same person can be treasurer in one community and a
 * member in another (see Membership). Phone and email are stored normalised.
 */
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, match: /^01[3-9]\d{8}$/ },
    email: { type: String, lowercase: true, trim: true, maxlength: 200 },
    passwordHash: { type: String, select: false },
    googleId: { type: String },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    /** Runs CommunityHub itself: approves new communities. Set only by the make-platform-admin script. */
    isPlatformAdmin: { type: Boolean, default: false },
    failedLogins: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    passwordChangedAt: { type: Date },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
)
// Unique only when present (many people have no email).
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } })
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } })
userSchema.index({ googleId: 1 }, { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } })

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId }
export const User = model('User', userSchema)
