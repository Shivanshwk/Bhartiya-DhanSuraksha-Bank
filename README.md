# Live Link - https://bhartiya-dhansuraksha-bank.onrender.com

# To Test(Employee Login) - 

  Email - shiva123@gmail.com
  Password - Bank@123


# Bhartiya Dhansuraksha Bank

An employee banking desk built with React, Redux, Express, and MongoDB. Employees can search customer accounts, manage account details and transactions, and review loan checks.

## Requirements

- Node.js 20.19+ or 22.12+
- MongoDB Atlas or a MongoDB replica set (multi-document transactions are used for account transfers)

## Local setup

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Create a MongoDB database/user. For a hosted database, MongoDB Atlas is the simplest option:
   - Create a free cluster and a database user.
   - Add your current IP to the Atlas network access list for local development.
   - Copy the Node.js connection string from **Connect → Drivers**.
   - Replace its username/password placeholders. URL-encode special characters in the password.

3. Copy `.env.example` to `.env`. Set `MONGODB_URI` to your connection string, `MONGODB_DB_NAME` to the database name, and `JWT_SECRET` to a private random value at least 32 characters long. `.env` is ignored by Git; do not commit it.

4. Create indexes:

   ```powershell
   npm run db:setup
   ```

   MongoDB creates the database and collections when the application first writes documents; `db:setup` creates the indexes used by the app.

5. Create the first employee login. The password is entered privately and the setup command can only be used once:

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

The app runs as one Node web service: Express serves both the built React app and `/api` from the same origin. Render's managed database offering is PostgreSQL, so use MongoDB Atlas or another hosted MongoDB provider for this MongoDB app.

1. Push the latest project changes to GitHub. Do not commit `.env`.
2. In Render, choose **New → Web Service**, connect GitHub, and select this repository and branch.
3. Configure:
   - **Language:** Node
   - **Build command:** `npm ci && npm run build`
   - **Start command:** `npm start`
   - **Health check path:** `/api/health`
4. In Render's **Environment** settings, add:
   - `MONGODB_URI`: your hosted MongoDB connection string
   - `MONGODB_DB_NAME`: `bhartiya_dhansuraksha_bank` (or your chosen name)
   - `JWT_SECRET`: a private random value at least 32 characters long
   - `CLIENT_ORIGIN`: optional; set to the final `https://<service-name>.onrender.com` URL

   Render supplies `PORT`. In MongoDB Atlas, allow connections from Render using the Atlas network access configuration. For a public demo, use only made-up customer data and follow Atlas's current connection security guidance.
5. Deploy and wait for `Dhansuraksha app listening on port ...` in Render logs. Visit `https://<service-name>.onrender.com/api/health`; it should return `{"status":"ok"}`.
6. Initialize database indexes and create the employee login:
   - On a Render plan with Shell access, open the service's **Shell** and run `npm run db:setup`, then `npm run employee:create`.
   - Render Free services do not include Shell access. Run both commands from a trusted local PowerShell terminal with `MONGODB_URI`, `MONGODB_DB_NAME`, and `JWT_SECRET` temporarily set to the **production** values. The employee setup prompts for a name, unique email, and password. Never commit or share the connection string.
7. Open the Render URL and sign in with the employee account you just created. Later pushes to the connected branch trigger new deployments.

Free app/database plans have usage and availability limits. This is a learning/presentation project, not production banking software.

## API routes

- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/accounts`, `POST /api/accounts`, `PATCH /api/accounts/:accountId`, `DELETE /api/accounts/:accountId`
- `GET /api/transactions/:accountId`
- `POST /api/transactions/:accountId/deposit`, `/withdraw`, `/transfer`
- `GET /api/loans`, `POST /api/loans`, `PATCH /api/loans/:loanId`
- `POST /api/support`
- `GET /api/health`

Customer account details are embedded in user documents. Growing transaction history, loan applications, and support messages are stored in separate collections. Account transfers and their ledger records use MongoDB transactions, so use a replica-set deployment such as MongoDB Atlas.

## Checks

```powershell
npm run lint
npm run build
```
