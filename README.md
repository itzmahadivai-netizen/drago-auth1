# DRAGO AUTH

DRAGO AUTH is a web-based authentication and software-license management platform built with React, TypeScript, Vite, Hono, Drizzle ORM, and PostgreSQL (Neon).

## Requirements

- Node.js 22.12 or newer
- Bun 1.4 or newer
- Git

## Install

```powershell
bun install
Copy-Item .env.example .env
```

For local development, leave `DATABASE_URL` empty to use the local PGlite development database, or configure a PostgreSQL connection. Generate application secrets with:

```powershell
bun run secrets:generate
```

Never commit `.env` or paste secret values into public chats/issues.

## Development

```powershell
bun run dev
```

Open `http://localhost:3000`.

## Checks

```powershell
bun run build
bun run typecheck
bun run test
```

## Production deployment

See [DEPLOY_GUIDE_BN.md](./DEPLOY_GUIDE_BN.md) for the step-by-step GitHub, Vercel, Neon, migration, and first-owner setup instructions.

## Main features

- Username/password authentication and session management
- Role-based administration (Owner, Admin, Moderator, User)
- Application and license-key management
- HWID/device binding and reset controls
- Audit/security logs and announcements
- Hono API endpoints for application SDK clients

## API

The Hono API is mounted under `/api`. The health endpoint is `/api/health`. Vercel entry points are in `api/index.ts` and `api/[...path].ts`.
