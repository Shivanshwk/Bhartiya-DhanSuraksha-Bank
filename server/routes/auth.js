import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { pool } from '../database.js'
import { clearSessionCookie, setSessionCookie, requireEmployee } from '../auth.js'
import { accountSelect, asyncRoute, formatAccount } from '../helpers.js'

const router = Router()
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes.'),
})

const sessionData = async (userId) => {
  const [users] = await pool.execute(
    'SELECT id, full_name, email, role FROM users WHERE id = ?',
    [userId],
  )
  if (!users[0]) throw new Error('Employee account record is missing.')
  const [accounts] = await pool.execute(`${accountSelect} WHERE users.id = ?`, [userId])
  return {
    user: { id: users[0].id, name: users[0].full_name, email: users[0].email, role: users[0].role },
    account: accounts[0] ? formatAccount(accounts[0]) : null,
  }
}

router.post('/login', asyncRoute(async (request, response) => {
  const input = loginSchema.parse(request.body)
  const [rows] = await pool.execute(
    'SELECT id, password_hash, role FROM users WHERE email = ?',
    [input.email.toLowerCase()],
  )
  if (!rows[0] || rows[0].role !== 'employee' || !(await bcrypt.compare(input.password, rows[0].password_hash))) {
    response.status(401).json({ error: 'Email or password is incorrect.' })
    return
  }
  setSessionCookie(response, rows[0].id)
  response.json(await sessionData(rows[0].id))
}))

router.post('/logout', (request, response) => {
  clearSessionCookie(response)
  response.status(204).end()
})

router.get('/me', requireEmployee, asyncRoute(async (request, response) => {
  response.json(await sessionData(request.userId))
}))

router.patch('/me', requireEmployee, asyncRoute(async (request, response) => {
  const input = z.object({ name: z.string().trim().min(2).max(100) }).parse(request.body)
  await pool.execute('UPDATE users SET full_name = ? WHERE id = ?', [input.name, request.userId])
  response.json(await sessionData(request.userId))
}))

export default router
