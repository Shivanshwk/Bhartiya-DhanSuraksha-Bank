import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { clearSessionCookie, requireEmployee, setSessionCookie } from '../auth.js'
import { getDatabase } from '../database.js'
import { asyncRoute, formatAccount } from '../helpers.js'

const router = Router()
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72).refine(
    (value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Password must be at most 72 bytes.',
  ),
})

const sessionData = async (user) => ({
  user: {
    id: user._id.toString(),
    name: user.fullName,
    email: user.email,
    role: user.role,
  },
  account: user.account ? formatAccount(user) : null,
})

router.post('/login', asyncRoute(async (request, response) => {
  const input = loginSchema.parse(request.body)
  const user = await getDatabase().collection('users').findOne({
    email: input.email.toLowerCase(),
    role: 'employee',
  })
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    response.status(401).json({ error: 'Email or password is incorrect.' })
    return
  }
  setSessionCookie(response, user._id.toString())
  response.json(await sessionData(user))
}))

router.post('/logout', (request, response) => {
  clearSessionCookie(response)
  response.status(204).end()
})

router.get('/me', requireEmployee, asyncRoute(async (request, response) => {
  const user = await getDatabase().collection('users').findOne({ _id: request.userId })
  if (!user) {
    response.status(401).json({ error: 'Your employee account no longer exists.' })
    return
  }
  response.json(await sessionData(user))
}))

router.patch('/me', requireEmployee, asyncRoute(async (request, response) => {
  const input = z.object({ name: z.string().trim().min(2).max(100) }).parse(request.body)
  const users = getDatabase().collection('users')
  await users.updateOne(
    { _id: request.userId, role: 'employee' },
    { $set: { fullName: input.name, updatedAt: new Date() } },
  )
  const user = await users.findOne({ _id: request.userId })
  response.json(await sessionData(user))
}))

export default router
