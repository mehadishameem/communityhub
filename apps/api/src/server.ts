import { loadConfig } from './config.js'
import { connectDb, databaseName, disconnectDb } from './db.js'
import { createApp } from './app.js'

let config
try {
  config = loadConfig()
  await connectDb(config.MONGODB_URI)
} catch (err) {
  // Plain message for whoever reads the Render logs; never print the connection string.
  console.error(`CommunityHub API could not start: ${(err as Error).message}`)
  process.exit(1)
}
const app = createApp(config)

const server = app.listen(config.PORT, () => {
  console.log(`CommunityHub API listening on port ${config.PORT} (${config.NODE_ENV}), database "${databaseName(config.MONGODB_URI)}"`)
})

// Render sends SIGTERM on deploys: finish open requests, then close the database.
const shutdown = () => {
  server.close(() => void disconnectDb().then(() => process.exit(0)))
  setTimeout(() => process.exit(1), 10_000).unref()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
