import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { randomInt } from 'node:crypto'
import { z } from 'zod'
import { requireEmployee } from '../auth.js'
import { pool } from '../database.js'
import { accountSelect, asyncRoute, formatAccount, publicAccountQuery } from '../helpers.js'

const router = Router()
router.use(requireEmployee)

const accountIdSchema = z.coerce.number().int().positive()
const customerInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes.'),
})

router.get('/', asyncRoute(async (request, response) => {
  const [rows] = await pool.execute(
    `${accountSelect} WHERE users.role = 'customer' ORDER BY users.full_name, accounts.id`,
  )
  response.json({ accounts: rows.map(formatAccount) })
}))

router.post('/', asyncRoute(async (request, response) => {
  const input = customerInput.parse(request.body)
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const passwordHash = await bcrypt.hash(input.password, 12)
    const [userResult] = await connection.execute(
      'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [input.name, input.email.toLowerCase(), passwordHash, 'customer'],
    )
    const accountNumber = `DB${randomInt(1000000000, 10000000000)}`
    const [accountResult] = await connection.execute(
      'INSERT INTO accounts (user_id, account_number, balance) VALUES (?, ?, 0.00)',
      [userResult.insertId, accountNumber],
    )
    await connection.commit()
    response.status(201).json({ account: await publicAccountQuery(connection, accountResult.insertId) })
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}))

router.patch('/:accountId', asyncRoute(async (request, response) => {
  const accountId = accountIdSchema.parse(request.params.accountId)
  const input = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254),
  }).parse(request.body)
  const [accounts] = await pool.execute(
    `SELECT accounts.id FROM accounts
     JOIN users ON users.id = accounts.user_id
     WHERE accounts.id = ? AND users.role = 'customer'`,
    [accountId],
  )
  if (!accounts[0]) {
    response.status(404).json({ error: 'Customer account not found.' })
    return
  }
  await pool.execute(
    `UPDATE users
     JOIN accounts ON accounts.user_id = users.id
     SET users.full_name = ?, users.email = ?
     WHERE accounts.id = ? AND users.role = 'customer'`,
    [input.name, input.email.toLowerCase(), accountId],
  )
  response.json({ account: await publicAccountQuery(pool, accountId) })
}))

router.delete('/:accountId', asyncRoute(async (request, response) => {
  const accountId = accountIdSchema.parse(request.params.accountId)
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [rows] = await connection.execute(
      "SELECT accounts.id, accounts.balance, accounts.status FROM accounts JOIN users ON users.id = accounts.user_id WHERE accounts.id = ? AND users.role = 'customer' FOR UPDATE",
      [accountId],
    )
    const account = rows[0]
    if (!account || account.status !== 'active') {
      response.status(404).json({ error: 'Active customer account not found.' })
      await connection.rollback()
      return
    }
    if (Number(account.balance) !== 0) {
      response.status(409).json({ error: 'Withdraw or transfer the remaining balance before closing this account.' })
      await connection.rollback()
      return
    }
    await connection.execute("UPDATE accounts SET status = 'closed' WHERE id = ?", [account.id])
    await connection.commit()
    response.json({ message: 'Account closed. Transaction records have been retained.' })
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}))

export default router
