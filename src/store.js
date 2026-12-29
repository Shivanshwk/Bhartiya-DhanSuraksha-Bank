import { configureStore, createAsyncThunk, createSlice } from '@reduxjs/toolkit'

async function apiRequest(path, { method = 'GET', body } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  const text = await response.text()
  let payload = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      throw new Error('The server returned an invalid response.')
    }
  }
  if (!response.ok) {
    throw new Error(payload?.error || `Request failed (${response.status}).`)
  }
  return payload
}

export const restoreSession = createAsyncThunk('banking/restoreSession', () =>
  apiRequest('/auth/me'),
)

export const login = createAsyncThunk('banking/login', (input) =>
  apiRequest('/auth/login', { method: 'POST', body: input }),
)

export const logout = createAsyncThunk('banking/logout', async () => {
  await apiRequest('/auth/logout', { method: 'POST' })
})

export const loadDashboard = createAsyncThunk('banking/loadDashboard', async () => {
  const [accountsResult, loansResult] = await Promise.all([
    apiRequest('/accounts'),
    apiRequest('/loans'),
  ])
  return { accounts: accountsResult.accounts, loans: loansResult.loans }
})

export const createCustomer = createAsyncThunk('banking/createCustomer', (input) =>
  apiRequest('/accounts', { method: 'POST', body: input }),
)

export const updateCustomer = createAsyncThunk('banking/updateCustomer', ({ id, name, email }) =>
  apiRequest(`/accounts/${id}`, { method: 'PATCH', body: { name, email } }),
)

export const closeCustomerAccount = createAsyncThunk('banking/closeCustomerAccount', (accountId) =>
  apiRequest(`/accounts/${accountId}`, { method: 'DELETE' }),
)

export const loadCustomerHistory = createAsyncThunk('banking/loadCustomerHistory', (accountId) =>
  apiRequest(`/transactions/${accountId}`),
)

export const deposit = createAsyncThunk('banking/deposit', ({ accountId, amount }) =>
  apiRequest(`/transactions/${accountId}/deposit`, { method: 'POST', body: { amount } }),
)

export const withdraw = createAsyncThunk('banking/withdraw', ({ accountId, amount }) =>
  apiRequest(`/transactions/${accountId}/withdraw`, { method: 'POST', body: { amount } }),
)

export const transfer = createAsyncThunk('banking/transfer', ({ accountId, amount, recipientAccountNumber }) =>
  apiRequest(`/transactions/${accountId}/transfer`, {
    method: 'POST',
    body: { amount, recipientAccountNumber },
  }),
)

export const applyForLoan = createAsyncThunk('banking/applyForLoan', (input) =>
  apiRequest('/loans', { method: 'POST', body: input }),
)

export const reviewLoan = createAsyncThunk('banking/reviewLoan', ({ loanId, status }) =>
  apiRequest(`/loans/${loanId}`, { method: 'PATCH', body: { status } }),
)

export const submitSupportMessage = createAsyncThunk('banking/submitSupportMessage', (input) =>
  apiRequest('/support', { method: 'POST', body: input }),
)

const initialState = {
  user: null,
  accounts: [],
  transactions: [],
  historyAccountId: null,
  loans: [],
  status: 'idle',
  error: null,
}

const replaceAccount = (accounts, updated) =>
  accounts.map((account) => account.id === updated.id ? updated : account)

const bankingSlice = createSlice({
  name: 'banking',
  initialState,
  reducers: {
    clearError(state) {
      state.error = null
    },
    clearTransactions(state) {
      state.transactions = []
      state.historyAccountId = null
    },
  },
  extraReducers(builder) {
    builder
      .addCase(restoreSession.fulfilled, (state, action) => {
        state.user = action.payload.user
      })
      .addCase(restoreSession.rejected, (state) => {
        state.user = null
      })
      .addCase(login.fulfilled, (state, action) => {
        state.user = action.payload.user
        state.accounts = []
        state.transactions = []
        state.loans = []
        state.error = null
      })
      .addCase(loadDashboard.fulfilled, (state, action) => {
        state.accounts = action.payload.accounts
        state.loans = action.payload.loans
      })
      .addCase(createCustomer.fulfilled, (state, action) => {
        state.accounts = [action.payload.account, ...state.accounts]
      })
      .addCase(updateCustomer.fulfilled, (state, action) => {
        state.accounts = replaceAccount(state.accounts, action.payload.account)
      })
      .addCase(closeCustomerAccount.fulfilled, (state, action) => {
        const account = state.accounts.find((item) => item.id === action.meta.arg)
        if (account) account.status = 'closed'
      })
      .addCase(loadCustomerHistory.fulfilled, (state, action) => {
        state.historyAccountId = action.meta.arg
        state.transactions = action.payload.transactions
      })
      .addCase(deposit.fulfilled, (state, action) => {
        state.accounts = replaceAccount(state.accounts, action.payload.account)
        if (state.historyAccountId === action.meta.arg.accountId) {
          state.transactions = [action.payload.transaction, ...state.transactions]
        }
      })
      .addCase(withdraw.fulfilled, (state, action) => {
        state.accounts = replaceAccount(state.accounts, action.payload.account)
        if (state.historyAccountId === action.meta.arg.accountId) {
          state.transactions = [action.payload.transaction, ...state.transactions]
        }
      })
      .addCase(transfer.fulfilled, (state, action) => {
        state.accounts = replaceAccount(state.accounts, action.payload.account)
        if (state.historyAccountId === action.meta.arg.accountId) {
          state.transactions = [action.payload.transaction, ...state.transactions]
        }
      })
      .addCase(applyForLoan.fulfilled, (state, action) => {
        const account = state.accounts.find((item) => item.id === action.meta.arg.accountId)
        state.loans = [{
          id: action.payload.id,
          userId: account?.userId,
          name: account?.name,
          accountNumber: account?.accountNumber,
          principal: action.meta.arg.principal,
          termMonths: action.meta.arg.termMonths,
          status: action.payload.status,
          createdAt: new Date().toISOString(),
        }, ...state.loans]
      })
      .addCase(reviewLoan.fulfilled, (state, action) => {
        state.loans = state.loans.map((loan) => loan.id === action.payload.id
          ? { ...loan, status: action.payload.status }
          : loan)
      })
      .addCase(logout.fulfilled, () => initialState)
      .addMatcher(
        (action) => action.type.endsWith('/pending') && action.type.startsWith('banking/'),
        (state) => {
          state.status = 'loading'
          state.error = null
        },
      )
      .addMatcher(
        (action) => action.type.endsWith('/fulfilled') && action.type.startsWith('banking/'),
        (state) => {
          state.status = 'succeeded'
          state.error = null
        },
      )
      .addMatcher(
        (action) => action.type.endsWith('/rejected') && action.type.startsWith('banking/'),
        (state, action) => {
          state.status = 'failed'
          if (action.type !== restoreSession.rejected.type) {
            state.error = action.payload || action.error.message || 'The request failed.'
          }
        },
      )
  },
})

export const { clearError, clearTransactions } = bankingSlice.actions

export const store = configureStore({
  reducer: { banking: bankingSlice.reducer },
})
