import { closeDatabase, connectDatabase } from './database.js'

try {
  await connectDatabase()
  console.log('MongoDB is connected and required indexes are ready.')
} finally {
  await closeDatabase()
}
