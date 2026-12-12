// Safety check before any test touches a database. The database tests wipe the database they
// use, so they refuse to run unless its name ends in "_test". This protects the real data when
// tests run against MongoDB Atlas.
const uri = process.env.TEST_MONGODB_URI
if (uri) {
  const name = new URL(uri).pathname.replace(/^\//, '')
  if (!name.endsWith('_test')) {
    throw new Error(`TEST_MONGODB_URI must name a database ending in "_test" (got "${name || 'none'}"). Tests delete everything in it.`)
  }
}
