import { Router } from 'express'
import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { requireEmployee } from '../auth.js'
import { getDatabase } from '../database.js'
import { accountIdSchema, amountSchema, asyncRoute, toMoney } from '../helpers.js'

const router = Router()
router.use(requireEmployee)

router.get('/', asyncRoute(async (request, response) => {
  const rows = await getDatabase().collection('loans')
    .find({})
    .sort({ createdAt: -1 })
    .toArray()
  response.json({ loans: rows.map((row) => ({
    id: row._id.toString(),
    userId: row.accountId.toString(),
    name: row.customerName,
    accountNumber: row.accountNumber,
    principal: row.principal.toString(),
    annualInterestRate: row.annualInterestRate,
    termMonths: row.termMonths,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  })) })
}))

router.post('/', asyncRoute(async (request, response) => {
  const input = z.object({
    accountId: accountIdSchema,
    principal: amountSchema,
    termMonths: z.number().int().min(1).max(360),
  }).parse(request.body)
  const accountId = new ObjectId(input.accountId)
  const user = await getDatabase().collection('users').findOne({
    _id: accountId,
    role: 'customer',
    'account.status': 'active',
  })
  if (!user?.account) {
    response.status(404).json({ error: 'Active customer account not found.' })
    return
  }
  const loan = {
    accountId,
    customerName: user.fullName,
    accountNumber: user.account.accountNumber,
    principal: toMoney(input.principal),
    annualInterestRate: 12,
    termMonths: input.termMonths,
    status: 'pending',
    createdAt: new Date(),
  }
  const result = await getDatabase().collection('loans').insertOne(loan)
  response.status(201).json({ id: result.insertedId.toString(), status: loan.status })
}))

router.patch('/:loanId', asyncRoute(async (request, response) => {
  const loanId = accountIdSchema.parse(request.params.loanId)
  const { status } = z.object({ status: z.enum(['approved', 'rejected']) }).parse(request.body)
  const result = await getDatabase().collection('loans').updateOne(
    { _id: new ObjectId(loanId), status: 'pending' },
    { $set: { status, reviewedAt: new Date() } },
  )
  if (!result.modifiedCount) {
    response.status(409).json({ error: 'Loan request was not found or has already been reviewed.' })
    return
  }
  response.json({ id: loanId, status })
}))

export default router
