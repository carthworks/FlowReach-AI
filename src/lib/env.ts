function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name} (see .env.example)`);
  return v;
}

export const env = {
  redisUrl: () => process.env.REDIS_URL ?? "redis://localhost:6381",
  sessionSecret: () => required("SESSION_SECRET"),
  encryptionKey: () => required("APP_ENCRYPTION_KEY"),
  waAppSecret: () => process.env.WA_APP_SECRET ?? "",
  waVerifyToken: () => process.env.WA_VERIFY_TOKEN ?? "",
  waGraphVersion: () => process.env.WA_GRAPH_VERSION ?? "v21.0",
  allowUnsignedWebhooks: () => process.env.ALLOW_UNSIGNED_WEBHOOKS === "true",
};
