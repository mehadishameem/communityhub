/**
 * One-time set-up: creates a community (if it doesn't exist) and its owner account.
 * Until invites exist (backend step 4), this is how the first person gets in.
 *
 *   OWNER_PASSWORD='a strong password' npm run create-owner -- \
 *     --slug gunaighor --name-en "Gunaighor Community Foundation" --name-bn "গুনাইঘর কমিউনিটি ফাউন্ডেশন" \
 *     --owner "Mehadi Hasan Shameem" --phone 01700000001 [--email you@example.com]
 *
 * The password is read from the OWNER_PASSWORD environment variable so it never appears in the
 * shell history or process list.
 */
import { parseArgs } from 'node:util'
import { connectDb, disconnectDb } from '../db.js'
import { Community } from '../models/Community.js'
import { User } from '../models/User.js'
import { Membership } from '../models/Membership.js'
import { hashPassword, weakPassword } from '../lib/password.js'
import { normaliseEmail, normalisePhone } from '../lib/identity.js'

const { values } = parseArgs({
  options: {
    slug: { type: 'string' },
    'name-en': { type: 'string' },
    'name-bn': { type: 'string', default: '' },
    owner: { type: 'string' },
    phone: { type: 'string' },
    email: { type: 'string' },
  },
})

const fail = (m: string) => {
  console.error(m)
  process.exit(1)
}

const uri = process.env.MONGODB_URI ?? fail('Set MONGODB_URI')
const password = process.env.OWNER_PASSWORD ?? fail('Set OWNER_PASSWORD')
const weak = weakPassword(password!)
if (weak) fail(`OWNER_PASSWORD: ${weak}`)
const phone = normalisePhone(values.phone ?? '') ?? fail('--phone must be a Bangladeshi mobile number like 01700000001')
if (!values.slug || !values['name-en'] || !values.owner) fail('Need --slug, --name-en and --owner')

await connectDb(uri!)
try {
  let community = await Community.findOne({ slug: values.slug!.toLowerCase() })
  if (!community) {
    community = await Community.create({
      slug: values.slug,
      name: { en: values['name-en'], bn: values['name-bn'] },
      logoText: values['name-en']!.split(/\s+/).map((w) => w[0]).join('').slice(0, 4).toUpperCase(),
    })
    console.log(`Created community /${community.slug}`)
  }
  let user = await User.findOne({ phone })
  if (!user) {
    user = await User.create({ name: values.owner, phone, email: values.email ? normaliseEmail(values.email) : undefined, passwordHash: await hashPassword(password!), passwordChangedAt: new Date() })
    console.log(`Created account for ${user.name}`)
  } else {
    console.log(`Account for ${phone} already exists; password left unchanged`)
  }
  await Membership.updateOne(
    { communityId: community._id, userId: user._id },
    { $set: { role: 'owner', status: 'active' } },
    { upsert: true },
  )
  console.log(`${user.name} is now the owner of /${community.slug}`)
} finally {
  await disconnectDb()
}
