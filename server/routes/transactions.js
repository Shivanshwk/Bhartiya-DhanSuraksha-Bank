import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { requireEmployee } from '../auth.js'
import { client, getDatabase } from '../database.js'
import {
  accountIdSchema,
  amountSchema,
  ApiError,
  asyncRoute,
  formatAccount,
  formatTransaction,
  toMoney,
} from '../helpers.js'

const router = Router()
router.use(requireEmployee)

const transactionInput = z.object({ amount: amountSchema })

router.get('/:accountId', asyncRoute(async (request, response) => {
  const accountId = new ObjectId(accountIdSchema.parse(request.params.accountId))
  const user = await getDatabase().collection('users').findOne(
    { _id: accountId, role: 'customer' },
    { projection: { account: 1 } },
  )
  if (!user?.account) {
    response.status(404).json({ error: 'Customer account not found.' })
    return
  }
  const rows = await getDatabase().collection('transactions')
    .find({ accountId })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray()
  response.json({ transactions: rows.map(formatTransaction) })
}))

const applySingleTransaction = (type, direction) => asyncRoute(async (request, response) => {
  const accountId = new ObjectId(accountIdSchema.parse(request.params.accountId))
  const { amount } = transactionInput.parse(request.body)
  const value = toMoney(amount)
  const session = client.startSession()
  const transferId = randomUUID()
  let result

  try {
    await session.withTransaction(async () => {
      const users = getDatabase().collection('users')
      const user = await users.findOne(
        { _id: accountId, role: 'customer' },
        { session, projection: { account: 1 } },
      )
      if (!user?.account || user.account.status !== 'active') {
        throw new ApiError(404, 'Active customer account not found.')
      }

      const filter = { _id: accountId, role: 'customer', 'account.status': 'active' }
      if (direction === 'debit') filter['account.balance'] = { $gte: value }
      const update = {
        $inc: { 'account.balance': direction === 'credit' ? value : toMoney(`-${amount}`) },
        $set: { updatedAt: new Date() },
      }
      const updated = await users.findOneAndUpdate(filter, update, {
        session,
        returnDocument: 'after',
      })
      if (!updated) {
        throw new ApiError(
          direction === 'debit' ? 409 : 404,
          direction === 'debit'
            ? 'There are not enough funds in this account.'
            : 'Active customer account not found.',
        )
      }

      const transaction = {
        accountId,
        accountNumber: updated.account.accountNumber,
        type,
        direction,
        amount: value,
        description: type === 'deposit' ? 'Cash deposit' : 'Cash withdrawal',
        transferId,
        createdAt: new Date(),
      }
      const inserted = await getDatabase().collection('transactions').insertOne(transaction, { session })
      result = {
        account: formatAccount(updated),
        transaction: formatTransaction({ ...transaction, _id: inserted.insertedId }),
      }
    })
    response.status(201).json(result)
  } finally {
    await session.endSession()
  }
})

router.post('/:accountId/deposit', applySingleTransaction('deposit', 'credit'))
router.post('/:accountId/withdraw', applySingleTransaction('withdrawal', 'debit'))

router.post('/:accountId/transfer', asyncRoute(async (request, response) => {
  const accountId = new ObjectId(accountIdSchema.parse(request.params.accountId))
  const input = z.object({
    amount: amountSchema,
    recipientAccountNumber: z.string().regex(/^DB\d{10}$/),
  }).parse(request.body)
  const value = toMoney(input.amount)
  const session = client.startSession()
  const transferId = randomUUID()
  let result

  try {
    await session.withTransaction(async () => {
      const users = getDatabase().collection('users')
      const sender = await users.findOne(
        { _id: accountId, role: 'customer' },
        { session, projection: { fullName: 1, account: 1 } },
      )
      if (!sender?.account || sender.account.status !== 'active') {
        throw new ApiError(404, 'Active sender account not found.')
      }
      const recipient = await users.findOne(
        {
          role: 'customer',
          'account.accountNumber': input.recipientAccountNumber,
          'account.status': 'active',
        },
        { session, projection: { fullName: 1, account: 1 } },
      )
      if (!recipient?.account) {
        throw new ApiError(404, 'Active recipient account not found.')
      }
      if (sender._id.equals(recipient._id)) {
        throw new ApiError(400, 'Choose a different recipient account.')
      }

      const debit = await users.updateOne(
        {
          _id: sender._id,
          role: 'customer',
          'account.status': 'active',
          'account.balance': { $gte: value },
        },
        { $inc: { 'account.balance': toMoney(`-${input.amount}`) }, $set: { updatedAt: new Date() } },
        { session },
      )
      if (!debit.modifiedCount) {
        throw new ApiError(409, 'There are not enough funds in this account.')
      }

      const credit = await users.updateOne(
        {
          _id: recipient._id,
          role: 'customer',
          'account.status': 'active',
        },
        { $inc: { 'account.balance': value }, $set: { updatedAt: new Date() } },
        { session },
      )
      if (!credit.modifiedCount) {
        throw new ApiError(404, 'Active recipient account not found.')
      }

      const now = new Date()
      const debitTransaction = {
        accountId: sender._id,
        accountNumber: sender.account.accountNumber,
        type: 'transfer',
        direction: 'debit',
        amount: value,
        description: `Transfer to ${recipient.account.accountNumber}`,
        counterpartyAccountNumber: recipient.account.accountNumber,
        transferId,
        createdAt: now,
      }
      const creditTransaction = {
        accountId: recipient._id,
        accountNumber: recipient.account.accountNumber,
        type: 'transfer',
        direction: 'credit',
        amount: value,
        description: `Transfer from ${sender.account.accountNumber}`,
        counterpartyAccountNumber: sender.account.accountNumber,
        transferId,
        createdAt: now,
      }
      const inserted = await getDatabase().collection('transactions').insertMany(
        [debitTransaction, creditTransaction],
        { session, ordered: true },
      )
      const updatedSender = await users.findOne({ _id: sender._id }, { session })
      result = {
        account: formatAccount(updatedSender),
        transaction: formatTransaction({
          ...debitTransaction,
          _id: inserted.insertedIds[0],
        }),
      }
    })
    response.status(201).json(result)
  } finally {
    await session.endSession()
  }
}))

export default router
