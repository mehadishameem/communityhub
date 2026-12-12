import { Schema, model, type InferSchemaType, type Types } from 'mongoose'
import { tenantPlugin } from '../lib/tenantPlugin.js'
import { clientJsonPlugin } from '../lib/clientJson.js'

/**
 * A member of the community (not necessarily someone who logs in).
 * permanent = pays the monthly amount; supporter = gives whenever they can.
 */
const memberSchema = new Schema(
  {
    communityId: { type: Schema.Types.ObjectId, required: true, index: true, immutable: true },
    memberNo: { type: String, default: '' },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, default: '', trim: true, maxlength: 20 },
    village: { type: String, default: '', trim: true, maxlength: 100 },
    bloodGroup: { type: String, default: '', maxlength: 5 },
    type: { type: String, enum: ['permanent', 'supporter'], default: 'permanent' },
    joinedAt: { type: String, required: true },
    /** First day monthly dues apply (set when a supporter becomes permanent, or an inactive member returns). */
    duesSince: { type: String },
    status: { type: String, enum: ['active', 'inactive', 'pending'], default: 'active' },
    /** Where an imported record came from (old site), so an import can run again safely. */
    legacyId: { type: String },
  },
  { timestamps: true },
)
memberSchema.index({ communityId: 1, legacyId: 1 }, { unique: true, partialFilterExpression: { legacyId: { $type: 'string' } } })
memberSchema.plugin(tenantPlugin)
memberSchema.plugin(clientJsonPlugin)
memberSchema.index({ communityId: 1, memberNo: 1 }, { unique: true, partialFilterExpression: { memberNo: { $gt: '' } } })

export type MemberDoc = InferSchemaType<typeof memberSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Member = model('Member', memberSchema)

/** One month's amount owed by a permanent member. */
const dueSchema = new Schema(
  {
    communityId: { type: Schema.Types.ObjectId, required: true, index: true, immutable: true },
    memberId: { type: Schema.Types.ObjectId, required: true },
    year: { type: Number, required: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['due', 'paid', 'waived'], default: 'due' },
    /** Why a month was waived, or its amount changed. */
    note: { type: String, maxlength: 300 },
    /** Added ahead of time because the member paid in advance. */
    advance: { type: Boolean },
  },
  { timestamps: true },
)
dueSchema.plugin(tenantPlugin)
dueSchema.plugin(clientJsonPlugin)
dueSchema.index({ communityId: 1, memberId: 1, year: 1, month: 1 }, { unique: true })
dueSchema.index({ communityId: 1, year: 1, month: 1 })

export type DueDoc = InferSchemaType<typeof dueSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Due = model('Due', dueSchema)
