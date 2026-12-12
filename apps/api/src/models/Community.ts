import { Schema, model, type InferSchemaType } from 'mongoose'

const L = { bn: { type: String, default: '' }, en: { type: String, default: '' } }

/**
 * A community (tenant). Not tenant-scoped itself: it IS the tenant. Only the public fields are
 * defined in step 1; settings, content and modules follow in step 5.
 */
const communitySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/ },
    name: L,
    tagline: L,
    logoText: { type: String, default: '' },
    brand: { type: String, default: '#0b5d3b' },
    accent: { type: String, default: '#e0582b' },
    locale: { type: String, enum: ['bn', 'en'], default: 'bn' },
    status: { type: String, enum: ['active', 'closed'], default: 'active' },
  },
  { timestamps: true },
)

export type CommunityDoc = InferSchemaType<typeof communitySchema> & { _id: import('mongoose').Types.ObjectId }
export const Community = model('Community', communitySchema)
