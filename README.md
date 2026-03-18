# Affiliate OS (Vite + Vanilla JS)

Rebuild of the single-file prototype into a deployable web app:

- Vite frontend: `index.html` / `style.css` / `main.js`
- Express API (Vercel serverless): `api/index.js`
- Anthropic calls are **server-side only** (`ANTHROPIC_API_KEY` never touches the browser)
- Auth + per-user persistence via Clerk (stored in **Clerk private metadata**)

## Setup

1. Install deps

```bash
npm install
```

2. Create `.env`

Copy `.env.example` → `.env` and fill:

- `ANTHROPIC_API_KEY`
- `CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `VITE_CLERK_PUBLISHABLE_KEY` (same value as `CLERK_PUBLISHABLE_KEY`)

3. Run dev

```bash
npm run dev
```

Frontend: `http://localhost:5173`  
API: `http://localhost:8787`

## Deploy (Vercel)

- Add the same environment variables in Vercel project settings
- Deploy as a standard Vite app (build: `npm run build`, output: `dist`)
- API routes are rewritten to `api/index.js` via `vercel.json`

## Domain

Intended production domain: `scrptd.shop`

