import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { requireEmployee } from '../auth.js'
import { pool } from '../database.js'
import {
  amountSchema,
  asyncRoute,
  formatTransaction,
  publicAccountQuery,
} from '../helpers.js'

const router = Router()
router.use(requireEmployee)

const accountIdSchema = z.coerce.number().int().positive()
const transactionInput = z.object({ amount: amountSchema })

const getCustomerAccount = async (connection, accountId, lock = false) => {
  const [rows] = await connection.execute(
    `SELECT accounts.id, accounts.account_number, accounts.balance, accounts.status
     FROM accounts JOIN users ON users.id = accounts.user_id
     WHERE accounts.id = ? AND users.role = 'customer'${lock ? ' FOR UPDATE' : ''}`,
    [accountId],
  )
  return rows[0] || null
}

router.get('/:accountId', asyncRoute(async (request, response) => {
  const accountId = accountIdSchema.parse(request.params.accountId)
  const account = await getCustomerAccount(pool, accountId)
  if (!account) {
    response.status(404).json({ error: 'Customer account not found.' })
    return
  }
  const [rows] = await pool.execute(
    'SELECT id, type, description, direction, amount, created_at FROM transactions WHERE account_id = ? ORDER BY id DESC LIMIT 100',
    [accountId],
  )
  response.json({ transactions: rows.map(formatTransaction) })
}))

const applySingleTransaction = (type, direction) => asyncRoute(async (request, response) => {
  const accountId = accountIdSchema.parse(request.params.accountId)
  const { amount } = transactionInput.parse(request.body)
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const account = await getCustomerAccount(connection, accountId, true)
    if (!account || account.status !== 'active') {
      response.status(404).json({ error: 'Active customer account not found.' })
      await connection.rollback()
      return
    }

    if (direction === 'debit') {
      const [result] = await connection.execute(
        'UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?',
        [amount, account.id, amount],
      )
      if (result.affectedRows !== 1) {
        response.status(409).json({ error: 'There are not enough funds in this account.' })
        await connection.rollback()
        return
      }
    } else {
      await connection.execute('UPDATE accounts SET balance = balance + ? WHERE id = ?', [amount, account.id])
    }

    const transferId = randomUUID()
    const [result] = await connection.execute(
      'INSERT INTO transactions (account_id, type, direction, amount, description, transfer_id) VALUES (?, ?, ?, ?, ?, ?)',
      [account.id, type, direction, amount, type === 'deposit' ? 'Cash deposit' : 'Cash withdrawal', transferId],
    )
    await connection.commit()
    const updatedAccount = await publicAccountQuery(connection, account.id)
    const [rows] = await connection.execute(
      'SELECT id, type, description, direction, amount, created_at FROM transactions WHERE id = ?',
      [result.insertId],
    )
    response.status(201).json({ account: updatedAccount, transaction: formatTransaction(rows[0]) })
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
})

router.post('/:accountId/deposit', applySingleTransaction('deposit', 'credit'))
router.post('/:accountId/withdraw', applySingleTransaction('withdrawal', 'debit'))

router.post('/:accountId/transfer', asyncRoute(async (request, response) => {
  const accountId = accountIdSchema.parse(request.params.accountId)
  const input = z.object({
    amount: amountSchema,
    recipientAccountNumber: z.string().regex(/^DB\d{10}$/),
  }).parse(request.body)
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const sender = await getCustomerAccount(connection, accountId)
    const [recipientRows] = await connection.execute(
      `SELECT accounts.id, accounts.account_number, accounts.status
       FROM accounts JOIN users ON users.id = accounts.user_id
       WHERE accounts.account_number = ? AND users.role = 'customer'`,
      [input.recipientAccountNumber],
    )
    const recipient = recipientRows[0]
    if (!sender || sender.status !== 'active' || !recipient || recipient.status !== 'active') {
      response.status(404).json({ error: 'An active sender or recipient account could not be found.' })
      await connection.rollback()
      return
    }
    if (sender.id === recipient.id) {
      response.status(400).json({ error: 'Choose a different recipient account.' })
      await connection.rollback()
      return
    }

    const ids = [sender.id, recipient.id].sort((left, right) => left - right)
    const [lockedRows] = await connection.execute(
      'SELECT id, status FROM accounts WHERE id IN (?, ?) ORDER BY id FOR UPDATE',
      ids,
    )
    const lockedSender = lockedRows.find((account) => account.id === sender.id)
    const lockedRecipient = lockedRows.find((account) => account.id === recipient.id)
    if (lockedSender?.status !== 'active' || lockedRecipient?.status !== 'active') {
      response.status(404).json({ error: 'An active sender or recipient account could not be found.' })
      await connection.rollback()
      return
    }
    const [debitResult] = await connection.execute(
      'UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?',
      [input.amount, sender.id, input.amount],
    )
    if (debitResult.affectedRows !== 1) {
      response.status(409).json({ error: 'There are not enough funds in this account.' })
      await connection.rollback()
      return
    }
    await connection.execute('UPDATE accounts SET balance = balance + ? WHERE id = ?', [input.amount, recipient.id])
    const transferId = randomUUID()
    const [debitResultRows] = await connection.execute(
      'INSERT INTO transactions (account_id, type, direction, amount, description, counterparty_account_number, transfer_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [sender.id, 'transfer', 'debit', input.amount, `Transfer to ${recipient.account_number}`, recipient.account_number, transferId],
    )
    await connection.execute(
      'INSERT INTO transactions (account_id, type, direction, amount, description, counterparty_account_number, transfer_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [recipient.id, 'transfer', 'credit', input.amount, `Transfer from ${sender.account_number}`, sender.account_number, transferId],
    )
    await connection.commit()
    const updatedAccount = await publicAccountQuery(connection, sender.id)
    const [rows] = await connection.execute(
      'SELECT id, type, description, direction, amount, created_at FROM transactions WHERE id = ?',
      [debitResultRows.insertId],
    )
    response.status(201).json({ account: updatedAccount, transaction: formatTransaction(rows[0]) })
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}))

export default router
