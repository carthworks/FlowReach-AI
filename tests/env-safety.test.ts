import { describe, expect, it } from "vitest";
import { validateEnv } from "@/lib/env";

const VALID_ENV = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://user:example@localhost:5433/flowreach",
  SESSION_SECRET: "a-very-strong-random-session-secret-value",
  APP_ENCRYPTION_KEY: "a-very-strong-random-encryption-key-value",
};

describe("env-secret-safety: validateEnv", () => {
  it("accepts a valid environment configuration", () => {
    expect(() => validateEnv(VALID_ENV)).not.toThrow();
  });

  it("rejects missing required variables", () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({})).toThrow(/SESSION_SECRET/);
    expect(() => validateEnv({})).toThrow(/APP_ENCRYPTION_KEY/);
  });

  it("rejects placeholder or short secrets without leaking their values", () => {
    const badSecret = "change-me-super-secret-placeholder";
    try {
      validateEnv({ ...VALID_ENV, SESSION_SECRET: badSecret });
      expect.unreachable("Should have thrown");
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toMatch(/SESSION_SECRET/);
      expect(msg).not.toContain(badSecret);
    }

    expect(() => validateEnv({ ...VALID_ENV, APP_ENCRYPTION_KEY: "too-short" })).toThrow(/at least 16 characters/);
  });

  it("blocks ALLOW_UNSIGNED_WEBHOOKS in production", () => {
    expect(() =>
      validateEnv({ ...VALID_ENV, NODE_ENV: "production", ALLOW_UNSIGNED_WEBHOOKS: "true" }),
    ).toThrow(/ALLOW_UNSIGNED_WEBHOOKS/);
  });
});
