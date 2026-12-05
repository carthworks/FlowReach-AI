# FlowReach AI — one image runs the web app, the worker and database migrations.
# Built and started by docker-compose.prod.yml; see DEPLOY.md.
FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Install all dependencies (tsx and drizzle-kit are needed at runtime for the worker and migrations).
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production
RUN groupadd --system app && useradd --system --gid app --home /app app && mkdir -p /app/storage && chown app:app /app /app/storage
COPY --from=build --chown=app:app /app ./
USER app
EXPOSE 3000
# Default command: the web app. The worker and migrate services override it.
CMD ["node_modules/.bin/next", "start", "-p", "3000", "-H", "0.0.0.0"]
