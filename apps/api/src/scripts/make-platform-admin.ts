/**
 * Makes the owner(s) of one community CommunityHub administrators: they approve new communities.
 *
 *   MONGODB_URI=... npm run make-platform-admin -- --slug gunaighor
 */
import { parseArgs } from 'node:util'
import { connectDb, disconnectDb } from '../db.js'
import { Community } from '../models/Community.js'
import { Membership } from '../models/Membership.js'
import { User } from '../models/User.js'

const { values } = parseArgs({ options: { slug: { type: 'string', default: 'gunaighor' } } })
const uri = process.env.MONGODB_URI
if (!uri) {
  console.error('Set MONGODB_URI')
  process.exit(1)
}

await connectDb(uri)
try {
  const community = await Community.findOne({ slug: values.slug }).lean()
  if (!community) throw new Error(`No community /${values.slug}`)
  const owners = await Membership.find({ communityId: community._id, role: 'owner', status: 'active' }).lean()
  if (!owners.length) throw new Error(`/${values.slug} has no owner`)
  const out = await User.updateMany({ _id: { $in: owners.map((o) => o.userId) } }, { $set: { isPlatformAdmin: true } })
  console.log(`Owners of /${values.slug}: ${owners.length}. Now CommunityHub administrators (changed: ${out.modifiedCount}).`)
} finally {
  await disconnectDb()
}
