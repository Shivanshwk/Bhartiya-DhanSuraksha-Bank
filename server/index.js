import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rateLimit } from 'express-rate-limit'
import { config } from './config.js'
import { closeDatabase, connectDatabase } from './database.js'
import accountsRouter from './routes/accounts.js'
import authRouter from './routes/auth.js'
import loansRouter from './routes/loans.js'
import supportRouter from './routes/support.js'
import transactionsRouter from './routes/transactions.js'

const app = express()
const frontendDirectory = fileURLToPath(new URL('../dist', import.meta.url))
app.disable('x-powered-by')
app.use(helmet())
app.use(cors({ origin: config.clientOrigin, credentials: true }))
app.use(express.json({ limit: '16kb' }))
app.use(cookieParser())
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }))
app.use('/api/auth', authRouter)
app.use('/api/accounts', accountsRouter)
app.use('/api/transactions', transactionsRouter)
app.use('/api/loans', loansRouter)
app.use('/api/support', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false }), supportRouter)

app.get('/api/health', (request, response) => response.json({ status: 'ok' }))
app.use('/api', (request, response) => response.status(404).json({ error: 'Endpoint not found.' }))

if (existsSync(frontendDirectory)) {
  app.use(express.static(frontendDirectory))
  app.get('/{*path}', (request, response) => {
    response.sendFile(fileURLToPath(new URL('../dist/index.html', import.meta.url)))
  })
}

app.use((request, response) => response.status(404).json({ error: 'Frontend is not built. Run npm run build first.' }))
app.use((error, request, response, next) => {
  if (response.headersSent) {
    next(error)
    return
  }
  if (error.name === 'ZodError') {
    response.status(400).json({ error: error.issues[0]?.message || 'The request is invalid.' })
    return
  }
  if (error.code === 11000) {
    response.status(409).json({ error: 'An account already exists with that email address or account number.' })
    return
  }
  if (Number.isInteger(error.status) && error.status >= 400 && error.status < 500) {
    response.status(error.status).json({ error: error.message })
    return
  }
  console.error(error)
  response.status(500).json({ error: 'The request could not be completed. Please try again.' })
})

try {
  await connectDatabase()
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`Dhansuraksha app listening on port ${config.port}`)
  })
  const shutdown = () => {
    server.close(() => {
      closeDatabase().finally(() => process.exit(0))
    })
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
} catch (error) {
  console.error('Unable to connect to MongoDB. Check your MONGODB_URI and database network access.', error)
  process.exitCode = 1
}
