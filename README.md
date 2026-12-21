# GridWatch GH Backend

**Project: Community Power Outage Log & Backup Planner.** CS3139 Web Technologies, Question 1.

## Author
Kelvina Abena Agyenim-Boateng  
Academic City University  
CS3139 Web Technologies, 2026/2027

## Project overview
Backend API for GridWatch GH built with Node.js, Express, and PostgreSQL.  
Handles user accounts, outage reports, confirmations/votes, safety tips, and admin moderation:

- User registration and login (bcrypt password hashing, session tokens stored in PostgreSQL)
- Profile management (city, neighborhood, backup setup)
- Power status reports (area, status, notes, timestamp)
- Search and filter reports by area, status, and recency/confirmations
- Confirm/upvote reports (one per user per report)
- Safety & Energy-Saving Tips with category filter
- Admin moderation (verify/remove reports, publish tips, platform metrics)

## Deployment links

| Part | Host | Link |
|---|---|---|
| Backend API | Render | https://gridwatch-backend-1-kga9.onrender.com |
| Frontend (live site) | GitHub Pages | https://starrykel.github.io/gridwatch-frontend/ |
| Backend repository | GitHub | https://github.com/Starrykel/gridwatch-backend.git |
| Frontend repository | GitHub | https://github.com/Starrykel/gridwatch-frontend.git |

## Login details

| Role | Email | Password |
|---|---|---|
| Regular user | testuser@example.com | password123 |
| Admin | testuser@example.com | password123 |

To promote a user to admin, run in pgAdmin:
```sql
UPDATE users SET role = 'admin' WHERE email = 'testuser@example.com';
```
Then log out and log in again.

## Feature checklist

### 1. Accounts & Location Profiles
- ✅ User registration with bcrypt password hashing
- ✅ User login returning a session token
- ✅ City, neighborhood, and backup setup saved
- ✅ Profile view and update

### 2. Outage & Power Status Feed
- ✅ Post live power status reports (area, status, notes, timestamp)
- ✅ Search/filter by area, status, and sort by recent or confirmation count

### 3. Community Advisories, Tips & Verification
- ✅ Confirm/upvote reports with duplicate prevention
- ✅ Safety & Energy-Saving Tips with category filter
- ✅ Area reports accessible via filter

### 4. Admin Moderation & Insights
- ✅ Admin-only role checks on all admin routes
- ✅ Verify reports
- ✅ Remove reports
- ✅ Publish official safety tips
- ✅ Platform metrics: total reports, active outage areas, registered users

### Deployment
- ✅ Backend on Render
- ✅ Frontend on GitHub Pages

## API Summary

| Method | Route | Access |
|---|---|---|
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| GET / PUT | `/api/profile` | Logged-in user |
| GET | `/api/reports` (query: `area`, `status`, `sort`) | Public |
| POST | `/api/reports` | Logged-in user |
| POST | `/api/reports/:id/vote` | Logged-in user |
| GET | `/api/tips` (query: `category`) | Public |
| POST | `/api/tips` | Admin |
| PUT | `/api/admin/reports/:id/verify` | Admin |
| PUT | `/api/admin/reports/:id/remove` | Admin |
| GET | `/api/admin/metrics` | Admin |

## Security
- Passwords are hashed with bcrypt before storing.
- Logins use random 32-byte session tokens stored in the `sessions` table; requests send `Authorization: Bearer <token>`.
- Admin role is checked on the server for every admin route (403 if not admin).
- All database queries use parameterized `$1, $2` placeholders, so user text cannot alter SQL.
- Duplicate votes are blocked by a `UNIQUE(report_id, user_id)` constraint and a pre-check.
- Errors return clear JSON `{ error: ... }` messages instead of crashing the server.

## Tech stack
- Node.js and Express
- PostgreSQL (`pg` library)
- `bcrypt` and Node's built-in `crypto` for session tokens
- `cors`, `dotenv`, `express.json()`

## Known limits
- No photo uploads.
- No real-time push updates (reports refresh on page load / filter apply).
- Admin cannot edit tips (publish only; edit not implemented).
- Free Render backend sleeps after inactivity.

## AI Accountability & Attribution Log

AI tools used: ChatGPT (and GitHub Copilot was used for correcting some small typos, other than that it was mostly turned off).  
I am responsible for every line I submit. Below is a full record of what was already from class, what AI suggested, and what I fixed or verified myself.

### What was already from class (`student-api`)
- Express routes (`app.post`, `app.get`, `app.put`)
- `pg` Pool connection in `db.js`
- `try/catch` in every route
- `RETURNING *` after INSERT/UPDATE
- `error.code === '23505'` for duplicate handling
- Testing endpoints with Thunder Client
- `.env` + `dotenv` with `DATABASE_URL`

### What was new (AI suggested, I tested and fixed myself)
- `bcrypt` password hashing and `crypto.randomBytes` session tokens (no JWT — JWT was not taught) — tested register → login → token → protected route in Thunder Client and confirmed hash and token stored in DB.
- `getUserFromToken()` reading `Authorization: Bearer` and joining `sessions` with `users` — verified the SQL and tested protected routes with and without a token.
- Duplicate-vote prevention — verified in Thunder Client that a second vote returns `409`.
- Subquery for vote count: `(SELECT COUNT(*) FROM votes WHERE votes.report_id = reports.id) AS vote_count`.
- `process.env.PORT || 3003` — deployed to Render and confirmed the server used Render's assigned PORT.
- `pool.on('error', ...)` idle client error handler.

### Bugs and issues I fixed myself
- `psql` not installed locally → used Render PostgreSQL via pgAdmin instead of installing Postgres on Mac.
- `npm install` failed with `ETIMEDOUT / errno -60` → switched registry to `https://registry.npmmirror.com`.
- `Cannot find module 'dotenv'` → ran `npm install dotenv`.
- `node server.js` "Cannot find module" → was running from parent `GridWatch` folder; fixed with `cd gridwatch-backend`.
- DB SSL rejection on Render → added `ssl: { rejectUnauthorized: false }` in `db.js`.
- Only `tips` table existed after CREATE SQL → ran DROP + CREATE together in one Query Tool execution.
- `relation "tips" already exists` → added `DROP TABLE IF EXISTS ... CASCADE` before CREATE.
- Many `server.js` typos (`res.staus`, `email.password_hash`, `votes.reports_id`, `result.row`, missing `)`, `COUNT()*`, `ocunt`, `registeredUsers[0]`, `neghborhood`, duplicate verify route, missing `WHERE category=$1`, etc.) → fixed every one line by line and re-tested each route in Thunder Client.
- `err.message` inside a catch parameter named `error` → read terminal trace, changed to `error.message`.
- Port 3003 already in use → `lsof -i :3003` → `kill -9 8821` (first typed `<8821>` with angle brackets → zsh parse error).
- Thunder Client `req.body` undefined → switched from Query tab to **Body → JSON**.
- `400 Email already registered` → checked `SELECT id, email, role FROM users` in pgAdmin — user already existed.
- Wrong login URL (`/api/login` + space) → fixed to `/api/auth/login`.
- Sent report body on login request by mistake → sent `{ email, password }` instead.
- Report POST 404 (`/api/auth/reports`) → fixed to `/api/reports`.
- Admin routes returned 403 → promoted user in pgAdmin (`UPDATE users SET role='admin' ...`), logged in again.
- Frontend sent `backup_setup`, backend destructured `backupSetup` → updated backend to accept both: `req.body.backup_setup || req.body.backupSetup`.
- Internal vs External Database URL on Render → used Internal Database URL in the Render Web Service env var and External Database URL for local/pgAdmin testing.

### Personal reflection
During backend testing, a recurring bug was that POST requests in Thunder Client kept returning `500` or `400` because my route code had small typos that only showed up when a specific branch ran — for example `err.message` inside a catch block whose parameter was named `error`, which caused a second hidden crash whenever an auth lookup failed. I fixed it by reading the terminal stack trace carefully instead of guessing, and by re-testing each route immediately after each change. This taught me that backend errors often only surface on specific code paths, so testing every route with both valid and invalid inputs is essential before moving on.

## Installation (local)

```bash
git clone https://github.com/Starrykel/gridwatch-backend.git
cd gridwatch-backend
```

Create a `.env` file in the backend folder:

```env
DATABASE_URL=postgresql://YOUR_USER:YOUR_PASSWORD@YOUR_HOST/gridwatch
```

Create the 5 tables in pgAdmin Query Tool (`users`, `sessions`, `reports`, `votes`, `tips`), then run:

```bash
npm install
node server.js
```

Open `http://localhost:3003/` — it should return `{ "message": "GridWatch API running", ... }`.

### SQL tables

```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  city VARCHAR(100),
  neighborhood VARCHAR(100),
  backup_setup VARCHAR(50) DEFAULT 'none',
  role VARCHAR(20) DEFAULT 'user',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE sessions (
  token VARCHAR(255) PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE reports (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  area VARCHAR(100) NOT NULL,
  status VARCHAR(50) NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  is_verified BOOLEAN DEFAULT FALSE,
  is_removed BOOLEAN DEFAULT FALSE
);

CREATE TABLE votes (
  id SERIAL PRIMARY KEY,
  report_id INTEGER REFERENCES reports(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(report_id, user_id)
);

CREATE TABLE tips (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  category VARCHAR(100),
  created_at TIMESTAMP DEFAULT NOW()
);
```
