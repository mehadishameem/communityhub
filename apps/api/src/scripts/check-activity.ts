/**
 * Checks that a community's activity log has not been changed or cut.
 *   npm run check-activity -- --slug gunaighor
 * Exit code 0 = intact, 1 = a problem was found (details printed).
 */
import { parseArgs } from 'node:util'
import { loadConfig } from '../config.js'
import { connectDb, disconnectDb } from '../db.js'
import { Community } from '../models/Community.js'
import { configureActivity, verifyChain } from '../modules/activity/record.js'

const { values } = parseArgs({ options: { slug: { type: 'string' } } })
const config = loadConfig()
configureActivity(config.AUDIT_HASH_SECRET)
await connectDb(config.MONGODB_URI)
let failed = false
try {
  const list = values.slug ? await Community.find({ slug: values.slug }) : await Community.find({})
  for (const c of list) {
    const r = await verifyChain(c._id)
    failed ||= !r.ok
    console.log(`${c.slug}: ${r.ok ? `OK (${r.checked} records)` : `PROBLEM at record ${r.problem!.seq}: ${r.problem!.message}`}`)
  }
} finally {
  await disconnectDb()
}
process.exit(failed ? 1 : 0)
