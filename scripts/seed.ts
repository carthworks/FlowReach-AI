import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/lib/db";
import { tenants, users } from "../src/db/schema";
import { createTenant } from "../src/services/tenants";

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@minmurasu.digital").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password || password === "change-me") throw new Error("Set SEED_ADMIN_PASSWORD in .env before seeding");

  let admin = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (!admin) {
    [admin] = await db
      .insert(users)
      .values({ email, name: "MIN MURASU Admin", isAgencyAdmin: true, passwordHash: await bcrypt.hash(password, 10) })
      .returning();
  }
  if (!(await db.query.tenants.findFirst({ where: eq(tenants.slug, "demo-business") }))) {
    await createTenant({ name: "Demo Business", industry: "Services & Local Business", ownerUserId: admin.id, slug: "demo-business" });
  }
  console.log(`Seeded admin ${email} and "Demo Business" (mock mode).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
