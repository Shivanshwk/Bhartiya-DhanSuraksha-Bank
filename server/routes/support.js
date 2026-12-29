import { Router } from 'express'
import { z } from 'zod'
import { asyncRoute } from '../helpers.js'
import { getDatabase } from '../database.js'

const router = Router()
const supportInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  type: z.enum(['contact', 'complaint', 'query']),
  message: z.string().trim().min(5).max(5000),
})

router.post('/', asyncRoute(async (request, response) => {
  const input = supportInput.parse(request.body)
  await getDatabase().collection('support_messages').insertOne({
    name: input.name,
    email: input.email.toLowerCase(),
    type: input.type,
    message: input.message,
    status: 'new',
    createdAt: new Date(),
  })
  response.status(201).json({ message: 'Your message has been received.' })
}))

export default router
