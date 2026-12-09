# DRAGO AUTH — Vercel Serverless API

- `index.ts` handles the `/api` entry point.
- `[...path].ts` forwards nested `/api/*` routes to the shared Hono application in `server/app.ts`.
- API routes are mounted under `/api`; the health endpoint is `/api/health`.

Configure the required production environment variables in Vercel before using authentication or database-backed API features. See `DEPLOY_GUIDE_BN.md` in the project root.
