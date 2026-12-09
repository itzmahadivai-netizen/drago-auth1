# DRAGO AUTH — দ্রুত Setup (GitHub + Neon + Vercel)

## 1) Local project ready

Node.js 22.12+ লাগবে। ZIP extract করে VS Code-এ `drago-auth` folder খুলুন। Terminal-এ:

```powershell
npm install
Copy-Item .env.example .env
npm run secrets:generate
```

`npm run secrets:generate` থেকে পাওয়া secret values `.env`-এ বসান। `.env` কখনো GitHub-এ push করবেন না।

## 2) Neon database তৈরি

1. https://neon.tech এ Sign up → New Project → PostgreSQL তৈরি করুন।
2. Neon থেকে **Pooled connection string** কপি করে `.env`-এর `DATABASE_URL`-এ বসান।
3. **Direct/unpooled connection string** কপি করে `DATABASE_URL_UNPOOLED`-এ বসান।
4. `.env`-এ `JWT_ACCESS_SECRET`, `SESSION_SIGNING_SECRET`, `REFRESH_TOKEN_SECRET`, `HMAC_MASTER_SECRET`, `ED25519_PRIVATE_KEY`, `ED25519_PUBLIC_KEY`-এ generate করা values বসান। PEM key value base64 করা অবস্থায় output হয়—পুরো output হুবহু বসাবেন।
5. `.env`-এ `EMAIL_PROVIDER="console"` রাখুন। Email service পরে configure করা যাবে।

Migration চালান:

```powershell
npm run db:migrate
```

## 3) Local test

```powershell
npm run build
npm run typecheck
npm run test
npm run dev
```

Browser: http://localhost:3000
API health: http://localhost:3000/api/health
Health response-এ `status: "ok"`, `db: true`, `driver: "neon"` থাকতে হবে।

## 4) GitHub-এ push

GitHub-এ New repository তৈরি করুন (Private recommended)। তারপর project root থেকে:

```powershell
git init
git branch -M main
git add .
git status
```

`git status`-এ `.env`, `node_modules`, `.git` বা secret দেখা গেলে commit করবেন না। এরপর নিজের GitHub URL বসিয়ে:

```powershell
git commit -m "Deploy DRAGO AUTH"
git remote add origin https://github.com/USERNAME/REPOSITORY.git
git push -u origin main
```

আগে থেকেই `origin` থাকলে `git remote set-url origin https://github.com/USERNAME/REPOSITORY.git` ব্যবহার করুন।

## 5) Vercel host

1. https://vercel.com → Add New → Project → GitHub repository Import।
2. Framework: **Vite**; Root Directory: project root।
3. Build Command: `npm run vercel-build`। Output Directory: `dist`। Install Command: `npm install`।
4. Deploy-এর আগে Vercel → Settings → Environment Variables-এ Production, Preview, Development যেসব environment ব্যবহার করবেন সেখানে যোগ করুন:

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon pooled URL |
| `DATABASE_URL_UNPOOLED` | Neon direct URL |
| `APP_URL` | `https://YOUR-PROJECT.vercel.app` |
| `CORS_ALLOWED_ORIGINS` | `https://YOUR-PROJECT.vercel.app` |
| `JWT_ACCESS_SECRET` | generated secret |
| `SESSION_SIGNING_SECRET` | generated secret |
| `REFRESH_TOKEN_SECRET` | generated secret |
| `HMAC_MASTER_SECRET` | generated secret |
| `ED25519_PRIVATE_KEY` | generated private key (base64 output) |
| `ED25519_PUBLIC_KEY` | generated public key (base64 output) |
| `EMAIL_PROVIDER` | `console` |

`OWNER_USERNAME`, `OWNER_EMAIL`, `OWNER_PASSWORD` ফাঁকা রাখুন যদি Register page দিয়ে প্রথম Owner তৈরি করেন। Production-এ Owner bootstrap ব্যবহার করলে তিনটিই সেট করুন; password কমপক্ষে 10 characters হতে হবে।

5. Save → Deploy/Redeploy।

## 6) Production verification

এই URL খুলুন:

```text
https://YOUR-PROJECT.vercel.app/api/health
```

সঠিক হলে `status: "ok"`, `db: true`, `driver: "neon"` আসবে। এরপর `/register` থেকে প্রথম account তৈরি করুন। প্রথম account-টি Owner হবে—তাই registration link অন্য কাউকে দেওয়ার আগে নিজের account তৈরি করুন। Recovery codes নিরাপদে সংরক্ষণ করুন।

## গুরুত্বপূর্ণ

- Neon migration local machine থেকে একবার চালাতে হবে; Vercel build-এর সময় migration চালানো হয় না।
- `.env`/database URL/secret কখনো chat, screenshot বা GitHub-এ দেবেন না।
- `api/index.ts` এবং `api/[...path].ts` Vercel API endpoints।
- Vercel deployment `Ready` হলেই DB/auth verified হয় না; `/api/health` এবং register/login test করতে হবে।


## Vercel API routing note

- `api/index.ts` serves `/api`.
- `api/[...path].ts` serves `/api/*` and forwards requests to the Hono app.
- The Hono app already uses `.basePath('/api')`; do not add `/api` a second time
  to route definitions.
- The SPA rewrite deliberately excludes `/api` and `/api/*`.

After pushing this version, test:
`https://YOUR-PROJECT.vercel.app/api/health`

A `FUNCTION_INVOCATION_FAILED` response is a serverless runtime crash, not proof
that the rewrite is wrong. If it persists, inspect Vercel > Logs > Runtime Logs
for the function error. The ZIP cannot include or verify your Vercel/Neon
environment variables.
