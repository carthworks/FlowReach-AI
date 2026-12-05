# Deploy FlowReach AI to a server

One small Linux server runs everything with Docker: the web app, the worker, Postgres,
Redis, and Caddy (automatic HTTPS). Only ports 80 and 443 are open to the internet.

```
Internet ──443──► Caddy ──► web (Next.js) ──► Postgres
                                 │            Redis ◄── worker ──► Meta WhatsApp API
Meta webhooks ──► https://app.minmurasu.digital/api/webhooks/whatsapp
```

Time needed: about 1 hour the first time.

## 1. Get a server

* **OS:** Ubuntu 24.04 LTS
* **Size:** 2 vCPU, 4 GB RAM, 40 GB SSD is plenty for the first clients
* **Region:** Mumbai or Bangalore, close to your customers
* Any provider works (DigitalOcean, AWS Lightsail, Hostinger, Linode and others). Add your SSH key when creating it.

Note the server's **public IP address**.

## 2. Point a domain at it

In your DNS for `minmurasu.digital`, add an **A record**:

| Type | Name | Value |
| --- | --- | --- |
| A | `app` | your server IP |

Wait until `ping app.minmurasu.digital` shows the server IP (usually minutes).
If the domain uses Cloudflare, set this record to **DNS only** (grey cloud) so Caddy can get the certificate.

## 3. Prepare the server

SSH in (`ssh root@YOUR_IP`) and run:

```bash
# Updates, a non-root user, and a firewall
apt update && apt -y upgrade
adduser deploy && usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable

# Docker
curl -fsSL https://get.docker.com | sh
usermod -aG docker deploy
```

Log out, then log back in as `ssh deploy@YOUR_IP` for the rest.

## 4. Put the code on the server

**Recommended — a private GitHub repo.** On your PC, in the `flowreach-ai` folder:

```bash
git init && git add . && git commit -m "FlowReach AI"
git remote add origin https://github.com/carthworks/flowreach-ai.git   # create it as Private first
git push -u origin main
```

`.env`, `.env.production` and `node_modules` are in `.gitignore`, so no secrets are pushed.
Then on the server:

```bash
git clone https://github.com/carthworks/flowreach-ai.git
cd flowreach-ai
```

For a private repo, GitHub asks for a username and a personal access token, or set up a deploy key.

## 5. Configure

```bash
cp .env.production.example .env.production
nano .env.production
```

Fill in every value. Make each secret a different long random string with `openssl rand -base64 32`:

* `DOMAIN` — `app.minmurasu.digital`
* `POSTGRES_PASSWORD`, `SESSION_SECRET`, `APP_ENCRYPTION_KEY` — random strings
* `WA_APP_SECRET` — Meta app → App settings → Basic → **App secret**
* `WA_VERIFY_TOKEN` — any string; you type the same one into Meta in step 8
* `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` — your first login

Keep a copy of `APP_ENCRYPTION_KEY` somewhere safe. If it is lost, saved WhatsApp tokens can't be decrypted
and must be entered again.

## 6. Start it

```bash
alias fr='docker compose -f docker-compose.prod.yml --env-file .env.production'

fr up -d --build          # builds the image and starts everything (first build: 3–5 min)
fr run --rm migrate       # creates the database tables
fr run --rm seed          # creates your admin login and "Demo Business"
fr ps                     # web, worker, postgres, redis, caddy should all be "running"
```

Add the `alias` line to `~/.bashrc` to keep it.

## 7. Check it

* `https://app.minmurasu.digital/api/health` shows `{"ok":true,...}`
* `https://app.minmurasu.digital` opens the login page with a padlock (valid HTTPS)
* Sign in, open **Demo Business → Simulator**, type `Hi` and get the welcome reply

If HTTPS fails, check `fr logs caddy`. It is almost always DNS that hasn't updated yet, or ports 80/443 closed.

## 8. Connect Meta WhatsApp

In the Meta developer app → **WhatsApp → Configuration**:

* **Callback URL:** `https://app.minmurasu.digital/api/webhooks/whatsapp`
* **Verify token:** the `WA_VERIFY_TOKEN` from step 5 → **Verify and save**
* **Webhook fields:** subscribe to **messages**

Then in FlowReach open the client → **Settings → WhatsApp connection** → **Live**, and enter the Phone number ID,
WABA ID and permanent token. Message the number from your phone to test.

## 9. Backups

Nightly database backup, keeping 14 days:

```bash
crontab -e
# add this line:
30 2 * * * cd ~/flowreach-ai && bash scripts/backup.sh >> backups/backup.log 2>&1
```

Copy `backups/` off the server now and then (or use your provider's snapshot feature as well).
To restore: `gunzip -c backups/FILE.sql.gz | fr exec -T postgres psql -U flowreach -d flowreach`.

## Everyday operations

| Task | Command |
| --- | --- |
| Deploy an update | `git pull && fr up -d --build && fr run --rm migrate` |
| See logs | `fr logs -f web` · `fr logs -f worker` |
| Restart | `fr restart web worker` |
| Stop everything | `fr down` (data stays in Docker volumes) |
| Database shell | `fr exec postgres psql -U flowreach -d flowreach` |

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Messages arrive but no replies | `fr logs worker`: the worker must be running |
| Meta says the callback URL can't be verified | `WA_VERIFY_TOKEN` matches, site loads over HTTPS, `fr logs web` |
| Webhooks return 401 | `WA_APP_SECRET` doesn't match the Meta app's App secret |
| Replies show **Blocked** in the inbox | Expected: 24-hour window closed, or contact opted out. The message explains which. |
| Replies show **Failed** | Wrong token or Phone number ID in Settings; the error text comes from Meta |
| Login works locally but not on the server | You must use `https://` (the session cookie is secure-only in production) |
