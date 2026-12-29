import { MongoClient } from 'mongodb'
import { config } from './config.js'

export const client = new MongoClient(config.mongoUri)

let database

export const connectDatabase = async () => {
  await client.connect()
  database = client.db(config.databaseName)
  await Promise.all([
    database.collection('users').createIndex({ email: 1 }, { unique: true, name: 'uq_users_email' }),
    database.collection('users').createIndex(
      { 'account.accountNumber': 1 },
      {
        unique: true,
        name: 'uq_customer_account_number',
        partialFilterExpression: { role: 'customer' },
      },
    ),
    database.collection('transactions').createIndex(
      { accountId: 1, createdAt: -1 },
      { name: 'idx_transactions_account_date' },
    ),
    database.collection('transactions').createIndex({ transferId: 1 }, { name: 'idx_transactions_transfer' }),
    database.collection('loans').createIndex(
      { status: 1, createdAt: -1 },
      { name: 'idx_loans_status_date' },
    ),
    database.collection('support_messages').createIndex(
      { status: 1, createdAt: -1 },
      { name: 'idx_support_status_date' },
    ),
  ])
  return database
}

export const getDatabase = () => {
  if (!database) {
    throw new Error('MongoDB is not connected.')
  }
  return database
}

export const closeDatabase = () => client.close()
