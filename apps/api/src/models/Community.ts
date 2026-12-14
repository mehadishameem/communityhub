import { Schema, model, type InferSchemaType } from 'mongoose'

const L = { bn: { type: String, default: '' }, en: { type: String, default: '' } }

export const MODULE_KEYS = ['members', 'dues', 'donations', 'expenses', 'reports', 'notices', 'campaigns', 'funds', 'blood'] as const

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
    /** Fund that monthly dues go into (a fund key). Not set = the general fund. */
    duesFund: { type: String },
    /** First month (YYYY-MM) permanent members owe dues. Not set = from the month they become permanent. */
    duesFrom: { type: String },
    modules: { type: Object, default: () => Object.fromEntries(MODULE_KEYS.map((k) => [k, true])) },
    visibility: {
      contributions: { type: String, enum: ['public', 'members'], default: 'public' },
      finances: { type: String, enum: ['public', 'members'], default: 'public' },
    },
    contact: { type: Object, default: () => ({ phones: [], email: '', address: '', hours: '' }) },
    paymentMethods: { type: Array, default: () => [] },
    content: { type: Object },
    /** pending = waiting for platform approval (the owner can already set it up); rejected/closed = hidden. */
    status: { type: String, enum: ['pending', 'active', 'rejected', 'closed'], default: 'active' },
    /** Shown in the public list of communities on the CommunityHub home page. */
    listed: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId },
    reviewedAt: { type: Date },
    reviewNote: { type: String, maxlength: 500 },
    /** Custom web addresses (e.g. gunaighor.org) that open this community. Set by the platform admin. */
    domains: { type: [String], default: () => [] },
  },
  { timestamps: true, minimize: false },
)

communitySchema.index({ domains: 1 }, { unique: true, partialFilterExpression: { 'domains.0': { $exists: true } } })

export type CommunityDoc = InferSchemaType<typeof communitySchema> & { _id: import('mongoose').Types.ObjectId }
export const Community = model('Community', communitySchema)
