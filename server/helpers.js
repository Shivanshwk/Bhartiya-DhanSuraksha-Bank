import { Decimal128, ObjectId } from 'mongodb'
import { z } from 'zod'

export const asyncRoute = (handler) => (request, response, next) => {
  Promise.resolve(handler(request, response, next)).catch(next)
}

export const amountSchema = z.string()
  .regex(/^\d{1,13}(\.\d{1,2})?$/, 'Enter a valid amount with up to two decimal places.')
  .refine((value) => Number(value) > 0, 'Amount must be greater than zero.')

export const toMoney = (value) => Decimal128.fromString(String(value))

export const accountIdSchema = z.string().refine(
  (value) => ObjectId.isValid(value),
  'Account id is invalid.',
)

export const formatAccount = (user) => ({
  id: user._id.toString(),
  accountNumber: user.account.accountNumber,
  balance: user.account.balance.toString(),
  status: user.account.status,
  userId: user._id.toString(),
  name: user.fullName,
  email: user.email,
})

export const formatTransaction = (transaction) => {
  const amount = transaction.amount.toString()
  return {
    id: transaction._id.toString(),
    type: transaction.type,
    detail: transaction.description,
    amount: transaction.direction === 'credit' ? amount : `-${amount}`,
    date: transaction.createdAt.toISOString(),
  }
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
