# Free CRM on Cloudflare Workers + D1

A self-hosted, zero-cost CRM: contacts, companies, deals pipeline and tasks.
Runs entirely on Cloudflare's free plan — Workers (static + API) and D1 (SQLite).

## What's inside

```
crm/
├── schema.sql          # D1 tables + indexes
├── wrangler.toml       # Worker config + D1 binding
├── src/worker.js       # REST API (/api/*) + serves the UI
└── public/index.html   # Single-page UI (vanilla JS, no build step)
```

## Deploy (5 minutes)

```bash
cd crm
npm install -D wrangler

# 1. Create the database
npx wrangler d1 create crm-db
#    → copy the database_id into wrangler.toml

# 2. Create the tables
npx wrangler d1 execute crm-db --remote --file=./schema.sql

# 3. Ship it
npx wrangler deploy
```

`wrangler deploy` prints a URL like `https://crm.<your-subdomain>.workers.dev` — that's your CRM.

## Local development

```bash
npx wrangler d1 execute crm-db --local --file=./schema.sql
npx wrangler dev
```

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/bootstrap` | all records + dashboard stats |
| GET | `/api/:resource` | list (`companies`, `contacts`, `deals`, `activities`) |
| POST | `/api/:resource` | create |
| PUT | `/api/:resource/:id` | update |
| DELETE | `/api/:resource/:id` | delete |

## Before you invite the team

The app ships **without authentication** so it works instantly. Anyone with the URL
can read and write data. To lock it down, put it behind **Cloudflare Access**
(Zero Trust → Access → Applications → Self-hosted), which is free for up to 50 users,
and add a policy allowing only your email domain. No code changes needed.

## Extending

- Custom fields → add a column in `schema.sql`, then add it to `RESOURCES` in `src/worker.js` and `SCHEMA` in `public/index.html`.
- Import from another CRM → `npx wrangler d1 execute crm-db --remote --file=import.sql` with `INSERT` statements.
- Backups → `npx wrangler d1 export crm-db --remote --output=backup.sql`
