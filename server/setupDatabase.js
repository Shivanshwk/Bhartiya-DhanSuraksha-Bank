import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'
import { config } from './config.js'

const connection = await mysql.createConnection({
  ...config.database,
  multipleStatements: true,
})

try {
  const schema = await readFile(fileURLToPath(new URL('./schema.sql', import.meta.url)), 'utf8')
  await connection.query(schema)
  const [roleColumns] = await connection.execute(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'",
    [config.database.database],
  )
  if (roleColumns.length === 0) {
    await connection.query("ALTER TABLE users ADD COLUMN role ENUM('customer', 'employee') NOT NULL DEFAULT 'customer' AFTER password_hash")
  }
  console.log('Database tables are ready.')
} finally {
  await connection.end()
}
