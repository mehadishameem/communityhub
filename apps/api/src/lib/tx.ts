import mongoose, { type ClientSession } from 'mongoose'

let replicaSet: boolean | undefined

async function supportsTransactions() {
  if (replicaSet === undefined) {
    const hello = await mongoose.connection.db!.admin().command({ hello: 1 })
    replicaSet = Boolean(hello.setName || hello.msg === 'isdbgrid')
  }
  return replicaSet
}

/**
 * Runs `fn` in one database transaction: either everything it writes is saved, or nothing.
 * Used so a change and its activity record can never be separated.
 *
 * MongoDB Atlas always supports transactions. A plain local MongoDB (single server, development
 * only) does not; there the work runs without one.
 */
export async function withTransaction<T>(fn: (session: ClientSession | undefined) => Promise<T>): Promise<T> {
  if (!(await supportsTransactions())) {
    if (process.env.NODE_ENV === 'production') throw new Error('The database must support transactions (use MongoDB Atlas or a replica set)')
    return fn(undefined)
  }
  return mongoose.connection.transaction((session) => fn(session))
}
