import mongoose from 'mongoose'

// Fail fast instead of queueing queries while the database is unreachable.
mongoose.set('bufferCommands', false)
// Only fields in the schema are saved or queried.
mongoose.set('strictQuery', true)

/** The database name in the connection string, or "communityhub" when the string names none. */
export const databaseName = (uri: string) => {
  try {
    return decodeURIComponent(new URL(uri).pathname.replace(/^\//, '')) || DEFAULT_DB
  } catch {
    return DEFAULT_DB
  }
}
const DEFAULT_DB = 'communityhub'

export async function connectDb(uri: string) {
  // Without a name, MongoDB would quietly use a database called "test".
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, autoIndex: true, dbName: databaseName(uri) })
  return mongoose.connection
}

export const dbState = () => (['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] ?? 'unknown')

export const disconnectDb = () => mongoose.disconnect()
