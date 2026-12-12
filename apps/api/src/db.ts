import mongoose from 'mongoose'

// Fail fast instead of queueing queries while the database is unreachable.
mongoose.set('bufferCommands', false)
// Only fields in the schema are saved or queried.
mongoose.set('strictQuery', true)

export async function connectDb(uri: string) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, autoIndex: true })
  return mongoose.connection
}

export const dbState = () => (['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] ?? 'unknown')

export const disconnectDb = () => mongoose.disconnect()
