import { z } from "zod";

const PLACEHOLDER_RE = /^change[-_]?me/i;

const SecretString = (name: string) =>
  z
    .string({ required_error: `${name} is required (see .env.example)` })
    .min(16, `${name} must be at least 16 characters (generate with \`openssl rand -base64 32\`)`)
    .refine((v) => !PLACEHOLDER_RE.test(v.trim()), `${name} must not use a placeholder value`);

const EnvSchema = z
  .object({
    NODE_ENV: z.string().optional(),
    DATABASE_URL: z
      .string({ required_error: "DATABASE_URL is required (see .env.example)" })
      .refine((v) => /^postgres(ql)?:\/\//.test(v), "DATABASE_URL must be a valid postgresql:// URL"),
    REDIS_URL: z.string().optional(),
    SESSION_SECRET: SecretString("SESSION_SECRET"),
    APP_ENCRYPTION_KEY: SecretString("APP_ENCRYPTION_KEY"),
    ALLOW_UNSIGNED_WEBHOOKS: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production" && data.ALLOW_UNSIGNED_WEBHOOKS === "true") {
      ctx.addIssue({
        code: "custom",
        path: ["ALLOW_UNSIGNED_WEBHOOKS"],
        message: "ALLOW_UNSIGNED_WEBHOOKS must not be enabled in production",
      });
    }
  });

/**
 * Validates required environment variables and secret hygiene once at startup.
 * Never includes secret values in error output.
 */
export function validateEnv(source: Record<string, string | undefined> = process.env): void {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues.map((i) => `- ${i.path.join(".") || "env"}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name} (see .env.example)`);
  return v;
}

export const env = {
  databaseUrl: () => required("DATABASE_URL"),
  redisUrl: () => process.env.REDIS_URL ?? "redis://localhost:6381",
  /**
   * Serverless/Vercel mode: when running on Vercel without Redis (or with INLINE_QUEUE=true),
   * webhooks and outbound sends execute inline and follow-up timers are triggered by /api/cron/timers.
   */
  useInlineQueue: () => process.env.INLINE_QUEUE === "true" || (Boolean(process.env.VERCEL) && !process.env.REDIS_URL),
  cronSecret: () => process.env.CRON_SECRET ?? "",
  sessionSecret: () => required("SESSION_SECRET"),
  encryptionKey: () => required("APP_ENCRYPTION_KEY"),
  waAppSecret: () => process.env.WA_APP_SECRET ?? "",
  waVerifyToken: () => process.env.WA_VERIFY_TOKEN ?? "",
  waGraphVersion: () => process.env.WA_GRAPH_VERSION ?? "v21.0",
  allowUnsignedWebhooks: () => process.env.ALLOW_UNSIGNED_WEBHOOKS === "true",
  /** Public address of this app; WhatsApp downloads documents from here. */
  appUrl: () => {
    const raw =
      process.env.APP_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
      "http://localhost:3100";
    return raw.replace(/\/$/, "");
  },
  /** Where uploaded PDFs are stored on disk (defaults to /tmp on Vercel's read-only filesystem). */
  storageDir: () => process.env.STORAGE_DIR ?? (process.env.VERCEL ? "/tmp/flowreach-storage" : "./storage"),
};
