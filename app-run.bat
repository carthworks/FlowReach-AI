@echo off
setlocal
cd /d "%~dp0"

echo ============================================
echo   FlowReach AI - Starting Services
echo ============================================
echo.

if not exist ".env" (
  echo [!] .env not found. Copying .env.example to .env...
  copy ".env.example" ".env" >nul
  echo [!] Update SESSION_SECRET, APP_ENCRYPTION_KEY, and SEED_ADMIN_PASSWORD in .env, then run:
  echo     npm run db:push ^&^& npm run db:seed
  echo.
  pause
  exit /b 1
)

echo [1/4] Starting Docker services (Postgres:5433, Redis:6381)...
docker compose up -d
if errorlevel 1 (
  echo.
  echo [ERROR] Failed to start Docker Compose. Make sure Docker Desktop is running.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [2/4] Installing npm dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
) else (
  echo [2/4] Dependencies already installed.
)

echo [3/4] Starting background worker in a new window...
start "FlowReach AI - Worker" cmd /k "cd /d "%~dp0" && npm run worker"

echo [4/4] Starting Next.js dev server at http://localhost:3100 ...
echo.
call npm run dev
