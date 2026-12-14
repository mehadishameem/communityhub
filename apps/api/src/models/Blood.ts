import { Schema, model, type InferSchemaType, type Types } from 'mongoose'
import { tenantPlugin } from '../lib/tenantPlugin.js'
import { clientJsonPlugin } from '../lib/clientJson.js'

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const

/**
 * Someone on the community's blood donor list. Visitors can offer to give (pending until the
 * committee checks them); the committee adds people directly or from the member list.
 */
const donorSchema = new Schema(
  {
    communityId: { type: Schema.Types.ObjectId, required: true, index: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    village: { type: String, default: '', trim: true, maxlength: 100 },
    bloodGroup: { type: String, enum: BLOOD_GROUPS, required: true },
    /** Day of the last donation (YYYY-MM-DD), or '' if not known. */
    lastDonated: { type: String, default: '' },
    /** The donor can say "not now" (ill, travelling) without leaving the list. */
    available: { type: Boolean, default: true },
    status: { type: String, enum: ['active', 'pending'], default: 'active' },
    /** Only the committee sees this. */
    note: { type: String, default: '', maxlength: 300 },
    /** Set when the donor was added from the member list. */
    memberId: { type: Schema.Types.ObjectId },
  },
  { timestamps: true },
)
donorSchema.plugin(tenantPlugin)
donorSchema.plugin(clientJsonPlugin)
donorSchema.index({ communityId: 1, phone: 1 }, { unique: true })

export type DonorDoc = InferSchemaType<typeof donorSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const BloodDonor = model('BloodDonor', donorSchema)
