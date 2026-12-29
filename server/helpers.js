import { z } from 'zod'

export const asyncRoute = (handler) => (request, response, next) => {
  Promise.resolve(handler(request, response, next)).catch(next)
}

export const accountSelect = `
  SELECT accounts.id, accounts.account_number, accounts.balance, accounts.status,
         users.id AS user_id, users.full_name, users.email
  FROM accounts
  JOIN users ON users.id = accounts.user_id
`

export const formatAccount = (row) => ({
  id: row.id,
  accountNumber: row.account_number,
  balance: row.balance,
  status: row.status,
  userId: row.user_id,
  name: row.full_name,
  email: row.email,
})

export const amountSchema = z.string()
  .regex(/^\d{1,13}(\.\d{1,2})?$/, 'Enter a valid amount with up to two decimal places.')
  .refine((value) => Number(value) > 0, 'Amount must be greater than zero.')

export const formatTransaction = (row) => ({
  id: row.id,
  type: row.type,
  detail: row.description,
  amount: row.direction === 'credit' ? row.amount : `-${row.amount}`,
  date: row.created_at.toISOString(),
})

export const getAccountForUser = async (connection, userId, lock = false) => {
  const [rows] = await connection.execute(
    `SELECT id, account_number, balance, status FROM accounts WHERE user_id = ?${lock ? ' FOR UPDATE' : ''}`,
    [userId],
  )
  return rows[0] || null
}

export const publicAccountQuery = async (connection, accountId) => {
  const [rows] = await connection.execute(`${accountSelect} WHERE accounts.id = ?`, [accountId])
  return rows[0] ? formatAccount(rows[0]) : null
}
