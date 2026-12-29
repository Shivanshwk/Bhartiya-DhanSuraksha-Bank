import { Router } from 'express'
import { z } from 'zod'
import { requireEmployee } from '../auth.js'
import { pool } from '../database.js'
import { amountSchema, asyncRoute } from '../helpers.js'

const router = Router()
router.use(requireEmployee)

router.get('/', asyncRoute(async (request, response) => {
  const [rows] = await pool.execute(
    `SELECT loans.id, loans.principal, loans.annual_interest_rate, loans.term_months,
            loans.status, loans.created_at, users.id AS user_id, users.full_name,
            accounts.account_number
     FROM loan_applications AS loans
     JOIN users ON users.id = loans.user_id
     JOIN accounts ON accounts.id = loans.account_id
     ORDER BY loans.id DESC`,
  )
  response.json({ loans: rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    name: row.full_name,
    accountNumber: row.account_number,
    principal: row.principal,
    annualInterestRate: row.annual_interest_rate,
    termMonths: row.term_months,
    status: row.status,
    createdAt: row.created_at.toISOString(),
  })) })
}))

router.post('/', asyncRoute(async (request, response) => {
  const input = z.object({
    accountId: z.coerce.number().int().positive(),
    principal: amountSchema,
    termMonths: z.number().int().min(1).max(360),
  }).parse(request.body)
  const [accounts] = await pool.execute(
    `SELECT accounts.id, accounts.user_id FROM accounts
     JOIN users ON users.id = accounts.user_id
     WHERE accounts.id = ? AND accounts.status = 'active' AND users.role = 'customer'`,
    [input.accountId],
  )
  if (!accounts[0]) {
    response.status(404).json({ error: 'Active customer account not found.' })
    return
  }
  const [result] = await pool.execute(
    'INSERT INTO loan_applications (user_id, account_id, principal, annual_interest_rate, term_months) VALUES (?, ?, ?, 12.00, ?)',
    [accounts[0].user_id, input.accountId, input.principal, input.termMonths],
  )
  response.status(201).json({ id: result.insertId, status: 'pending' })
}))

router.patch('/:loanId', asyncRoute(async (request, response) => {
  const loanId = z.coerce.number().int().positive().parse(request.params.loanId)
  const { status } = z.object({ status: z.enum(['approved', 'rejected']) }).parse(request.body)
  const [result] = await pool.execute(
    "UPDATE loan_applications SET status = ? WHERE id = ? AND status = 'pending'",
    [status, loanId],
  )
  if (!result.affectedRows) {
    response.status(409).json({ error: 'Loan request was not found or has already been reviewed.' })
    return
  }
  response.json({ id: loanId, status })
}))

export default router
