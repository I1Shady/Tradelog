# TradeLog deployment: Vercel + Supabase

This branch separates the Vite frontend and Express API into two Vercel projects. Supabase provides PostgreSQL; authentication remains in the TradeLog API (password hashes and server-side sessions are retained).

## 1. Supabase

Use the Supabase Transaction Pooler URI (port 6543) as `DATABASE_URL`. Keep the password encoded if it contains URI-reserved characters. Never put this value in the frontend.

The API creates the `users`, `sessions`, and `journal_entries` tables on first request. The API connects with the PostgreSQL `pg` driver, not the Supabase client SDK.

## 2. Deploy the API

Create a Vercel project from this repository:

- Root Directory: `backend`
- Framework Preset: Other (or Express if detected)
- Build Command: leave empty
- Install Command: `npm install`
- Output Directory: leave empty

Set these Project Environment Variables for Production (and Preview if needed):

- `DATABASE_URL`: Supabase Transaction Pooler connection URI
- `OPENROUTER_API_KEY`: your server-side OpenRouter key
- `FRONTEND_ORIGINS`: exact frontend origin, e.g. `https://tradelog.vercel.app`
- `NODE_ENV`: `production`

Deploy, then check `https://YOUR-API-DOMAIN/api/health`. It should return `{"status":"ok","database":"connected"}`.

## 3. Deploy the frontend

Create a second Vercel project from the same repository:

- Root Directory: `front`
- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- Install Command: `npm install`

Set `VITE_API_URL` to the deployed API origin, e.g. `https://tradelog-api.vercel.app`, then deploy.

After the frontend has its final Vercel domain, add that exact origin to the API project's `FRONTEND_ORIGINS` and redeploy the API. Do not include a trailing slash or a path.

## 4. Existing SQLite data

Do not delete or overwrite the old SQLite database. The repository does not contain your ignored local database file, and a Render instance's ephemeral SQLite file cannot be recovered from GitHub.

To import a local SQLite database, download/locate a backup of `tradelog.db`, install the backend dependencies locally, then run:

```bash
cd backend
SQLITE_PATH=/absolute/path/to/tradelog.db DATABASE_URL='YOUR_SUPABASE_POOLER_URI' node scripts/migrate-sqlite-to-postgres.js
```

The migration copies users (including existing scrypt password hashes), sessions, and journal entries while retaining IDs. It uses `ON CONFLICT` for IDs so it can be re-run without duplicating already imported rows. Review row counts in Supabase before switching production traffic. If old journal rows have a NULL `user_id`, assign them to the correct account before expecting them to appear in that user's journal.

## Important limits

- Vercel Functions are stateless; PostgreSQL is the persistent store.
- The current voice upload sends base64 audio in one JSON request. This branch caps JSON bodies at 4 MB to stay within serverless request limits; larger recordings need a future direct-upload/storage flow.
- Vercel Hobby function duration and OpenRouter response time can limit long transcription/AI requests.
- The in-memory rate limiter is best-effort on serverless instances, not a global distributed limit.

## Local development

Create `backend/.env` from `backend/.env.example`, set `DATABASE_URL` and `OPENROUTER_API_KEY`, then run `npm install && npm run dev` from `backend`. For the frontend, create `front/.env` with `VITE_API_URL=http://localhost:5000` and run the Vite dev server from `front`.
