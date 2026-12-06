# Deploying FlowReach AI to Vercel

FlowReach AI runs natively on **Vercel Serverless** with a managed PostgreSQL database (such as **Neon**, **Supabase**, or **Vercel Postgres / Prisma Postgres**) — **no Redis server or separate worker process is required**.

## How Vercel Mode Works
- When `VERCEL=1` (automatic on Vercel) and `REDIS_URL` is not set (or `INLINE_QUEUE=true`), FlowReach AI automatically switches to **Inline Queue Mode**:
  - Incoming WhatsApp webhooks and Simulator messages are processed immediately inside the serverless function (`maxDuration = 30s`).
  - Outbound messages pass all compliance guards (`24h window`, `consent`, `STOP`) and send immediately.
  - Follow-up timers are stored on the active lead in PostgreSQL and triggered by `/api/cron/timers`.
  - `APP_URL` is auto-detected from `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL`.
  - `/api/health` checks PostgreSQL and reports `queue: "inline"`.

---

## 5-Step Deployment Guide

### 1. Provision PostgreSQL
Create a free Postgres database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy the pooled `DATABASE_URL` (`postgresql://...?sslmode=require`).

### 2. Import Repo into Vercel
1. Push this repository to GitHub/GitLab/Bitbucket.
2. In Vercel, click **Add New → Project** and import the repo.
3. Add the environment variables from `.env.vercel.example`:
   - `DATABASE_URL`
   - `INLINE_QUEUE="true"`
   - `SESSION_SECRET` (`openssl rand -base64 32`)
   - `APP_ENCRYPTION_KEY` (`openssl rand -base64 32`)
   - `CRON_SECRET` (`openssl rand -base64 32`)
   - `WA_APP_SECRET`, `WA_VERIFY_TOKEN` (when going live with Meta)
   - `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (for initial seed)

### 3. Push Schema & Seed Admin User (One-Time)
From your local machine pointing at your cloud `DATABASE_URL`:
```bash
DATABASE_URL="postgresql://..." npm run db:push
DATABASE_URL="postgresql://..." SEED_ADMIN_EMAIL="admin@minmurasu.digital" SEED_ADMIN_PASSWORD="StrongPassword!" npm run db:seed
```

### 4. Deploy & Verify Health
Deploy on Vercel, then open:
- `https://YOUR-APP.vercel.app/api/health` → should return `{"ok":true,"checks":{"database":"ok","queue":"inline"}}`
- `https://YOUR-APP.vercel.app/login` → sign in and test **Demo Business → Simulator**.

### 5. Notes on Follow-Up Timers & PDF Documents
- **Follow-up timers:** `vercel.json` schedules `/api/cron/timers` daily (`0 9 * * *`, compatible with Vercel Hobby). On **Vercel Pro**, you can change the schedule to `*/5 * * * *` (every 5 minutes), or ping `GET https://YOUR-APP.vercel.app/api/cron/timers` with header `Authorization: Bearer <CRON_SECRET>` from a free external scheduler (e.g., cron-job.org).
- **PDF Brochures / Price Lists:** Vercel's local filesystem is ephemeral (`/tmp`). For live WhatsApp PDFs on Vercel, host your PDF at any public `https://` URL (e.g., Cloudflare R2, S3, Vercel Blob, or your website) and paste it in **Settings → Price list PDF link**.
