import { Router } from 'express'
import { z } from 'zod'
import { asyncRoute } from '../helpers.js'
import { pool } from '../database.js'

const router = Router()
const supportInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  type: z.enum(['contact', 'complaint', 'query']),
  message: z.string().trim().min(5).max(5000),
})

router.post('/', asyncRoute(async (request, response) => {
  const input = supportInput.parse(request.body)
  await pool.execute(
    'INSERT INTO support_messages (name, email, type, message) VALUES (?, ?, ?, ?)',
    [input.name, input.email.toLowerCase(), input.type, input.message],
  )
  response.status(201).json({ message: 'Your message has been received.' })
}))

export default router
