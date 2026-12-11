/**
 * Prepares the TEST database for the Playwright suite: migrations, reference data and the
 * development demo accounts (owner@clearview.test etc.). Refuses to touch any database whose
 * URL does not contain "test".
 *
 *   npx tsx tests/support/prepare-e2e-db.ts
 */
import { execSync } from "node:child_process";
import { config } from "dotenv";

const parsed = config({ path: ".env.test", quiet: true, processEnv: {} }).parsed ?? {};
const env: NodeJS.ProcessEnv = { ...process.env, ...parsed, DOTENV_CONFIG_PATH: ".env.test", NODE_ENV: "development", SEED_MODE: "demo" };
if (!env.DATABASE_URL?.includes("test")) {
  console.error("Refusing to prepare: DATABASE_URL in .env.test must point to a test database.");
  process.exit(1);
}
for (const cmd of ["npx prisma migrate deploy", "npx tsx prisma/seed.ts", "npx tsx scripts/seed-demo.ts"]) {
  execSync(cmd, { env, stdio: "inherit" });
}
