import { defineConfig } from "drizzle-kit";

// Load .env for drizzle-kit commands (Node 20.12+).
try {
  process.loadEnvFile();
} catch {
  /* no .env file: rely on the environment */
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgresql://flowreach:flowreach@localhost:5433/flowreach" },
});
