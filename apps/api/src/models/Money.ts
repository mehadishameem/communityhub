import { Schema, model, type InferSchemaType, type Types } from 'mongoose'
import { tenantPlugin } from '../lib/tenantPlugin.js'
import { clientJsonPlugin } from '../lib/clientJson.js'

/** cash, mobile banking, bank. bkash and nagad are older records, shown as mobile banking. */
const METHODS = ['cash', 'mobile', 'bank', 'bkash', 'nagad'] as const
const cid = { type: Schema.Types.ObjectId, required: true, index: true, immutable: true }
/** Amounts are whole poisha. */
const money = { type: Number, required: true, min: 1, validate: Number.isInteger }

/** Monthly dues paid by a member. A member's own report stays "submitted" until approved. */
const paymentSchema = new Schema(
  {
    communityId: cid,
    memberId: { type: Schema.Types.ObjectId, required: true },
    dueIds: [{ type: Schema.Types.ObjectId }],
    amount: money,
    method: { type: String, enum: METHODS, default: 'cash' },
    txnRef: { type: String, default: '', maxlength: 60 },
    status: { type: String, enum: ['submitted', 'approved', 'rejected', 'reversed'], required: true },
    fund: { type: String, default: 'general' },
    paidAt: { type: String, required: true },
    recordedBy: { type: String, default: '' },
    decidedBy: { type: String },
    /** Why a confirmed payment was taken back (wrong member, wrong months, money never arrived). */
    reverseReason: { type: String, maxlength: 300 },
    reversedBy: { type: String },
  },
  { timestamps: true },
)
paymentSchema.plugin(tenantPlugin)
paymentSchema.plugin(clientJsonPlugin)
paymentSchema.index({ communityId: 1, status: 1, paidAt: -1 })
paymentSchema.index({ communityId: 1, memberId: 1 })
export type PaymentDoc = InferSchemaType<typeof paymentSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Payment = model('Payment', paymentSchema)

/** A one-time gift. Gifts reported on the public site stay "submitted" until a treasurer confirms. */
const donationSchema = new Schema(
  {
    communityId: cid,
    donorName: { type: String, required: true, maxlength: 100 },
    memberId: { type: Schema.Types.ObjectId },
    phone: { type: String, maxlength: 20 },
    note: { type: String, maxlength: 500 },
    txnRef: { type: String, maxlength: 60 },
    amount: money,
    campaignId: { type: Schema.Types.ObjectId },
    fund: { type: String, default: 'general' },
    method: { type: String, enum: METHODS, default: 'cash' },
    date: { type: String, required: true },
    anonymous: { type: Boolean, default: false },
    pledgeId: { type: Schema.Types.ObjectId },
    status: { type: String, enum: ['submitted', 'approved', 'rejected', 'reversed'], default: 'approved' },
    recordedBy: { type: String },
    decidedBy: { type: String },
    reverseReason: { type: String, maxlength: 300 },
    reversedBy: { type: String },
    legacyId: { type: String },
  },
  { timestamps: true },
)
donationSchema.index({ communityId: 1, legacyId: 1 }, { unique: true, partialFilterExpression: { legacyId: { $type: 'string' } } })
donationSchema.plugin(tenantPlugin)
donationSchema.plugin(clientJsonPlugin)
donationSchema.index({ communityId: 1, status: 1, date: -1 })
donationSchema.index({ communityId: 1, campaignId: 1 })
export type DonationDoc = InferSchemaType<typeof donationSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Donation = model('Donation', donationSchema)

/** A promise to give. Counts as income only when money arrives (as donations with pledgeId). */
const pledgeSchema = new Schema(
  {
    communityId: cid,
    donorName: { type: String, required: true, maxlength: 100 },
    memberId: { type: Schema.Types.ObjectId },
    phone: { type: String, maxlength: 20 },
    amount: money,
    paid: { type: Number, default: 0, min: 0 },
    campaignId: { type: Schema.Types.ObjectId },
    fund: { type: String, default: 'general' },
    dueDate: { type: String },
    createdAt: { type: String, required: true },
    status: { type: String, enum: ['pending', 'partial', 'paid', 'cancelled'], default: 'pending' },
    note: { type: String, maxlength: 500 },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
)
pledgeSchema.plugin(tenantPlugin)
pledgeSchema.plugin(clientJsonPlugin)
export type PledgeDoc = InferSchemaType<typeof pledgeSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Pledge = model('Pledge', pledgeSchema)

const expenseSchema = new Schema(
  {
    communityId: cid,
    title: { type: String, required: true, maxlength: 150 },
    date: { type: String, required: true },
    description: { type: String, default: '', maxlength: 2000 },
    amount: money,
    category: { type: String, default: 'Other', maxlength: 60 },
    fund: { type: String, default: 'general' },
    receiptName: { type: String, maxlength: 200 },
    /** A receipt file is stored (see Receipt). */
    hasReceipt: { type: Boolean, default: false },
    createdBy: { type: String, default: '' },
    legacyId: { type: String },
  },
  { timestamps: true },
)
expenseSchema.index({ communityId: 1, legacyId: 1 }, { unique: true, partialFilterExpression: { legacyId: { $type: 'string' } } })
expenseSchema.plugin(tenantPlugin)
expenseSchema.plugin(clientJsonPlugin)
expenseSchema.index({ communityId: 1, date: -1 })
export type ExpenseDoc = InferSchemaType<typeof expenseSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Expense = model('Expense', expenseSchema)

/** A named pot of money (খাত). `key` is what money records point to; "general" always exists. */
const fundSchema = new Schema(
  {
    communityId: cid,
    key: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
  },
  { timestamps: true },
)
fundSchema.plugin(tenantPlugin)
fundSchema.plugin(clientJsonPlugin)
fundSchema.index({ communityId: 1, key: 1 }, { unique: true })
export type FundDoc = InferSchemaType<typeof fundSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Fund = model('Fund', fundSchema)

/** An appeal (সহায়তা আহ্বান). "raised" is worked out from confirmed gifts, never stored. */
const campaignSchema = new Schema(
  {
    communityId: cid,
    title: { type: String, required: true, maxlength: 150 },
    description: { type: String, default: '', maxlength: 2000 },
    goal: money,
    endsAt: { type: String, required: true },
    closed: { type: Boolean, default: false },
    fund: { type: String, default: 'general' },
  },
  { timestamps: true },
)
campaignSchema.plugin(tenantPlugin)
campaignSchema.plugin(clientJsonPlugin)
export type CampaignDoc = InferSchemaType<typeof campaignSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Campaign = model('Campaign', campaignSchema)

const noticeSchema = new Schema(
  {
    communityId: cid,
    title: { type: String, required: true, maxlength: 150 },
    body: { type: String, default: '', maxlength: 5000 },
    date: { type: String, required: true },
    pinned: { type: Boolean, default: false },
  },
  { timestamps: true },
)
noticeSchema.plugin(tenantPlugin)
noticeSchema.plugin(clientJsonPlugin)
export type NoticeDoc = InferSchemaType<typeof noticeSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Notice = model('Notice', noticeSchema)

/**
 * An expense's receipt file (PDF or photo), kept in the database until file storage (R2) arrives.
 * One per expense. The file itself is only loaded when someone opens it.
 */
const receiptSchema = new Schema(
  {
    communityId: cid,
    expenseId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, maxlength: 200 },
    contentType: { type: String, enum: ['application/pdf', 'image/jpeg', 'image/png'], required: true },
    size: { type: Number, required: true },
    sha256: { type: String, required: true },
    /** The file itself when kept in the database… */
    data: { type: Buffer, select: false },
    /** …or its key in external storage (Cloudflare R2). */
    storageKey: { type: String },
  },
  { timestamps: true },
)
receiptSchema.index({ communityId: 1, expenseId: 1 }, { unique: true })
receiptSchema.plugin(tenantPlugin)
export type ReceiptDoc = InferSchemaType<typeof receiptSchema> & { _id: Types.ObjectId; communityId: Types.ObjectId }
export const Receipt = model('Receipt', receiptSchema)
