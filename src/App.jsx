import { useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import {
  applyForLoan,
  clearError,
  clearTransactions,
  closeCustomerAccount,
  createCustomer,
  deposit,
  loadCustomerHistory,
  loadDashboard,
  login as loginEmployee,
  logout,
  reviewLoan,
  restoreSession,
  submitSupportMessage,
  transfer,
  updateCustomer,
  withdraw,
} from './store.js'
import './App.css'

const formatCurrency = (amount) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount)

const formatDate = (date) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date))

const initialForm = {
  name: '',
  email: '',
  password: '',
  amount: '',
  recipientAccountNumber: '',
  termMonths: '12',
  message: '',
}

function App() {
  const dispatch = useDispatch()
  const { user, accounts, transactions, historyAccountId, loans, error: apiError, status } = useSelector((state) => state.banking)
  const [section, setSection] = useState('home')
  const [selectedAccountId, setSelectedAccountId] = useState(null)
  const [action, setAction] = useState('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [newCustomerOpen, setNewCustomerOpen] = useState(false)
  const [editCustomer, setEditCustomer] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [form, setForm] = useState(initialForm)

  const selectedAccount = useMemo(
    () => accounts.find((account) => account.id === selectedAccountId) || accounts[0] || null,
    [accounts, selectedAccountId],
  )

  useEffect(() => {
    dispatch(restoreSession())
  }, [dispatch])

  useEffect(() => {
    if (user) dispatch(loadDashboard())
  }, [dispatch, user])

  const clearFeedback = () => {
    setNotice('')
    setError('')
    dispatch(clearError())
  }

  const goTo = (destination) => {
    if (destination !== 'home' && !user) {
      destination = 'login'
    }
    setSection(destination)
    setMenuOpen(false)
    setAction('overview')
    setNewCustomerOpen(false)
    setEditCustomer(false)
    setForm(initialForm)
    clearFeedback()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const updateForm = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const runRequest = async (request, successMessage) => {
    clearFeedback()
    try {
      await dispatch(request).unwrap()
      setNotice(successMessage)
      return true
    } catch (requestError) {
      setError(typeof requestError === 'string' ? requestError : requestError?.message || 'The request could not be completed.')
      return false
    }
  }

  const handleLogin = async (event) => {
    event.preventDefault()
    const success = await runRequest(
      loginEmployee({ email: form.email.trim(), password: form.password }),
      'Employee sign in successful.',
    )
    if (success) {
      setForm(initialForm)
      setSection('home')
    }
  }

  const handleLogout = async () => {
    const success = await runRequest(logout(), 'You have signed out.')
    if (success) {
      setSection('home')
      setSelectedAccountId(null)
      setMenuOpen(false)
    }
  }

  const handleCreateCustomer = async (event) => {
    event.preventDefault()
    const result = await runRequest(
      createCustomer({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      }),
      'Customer and account created successfully.',
    )
    if (result) {
      setForm(initialForm)
      setNewCustomerOpen(false)
    }
  }

  const handleUpdateCustomer = async (event) => {
    event.preventDefault()
    if (!selectedAccount) return
    const result = await runRequest(
      updateCustomer({
        id: selectedAccount.id,
        name: form.name.trim(),
        email: form.email.trim(),
      }),
      'Customer details updated.',
    )
    if (result) {
      setEditCustomer(false)
      setForm(initialForm)
    }
  }

  const handleCloseAccount = async () => {
    if (!selectedAccount) return
    const confirmed = window.confirm(`Close ${selectedAccount.accountNumber}? This can only be done when its balance is zero.`)
    if (!confirmed) return
    await runRequest(closeCustomerAccount(selectedAccount.id), 'Customer account closed.')
  }

  const chooseAccount = (account) => {
    setSelectedAccountId(account.id)
    setAction('overview')
    setEditCustomer(false)
    setForm(initialForm)
    clearFeedback()
    dispatch(clearTransactions())
  }

  const chooseAction = (nextAction) => {
    setAction(nextAction)
    setEditCustomer(false)
    setForm(initialForm)
    clearFeedback()
    if (nextAction === 'history' && selectedAccount) {
      dispatch(loadCustomerHistory(selectedAccount.id))
    }
  }

  const handleTransaction = async (event) => {
    event.preventDefault()
    if (!selectedAccount) return
    const amount = form.amount
    let request
    let description

    if (action === 'deposit') {
      request = deposit({ accountId: selectedAccount.id, amount })
      description = `${formatCurrency(Number(amount))} deposited to ${selectedAccount.name}'s account.`
    } else if (action === 'withdraw') {
      request = withdraw({ accountId: selectedAccount.id, amount })
      description = `${formatCurrency(Number(amount))} withdrawn from ${selectedAccount.name}'s account.`
    } else {
      request = transfer({
        accountId: selectedAccount.id,
        amount,
        recipientAccountNumber: form.recipientAccountNumber,
      })
      description = `${formatCurrency(Number(amount))} transferred successfully.`
    }

    if (await runRequest(request, description)) {
      setForm(initialForm)
    }
  }

  const handleLoanApplication = async (event) => {
    event.preventDefault()
    if (!selectedAccount) return
    if (await runRequest(
      applyForLoan({
        accountId: selectedAccount.id,
        principal: form.amount,
        termMonths: Number(form.termMonths),
      }),
      'Loan check added to the review queue.',
    )) {
      setForm(initialForm)
      setAction('overview')
      setSection('loans')
    }
  }

  const handleLoanReview = async (loanId, status) => {
    await runRequest(
      reviewLoan({ loanId, status }),
      `Loan request ${status}.`,
    )
  }

  const handleSupportMessage = async (event, type) => {
    event.preventDefault()
    if (await runRequest(
      submitSupportMessage({
        name: form.name.trim(),
        email: form.email.trim(),
        message: form.message.trim(),
        type,
      }),
      type === 'complaint' ? 'Your complaint has been received.' : 'Your message has been received.',
    )) {
      setForm(initialForm)
    }
  }

  const transactionsForSelected = historyAccountId === selectedAccount?.id ? transactions : []
  const pendingLoans = loans.filter((loan) => loan.status === 'pending').length

  return (
    <div className={`app-shell page-${section}`}>
      <header className="site-header">
        <button className="brand" type="button" onClick={() => goTo('home')} aria-label="Go to home">
          <img src="/Logo.png" alt="" />
          <span><strong>BHARTIYA</strong><small>DHANSURAKSHA BANK</small></span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={section === 'home' ? 'nav-active' : ''} type="button" onClick={() => goTo('home')}>Home</button>
          <button className={section === 'users' ? 'nav-active' : ''} type="button" onClick={() => goTo('users')}>Users</button>
          <button className={section === 'loans' ? 'nav-active' : ''} type="button" onClick={() => goTo('loans')}>Loan checks{pendingLoans > 0 && <span className="nav-count">{pendingLoans}</span>}</button>
        </nav>
        <div className="header-right">
          {user && <span className="employee-label"><span className="secure-dot" /> Staff desk · {user.name}</span>}
          <div className="menu-wrap">
            <button
              type="button"
              className={`menu-toggle ${menuOpen ? 'is-open' : ''}`}
              onClick={() => setMenuOpen((current) => !current)}
              aria-label={menuOpen ? 'Close account menu' : 'Open account menu'}
              aria-expanded={menuOpen}
            ><span /><span /><span /></button>
            {menuOpen && <div className="menu-panel">
              {user
                ? <button type="button" onClick={handleLogout}>Sign out</button>
                : <button type="button" onClick={() => goTo('login')}>Employee sign in</button>}
            </div>}
          </div>
        </div>
      </header>

      <main>
        {section === 'home' && (
          <>
            <section className="hero-section">
              <div className="hero-content">
                <p className="eyebrow"><span /> EMPLOYEE BANKING DESK</p>
                <h1>Good banking<br /><em>starts with care.</em></h1>
                <p className="hero-copy">A clear view of every customer account, with the tools to help at every step.</p>
                <div className="hero-actions">
                  <button className="button button-primary" type="button" onClick={() => goTo('users')}>Open user directory <span>↗</span></button>
                  {!user && <button className="button button-quiet" type="button" onClick={() => goTo('login')}>Employee sign in <span>→</span></button>}
                </div>
                <div className="hero-trust"><span className="trust-check">✓</span> Staff-only account access <span className="trust-divider" /> <span className="trust-check">✓</span> Account actions are recorded</div>
              </div>
              <a className="scroll-cue" href="#services"><span /> SCROLL TO EXPLORE</a>
            </section>

            <section className="welcome-strip">
              <div><span className="welcome-overline">{user ? `WELCOME BACK, ${user.name.toUpperCase()}` : 'BHARTIYA DHANSURAKSHA BANK'}</span><h2>One desk. Every customer.</h2></div>
              <div className="staff-stats">
                <div><span>ACTIVE ACCOUNTS</span><strong>{accounts.filter((account) => account.status === 'active').length}</strong></div>
                <div><span>LOAN CHECKS PENDING</span><strong>{pendingLoans}</strong></div>
                <button className="text-link" type="button" onClick={() => goTo('users')}>View users <span>→</span></button>
              </div>
            </section>

            <section className="services-section" id="services">
              <div className="section-heading">
                <div><p className="eyebrow">EMPLOYEE TOOLS</p><h2>Manage with <em>confidence.</em></h2></div>
                <p>Find a customer to review their account, balance, and recent activity.</p>
              </div>
              <div className="service-grid">
                {[
                  ['♙', 'Customer accounts', 'Search the customer directory and select an account to assist.', 'users', 'Warm'],
                  ['↔', 'Account activity', 'Review deposits, withdrawals, and transfers in one place.', 'users', 'Sage'],
                  ['✓', 'Loan checks', 'Review pending applications and record a decision.', 'loans', 'Sand'],
                ].map(([icon, name, description, target, tone]) => (
                  <button className={`service-card ${tone.toLowerCase()}`} key={name} type="button" onClick={() => goTo(target)}>
                    <span className="service-icon">{icon}</span><span className="service-name">{name}</span><span className="service-desc">{description}</span><span className="service-link">Open <b>↗</b></span>
                  </button>
                ))}
              </div>
            </section>

            <section className="home-contact" id="contact">
              <div className="contact-intro">
                <p className="eyebrow">HERE TO HELP</p>
                <h2>Contact &<br /><em>complaints.</em></h2>
                <p>Send an enquiry or complaint to the bank team. Messages are saved for follow-up.</p>
                <div className="contact-detail"><span>CONTACT DESK</span><strong>Use the secure message form</strong><small>Add the branch phone, email, or address here when available.</small></div>
              </div>
              <form className="form-card home-contact-form" onSubmit={(event) => handleSupportMessage(event, form.supportType || 'contact')}>
                <div className="form-card-heading"><span className="form-icon">✉</span><div><h2>Send us a message</h2><p>Choose the message type and our team will follow up.</p></div></div>
                <div className="contact-fields">
                  <label>Your name<input name="name" value={form.name} onChange={updateForm} placeholder="Full name" required /></label>
                  <label>Email address<input name="email" type="email" value={form.email} onChange={updateForm} placeholder="you@example.com" required /></label>
                </div>
                <label>What can we help with?<select name="supportType" value={form.supportType || 'contact'} onChange={updateForm}><option value="contact">General contact</option><option value="query">General enquiry</option><option value="complaint">Complaint</option></select></label>
                <label>Your message<textarea name="message" rows="4" value={form.message} onChange={updateForm} placeholder="Write your message…" required /></label>
                {(error || apiError) && <div className="error-message" role="alert">{error || apiError}</div>}
                {notice && <div className="notice" role="status">{notice}</div>}
                <button className="button button-primary form-submit" type="submit" disabled={status === 'loading'}>Send message <span>→</span></button>
              </form>
            </section>
          </>
        )}

        {section === 'login' && (
          <section className="workspace login-workspace">
            <div className="workspace-heading">
              <p className="eyebrow">STAFF ACCESS</p>
              <h1>Employee sign in</h1>
              <p className="workspace-intro">Sign in with the employee account created by the one-time setup command.</p>
            </div>
            {(error || apiError) && <div className="error-message" role="alert">{error || apiError}</div>}
            <form className="form-card narrow-card" onSubmit={handleLogin}>
              <div className="form-card-heading"><span className="form-icon">⌑</span><div><h2>Welcome to your desk.</h2><p>Employee access only.</p></div></div>
              <label>Email address<input name="email" type="email" value={form.email} onChange={updateForm} placeholder="employee@bank.com" autoComplete="username" required /></label>
              <label>Password<input name="password" type="password" value={form.password} onChange={updateForm} placeholder="Your password" autoComplete="current-password" required /></label>
              <button className="button button-primary form-submit" type="submit" disabled={status === 'loading'}>Sign in <span>→</span></button>
            </form>
          </section>
        )}

        {section === 'users' && (
          <section className="workspace users-workspace">
            <div className="workspace-heading workspace-heading-row">
              <div><p className="eyebrow">CUSTOMER DIRECTORY</p><h1>Users</h1><p className="workspace-intro">Select a customer to view and manage their account.</p></div>
              <button className="button button-primary" type="button" onClick={() => { setNewCustomerOpen((current) => !current); setForm(initialForm); clearFeedback() }}>{newCustomerOpen ? 'Cancel' : '+ Create user'}</button>
            </div>
            {(error || apiError) && <div className="error-message" role="alert">{error || apiError}</div>}
            {notice && <div className="notice" role="status"><span>✓</span>{notice}</div>}
            {newCustomerOpen && <form className="form-card create-customer-card" onSubmit={handleCreateCustomer}>
              <div className="form-card-heading"><span className="form-icon">＋</span><div><h2>Create a customer account</h2><p>Set an initial password for the customer to keep privately.</p></div></div>
              <div className="contact-fields">
                <label>Full name<input name="name" value={form.name} onChange={updateForm} autoComplete="name" required /></label>
                <label>Email address<input name="email" type="email" value={form.email} onChange={updateForm} autoComplete="email" required /></label>
              </div>
              <label>Temporary password<input name="password" type="password" value={form.password} onChange={updateForm} minLength="8" maxLength="72" required /></label>
              <button className="button button-primary form-submit" type="submit" disabled={status === 'loading'}>Create customer <span>→</span></button>
            </form>}

            <div className="manager-layout">
              <aside className="customer-directory">
                <div className="directory-heading"><span>ALL CUSTOMERS</span><strong>{accounts.length}</strong></div>
                <label className="search-field"><span>⌕</span><input aria-label="Search users" placeholder="Search name or account" onChange={(event) => setForm((current) => ({ ...current, search: event.target.value }))} /></label>
                {accounts.filter((account) => {
                  const search = (form.search || '').toLowerCase()
                  return `${account.name} ${account.accountNumber} ${account.email}`.toLowerCase().includes(search)
                }).map((account) => (
                  <button className={`directory-user ${selectedAccount?.id === account.id ? 'directory-user-active' : ''}`} key={account.id} type="button" onClick={() => chooseAccount(account)}>
                    <span className="account-avatar">{account.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
                    <span className="directory-user-copy"><strong>{account.name}</strong><small>{account.accountNumber}</small></span>
                    <span className={`account-status ${account.status}`}>{account.status}</span>
                  </button>
                ))}
                {accounts.length === 0 && <p className="empty-state">No customer accounts yet.</p>}
              </aside>

              <section className="customer-detail">
                {selectedAccount ? (
                  <>
                    <div className="customer-overview">
                      <div className="customer-identity">
                        <span className="account-avatar account-avatar-large">{selectedAccount.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
                        <div><span className="welcome-overline">CUSTOMER ACCOUNT</span><h2>{selectedAccount.name}</h2><p>{selectedAccount.email}</p><small>{selectedAccount.accountNumber}</small></div>
                      </div>
                      <div className="customer-balance"><span>AVAILABLE BALANCE</span><strong>{formatCurrency(selectedAccount.balance)}</strong><small className={`account-status ${selectedAccount.status}`}>{selectedAccount.status} account</small></div>
                    </div>
                    <div className="customer-toolbar" aria-label="Account actions">
                      {[
                        ['overview', 'Overview'],
                        ['deposit', 'Deposit'],
                        ['withdraw', 'Withdraw'],
                        ['transfer', 'Transfer'],
                        ['history', 'History'],
                        ['loan', 'Loan check'],
                      ].map(([key, label]) => <button key={key} className={action === key ? 'action-active' : ''} type="button" onClick={() => chooseAction(key)}>{label}</button>)}
                    </div>

                    {action === 'overview' && (
                      <div className="account-overview-body">
                        {editCustomer ? (
                          <form className="inline-edit-form" onSubmit={handleUpdateCustomer}>
                            <h3>Edit customer details</h3>
                            <label>Full name<input name="name" value={form.name} onChange={updateForm} required /></label>
                            <label>Email address<input name="email" type="email" value={form.email} onChange={updateForm} required /></label>
                            <button className="button button-primary" type="submit" disabled={status === 'loading'}>Save changes</button>
                            <button className="text-link" type="button" onClick={() => setEditCustomer(false)}>Cancel</button>
                          </form>
                        ) : (
                          <>
                            <div className="account-facts"><div><span>ACCOUNT NUMBER</span><strong>{selectedAccount.accountNumber}</strong></div><div><span>EMAIL ADDRESS</span><strong>{selectedAccount.email}</strong></div><div><span>ACCOUNT STATUS</span><strong className="capitalize">{selectedAccount.status}</strong></div></div>
                            <div className="overview-actions"><button className="button button-outline" type="button" onClick={() => { setForm({ ...initialForm, name: selectedAccount.name, email: selectedAccount.email }); setEditCustomer(true) }}>Edit customer details</button><button className="button button-outline danger-outline" type="button" onClick={handleCloseAccount} disabled={selectedAccount.status !== 'active'}>Close account</button></div>
                          </>
                        )}
                      </div>
                    )}

                    {['deposit', 'withdraw', 'transfer'].includes(action) && (
                      <form className={`action-form action-${action}`} onSubmit={handleTransaction}>
                        <div className="form-card-heading"><span className="form-icon">{action === 'deposit' ? '＋' : action === 'withdraw' ? '−' : '↗'}</span><div><h2>{action[0].toUpperCase() + action.slice(1)} funds</h2><p>Selected account: {selectedAccount.accountNumber}</p></div></div>
                        {action === 'transfer' && <label>Transfer to<select name="recipientAccountNumber" value={form.recipientAccountNumber} onChange={updateForm} required><option value="">Select a customer account</option>{accounts.filter((account) => account.id !== selectedAccount.id && account.status === 'active').map((account) => <option key={account.id} value={account.accountNumber}>{account.name} · {account.accountNumber}</option>)}</select></label>}
                        <label>Amount<span className="input-wrap"><span>₹</span><input name="amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={updateForm} placeholder="0.00" required /></span></label>
                        <p className="form-hint">Available balance: {formatCurrency(selectedAccount.balance)}</p>
                        <button className="button button-primary" type="submit" disabled={status === 'loading' || selectedAccount.status !== 'active'}>Confirm {action} <span>→</span></button>
                      </form>
                    )}

                    {action === 'history' && (
                      <div className="customer-history">
                        <h3>Account history</h3>
                        {transactionsForSelected.map((transaction) => <div className="transaction-row" key={transaction.id}><span className={`transaction-icon ${transaction.amount > 0 ? 'positive' : ''}`}>{transaction.amount > 0 ? '↓' : '↑'}</span><div><strong>{transaction.detail}</strong><small>{transaction.type} · {formatDate(transaction.date)}</small></div><strong className={transaction.amount > 0 ? 'amount-positive' : ''}>{transaction.amount > 0 ? '+' : '−'}{formatCurrency(Math.abs(Number(transaction.amount)))}</strong></div>)}
                        {historyAccountId !== selectedAccount.id && <p className="empty-state">Loading account history…</p>}
                        {historyAccountId === selectedAccount.id && transactionsForSelected.length === 0 && <p className="empty-state">No transactions recorded for this account.</p>}
                      </div>
                    )}

                    {action === 'loan' && (
                      <form className="action-form" onSubmit={handleLoanApplication}>
                        <div className="form-card-heading"><span className="form-icon">✓</span><div><h2>Start a loan check</h2><p>Applications are added to the review queue at 12% annual interest.</p></div></div>
                        <label>Requested amount<span className="input-wrap"><span>₹</span><input name="amount" type="number" min="0.01" step="1000" value={form.amount} onChange={updateForm} required /></span></label>
                        <label>Term<select name="termMonths" value={form.termMonths} onChange={updateForm}><option value="12">12 months</option><option value="24">24 months</option><option value="36">36 months</option><option value="60">60 months</option></select></label>
                        <button className="button button-primary" type="submit" disabled={status === 'loading'}>Add to loan checks <span>→</span></button>
                      </form>
                    )}
                  </>
                ) : <div className="customer-empty"><span className="form-icon">♙</span><h2>Select a customer</h2><p>Customer details, account balance, and service actions will appear here.</p></div>}
              </section>
            </div>
          </section>
        )}

        {section === 'loans' && (
          <section className="workspace loan-queue-workspace">
            <div className="workspace-heading"><p className="eyebrow">CREDIT REVIEW</p><h1>Loan checks</h1><p className="workspace-intro">Review applications and record an employee decision.</p></div>
            {(error || apiError) && <div className="error-message" role="alert">{error || apiError}</div>}
            {notice && <div className="notice" role="status"><span>✓</span>{notice}</div>}
            <div className="loan-queue">
              <div className="loan-queue-head"><span>CUSTOMER</span><span>ACCOUNT</span><span>REQUESTED</span><span>TERM</span><span>STATUS / ACTION</span></div>
              {loans.map((loan) => <article className="loan-queue-row" key={loan.id}>
                <div><strong>{loan.name}</strong><small>Applied {formatDate(loan.createdAt)}</small></div>
                <span>{loan.accountNumber}</span>
                <strong>{formatCurrency(loan.principal)}</strong>
                <span>{loan.termMonths} months · {loan.annualInterestRate}%</span>
                <div className="loan-review-actions">{loan.status === 'pending' ? <><button type="button" onClick={() => handleLoanReview(loan.id, 'approved')} disabled={status === 'loading'}>Approve</button><button type="button" onClick={() => handleLoanReview(loan.id, 'rejected')} disabled={status === 'loading'}>Reject</button></> : <strong className={`loan-status ${loan.status}`}>{loan.status}</strong>}</div>
              </article>)}
              {loans.length === 0 && <p className="empty-state">There are no loan applications to review.</p>}
            </div>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <button className="footer-brand" type="button" onClick={() => goTo('home')}><img src="/Logo.png" alt="" /><span>BHARTIYA DHANSURAKSHA BANK</span></button>
        <span>Employee service desk · Handle every account with care</span>
        <span className="footer-disclaimer">Internal banking demo</span>
      </footer>
    </div>
  )
}

export default App
