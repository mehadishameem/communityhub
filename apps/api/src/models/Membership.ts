import { Schema, model, type InferSchemaType, type Types } from 'mongoose'
import { tenantPlugin } from '../lib/tenantPlugin.js'
import { ROLES } from '../lib/permissions.js'

/** A person's role in one community. Roles are per community, never global. */
const membershipSchema = new Schema(
  {
    communityId: { type: Schema.Types.ObjectId, required: true, index: true, immutable: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ROLES, required: true },
    memberId: { type: Schema.Types.ObjectId },
    status: { type: String, enum: ['active', 'invited', 'removed'], default: 'active' },
    invitedBy: { type: Schema.Types.ObjectId },
    invitedAt: { type: Date },
    removedAt: { type: Date },
    /** Open invite or reset link: only its SHA-256 is stored. */
    inviteHash: { type: String },
    inviteExpiresAt: { type: Date },
    invitePurpose: { type: String, enum: ['invite', 'reset'] },
  },
  { timestamps: true },
)
membershipSchema.plugin(tenantPlugin)
membershipSchema.index({ communityId: 1, userId: 1 }, { unique: true })
membershipSchema.index({ communityId: 1, inviteHash: 1 }, { sparse: true })

export type MembershipDoc = InferSchemaType<typeof membershipSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Membership = model('Membership', membershipSchema)
