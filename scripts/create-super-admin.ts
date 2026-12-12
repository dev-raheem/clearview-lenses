/**
 * Secure initial setup of the first Super Admin. There is intentionally no public admin sign-up page.
 *
 *   npm run admin:create -- --email owner@yourstore.in --name "Store Owner"
 *
 * The password is read from SUPER_ADMIN_PASSWORD, or a strong random password is generated and
 * printed once. Further staff are invited from Admin › Staff Management.
 */
import { config } from "dotenv";
config({ path: process.env.DOTENV_CONFIG_PATH ?? ".env.local", quiet: true });
config({ quiet: true });

import { randomBytes, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { pgPoolConfig } from "../src/lib/db-config";

const db = new PrismaClient({ adapter: new PrismaPg(pgPoolConfig()) });

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const name = arg("name")?.trim() || "Store Owner";
  const promote = process.argv.includes("--promote");
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    console.error('Usage: npm run admin:create -- --email you@example.com --name "Your Name" [--promote]');
    process.exit(1);
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    if (!promote) {
      console.error(`A user with ${email} already exists. Re-run with --promote to make them Super Admin.`);
      process.exit(1);
    }
    await db.user.update({ where: { id: existing.id }, data: { role: "SUPER_ADMIN", isActive: true } });
    await db.auditLog.create({ data: { action: "staff.promoted_via_cli", entityType: "user", entityId: existing.id, metadata: { role: "SUPER_ADMIN" } } });
    console.log(`✓ ${email} is now a Super Admin.`);
    return;
  }

  const generated = !process.env.SUPER_ADMIN_PASSWORD;
  const password = process.env.SUPER_ADMIN_PASSWORD ?? randomBytes(15).toString("base64url");
  if (password.length < 12) {
    console.error("SUPER_ADMIN_PASSWORD must be at least 12 characters.");
    process.exit(1);
  }

  const id = randomUUID();
  await db.$transaction([
    db.user.create({ data: { id, email, name, emailVerified: true, role: "SUPER_ADMIN" } }),
    db.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(password) } }),
    db.auditLog.create({ data: { action: "staff.super_admin_created_via_cli", entityType: "user", entityId: id } }),
  ]);

  console.log(`✓ Super Admin created: ${email}`);
  if (generated) console.log(`  Temporary password (shown once – change it after first login): ${password}`);
  console.log("  Sign in at /admin/login");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
