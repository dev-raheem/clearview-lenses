import { execSync } from "node:child_process";
import { config } from "dotenv";

/** Applies migrations and reference data to the test database before integration tests. */
export default function setup() {
  const env: NodeJS.ProcessEnv = { ...process.env, ...config({ path: ".env.test", quiet: true }).parsed, DOTENV_CONFIG_PATH: ".env.test", SEED_MODE: "demo" };
  if (!env.DATABASE_URL?.includes("test")) throw new Error("Refusing to run tests: DATABASE_URL in .env.test must point to a test database.");
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "pipe" });
}
