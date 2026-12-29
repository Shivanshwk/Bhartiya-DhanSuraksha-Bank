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

## Deploy on Render

The app runs as one Node web service: Express serves both the built React app and `/api` from the same origin, keeping employee session cookies same-site.

Render's managed relational database product is PostgreSQL. This project uses MySQL, so first provision MySQL with a hosting provider that permits connections from Render. Use the provider's remote host, port, and credentials, and follow its network-access and TLS instructions. Do not point Render to `localhost` or a MySQL server running only on your computer.

1. Push the project to GitHub. Confirm `.env` is not committed; only `.env.example` belongs in the repository.
2. Create and configure the hosted MySQL database. Save its host, port, database name, username, and password. Create the database itself using the provider's instructions if it isn't created for you.
3. In Render, choose **New → Web Service**, connect GitHub if needed, and select this repository and branch.
4. Configure the service:
   - **Language:** Node
   - **Build command:** `npm ci && npm run build`
   - **Start command:** `npm start`
   - **Health check path:** `/api/health`
   - Choose a region near the hosted MySQL database.
5. In the service's **Environment** settings, add these variables using the values from the MySQL provider. Do not put secrets in Git:

   | Key | Value |
   | --- | --- |
   | `DB_HOST` | Hosted MySQL host name |
   | `DB_PORT` | MySQL port, usually `3306` |
   | `DB_USER` | MySQL username |
   | `DB_PASSWORD` | MySQL password |
   | `DB_NAME` | Database name |
   | `DB_SSL` | `true` if the provider requires TLS; otherwise `false` |
   | `JWT_SECRET` | Private random value at least 32 characters long |

   Render supplies `PORT`. `CLIENT_ORIGIN` can be set to your final `https://<service-name>.onrender.com` URL; the app's same-origin requests do not need a separate frontend service.
6. Save the environment and deploy. In **Logs**, wait for a successful deploy and the message `Dhansuraksha app listening on port ...`. Visit `https://<service-name>.onrender.com/api/health`; it should return `{"status":"ok"}`.
7. Initialize production tables and create the first employee. Verify you are using the **production** MySQL settings, not your local database:
   - If your Render service plan has Shell access, open the service's **Shell** and run `npm run db:setup`, then `npm run employee:create`.
   - Render Free web services do not include Shell access. In that case run both commands from a trusted local PowerShell terminal with `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `JWT_SECRET` temporarily set to the **production** values in that terminal. Use the same `JWT_SECRET` as Render. The employee command prompts for name, a unique email, and a password privately. Never paste production credentials into chat or commit them.
8. Open the deployed site, choose **Employee sign in**, and use the credentials you just created.
9. For later changes, push to the connected GitHub branch; Render automatically rebuilds and deploys it.

For a classroom presentation, use a separate hosted database with made-up customer data. Free Render services can sleep when idle and have other limitations; this setup is not for real banking workloads.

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
