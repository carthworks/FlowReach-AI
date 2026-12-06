export async function register() {
  // Validate required env vars once on Node.js runtime boot (skip during static build phase).
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { validateEnv } = await import("@/lib/env");
    validateEnv();
  }
}
