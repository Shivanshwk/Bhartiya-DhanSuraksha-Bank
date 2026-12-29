To login as Employee- 
Email - shiva123@gmail.com
Password - Bank@123

# Bhartiya Dhansuraksha Bank

An employee banking desk built with React, Redux, Express, and MySQL. Employees can search customer accounts, manage account details and transactions, and review loan checks.

## Requirements

- Node.js 20.19+ or 22.12+
- MySQL 8+ (or a compatible MySQL server)

## Local setup

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Create the database in MySQL Workbench. Use the same name configured by `DB_NAME` in `.env`:

   ```sql
   CREATE DATABASE bhartiya_dhansuraksha_bank
     CHARACTER SET utf8mb4
     COLLATE utf8mb4_unicode_ci;
   ```

3. Copy `.env.example` to `.env`. Set your MySQL username, password, database name, and a private random `JWT_SECRET` of at least 32 characters. Keep `.env` private; it is ignored by Git.

4. Create or update the database tables:

   ```powershell
   npm run db:setup
   ```

5. Create the first employee login. The password is entered privately in the terminal. This initial setup command can only be used once:

   ```powershell
   npm run employee:create
   ```

6. Start the API and frontend in separate terminals:

   ```powershell
   npm run server
   ```

   ```powershell
   npm run dev
   ```

   Open the Vite URL shown in the frontend terminal. During development, Vite proxies `/api` requests to `http://localhost:3001`.

## Employee API

- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/accounts`, `POST /api/accounts`, `PATCH /api/accounts/:accountId`, `DELETE /api/accounts/:accountId`
- `GET /api/transactions/:accountId`
- `POST /api/transactions/:accountId/deposit`, `/withdraw`, `/transfer`
- `GET /api/loans`, `POST /api/loans`, `PATCH /api/loans/:loanId`
- `POST /api/support`
- `GET /api/health`

Customer directory and account-action endpoints require an employee session. Employee roles are checked against MySQL for each protected request. Passwords are hashed before storage; session cookies are HTTP-only. Transfers and balance changes use MySQL transactions and retain transaction records when an account is closed.

## Checks

```powershell
npm run lint
npm run build
```

This is a learning project, not production banking software. Do not use it to hold real funds or sensitive customer data without a security review, HTTPS deployment, operational monitoring, recovery procedures, and applicable regulatory controls.
