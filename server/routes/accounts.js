import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { randomInt } from 'node:crypto'
import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { requireEmployee } from '../auth.js'
import { getDatabase } from '../database.js'
import { accountIdSchema, asyncRoute, formatAccount, toMoney } from '../helpers.js'

const router = Router()
router.use(requireEmployee)

const customerInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72).refine(
    (value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Password must be at most 72 bytes.',
  ),
})

router.get('/', asyncRoute(async (request, response) => {
  const users = await getDatabase().collection('users')
    .find({ role: 'customer' })
    .sort({ fullName: 1, _id: 1 })
    .toArray()
  response.json({ accounts: users.filter((user) => user.account).map(formatAccount) })
}))

router.post('/', asyncRoute(async (request, response) => {
  const input = customerInput.parse(request.body)
  const users = getDatabase().collection('users')
  const passwordHash = await bcrypt.hash(input.password, 12)
  const now = new Date()
  const user = {
    fullName: input.name,
    email: input.email.toLowerCase(),
    passwordHash,
    role: 'customer',
    account: {
      accountNumber: `DB${randomInt(1000000000, 10000000000)}`,
      balance: toMoney('0.00'),
      status: 'active',
      createdAt: now,
    },
    createdAt: now,
    updatedAt: now,
  }
  const result = await users.insertOne(user)
  response.status(201).json({ account: formatAccount({ ...user, _id: result.insertedId }) })
}))

router.patch('/:accountId', asyncRoute(async (request, response) => {
  const accountId = accountIdSchema.parse(request.params.accountId)
  const input = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254),
  }).parse(request.body)
  const users = getDatabase().collection('users')
  const result = await users.updateOne(
    { _id: new ObjectId(accountId), role: 'customer' },
    { $set: { fullName: input.name, email: input.email.toLowerCase(), updatedAt: new Date() } },
  )
  if (!result.matchedCount) {
    response.status(404).json({ error: 'Customer account not found.' })
    return
  }
  const user = await users.findOne({ _id: new ObjectId(accountId) })
  response.json({ account: formatAccount(user) })
}))

router.delete('/:accountId', asyncRoute(async (request, response) => {
  const accountId = accountIdSchema.parse(request.params.accountId)
  const users = getDatabase().collection('users')
  const result = await users.updateOne(
    {
      _id: new ObjectId(accountId),
      role: 'customer',
      'account.status': 'active',
      'account.balance': toMoney('0.00'),
    },
    { $set: { 'account.status': 'closed', updatedAt: new Date() } },
  )
  if (!result.modifiedCount) {
    const user = await users.findOne(
      { _id: new ObjectId(accountId), role: 'customer' },
      { projection: { 'account.balance': 1, 'account.status': 1 } },
    )
    if (!user || user.account?.status !== 'active') {
      response.status(404).json({ error: 'Active customer account not found.' })
      return
    }
    response.status(409).json({ error: 'Withdraw or transfer the remaining balance before closing this account.' })
    return
  }
  response.json({ message: 'Account closed. Transaction records have been retained.' })
}))

export default router
