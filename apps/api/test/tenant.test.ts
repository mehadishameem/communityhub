import { describe, expect, it } from 'vitest'
import mongoose, { Schema, Types } from 'mongoose'
import { hasCommunityFilter, tenantPlugin, TenantFilterMissing } from '../src/lib/tenantPlugin.js'
import '../src/db.js'

const noteSchema = new Schema({ title: String })
noteSchema.plugin(tenantPlugin)
const Note = mongoose.model('TenantTestNote', noteSchema)
const cid = new Types.ObjectId()

describe('community isolation plugin', () => {
  it('recognises a proper community filter', () => {
    expect(hasCommunityFilter({ communityId: cid })).toBe(true)
    expect(hasCommunityFilter({ communityId: { $in: [cid] } })).toBe(true)
    expect(hasCommunityFilter({})).toBe(false)
    expect(hasCommunityFilter({ title: 'x' })).toBe(false)
    expect(hasCommunityFilter({ communityId: { $ne: cid } })).toBe(false)
    expect(hasCommunityFilter({ communityId: { $exists: true } })).toBe(false)
  })

  it('refuses reads, updates and deletes without a communityId', async () => {
    await expect(Note.find({ title: 'x' })).rejects.toBeInstanceOf(TenantFilterMissing)
    await expect(Note.updateMany({}, { title: 'y' })).rejects.toBeInstanceOf(TenantFilterMissing)
    await expect(Note.deleteMany({})).rejects.toBeInstanceOf(TenantFilterMissing)
    await expect(Note.countDocuments({})).rejects.toBeInstanceOf(TenantFilterMissing)
    await expect(Note.aggregate([{ $group: { _id: null } }])).rejects.toBeInstanceOf(TenantFilterMissing)
  })

  it('lets a scoped query through (it only fails later because no database is connected here)', async () => {
    const err = await Note.find({ communityId: cid }).catch((e) => e)
    expect(err).not.toBeInstanceOf(TenantFilterMissing)
  })

  it('makes communityId required and unchangeable', async () => {
    const err = await new Note({ title: 'x' }).validate().catch((e) => e)
    expect(err?.errors?.communityId).toBeDefined()
    expect(noteSchema.path('communityId').options.immutable).toBe(true)
  })
})
