import 'dotenv/config'

const required = ['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET']
const missing = required.filter((name) => !process.env[name])

if (missing.length) {
  throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
}

if (process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters long.')
}

export const config = {
  port: Number(process.env.PORT || 3001),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET,
  database: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
    waitForConnections: true,
    connectionLimit: 10,
    decimalNumbers: false,
    supportBigNumbers: true,
    bigNumberStrings: true,
  },
}
