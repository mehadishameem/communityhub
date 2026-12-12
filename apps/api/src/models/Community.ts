import { Schema, model, type InferSchemaType } from 'mongoose'

const L = { bn: { type: String, default: '' }, en: { type: String, default: '' } }

export const MODULE_KEYS = ['members', 'dues', 'donations', 'expenses', 'reports', 'notices', 'campaigns', 'funds'] as const

/**
 * A community (tenant). Not tenant-scoped itself: it IS the tenant. Holds the public profile and
 * the settings admins edit (checked by Zod in the settings route before they get here).
 */
const communitySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/ },
    name: L,
    tagline: L,
    logoText: { type: String, default: '' },
    logoUrl: { type: String },
    brand: { type: String, default: '#0b5d3b' },
    accent: { type: String, default: '#e0582b' },
    locale: { type: String, enum: ['bn', 'en'], default: 'bn' },
    currency: { type: String, enum: ['BDT'], default: 'BDT' },
    /** Monthly amount for permanent members, in poisha. */
    monthlyDue: { type: Number, default: 0, min: 0 },
    modules: { type: Object, default: () => Object.fromEntries(MODULE_KEYS.map((k) => [k, true])) },
    visibility: {
      contributions: { type: String, enum: ['public', 'members'], default: 'public' },
      finances: { type: String, enum: ['public', 'members'], default: 'public' },
    },
    contact: { type: Object, default: () => ({ phones: [], email: '', address: '', hours: '' }) },
    paymentMethods: { type: Array, default: () => [] },
    content: { type: Object },
    status: { type: String, enum: ['active', 'closed'], default: 'active' },
  },
  { timestamps: true, minimize: false },
)

export type CommunityDoc = InferSchemaType<typeof communitySchema> & { _id: import('mongoose').Types.ObjectId }
export const Community = model('Community', communitySchema)
