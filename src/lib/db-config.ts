import type { PoolConfig } from "pg";

/** SSL-related URL parameters that node-postgres would otherwise apply on top of our `ssl` settings. */
const SSL_URL_PARAMS = ["sslmode", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat", "ssl"];

/**
 * Connection settings for node-postgres, shared by the app and the setup scripts.
 *
 * Managed Postgres providers such as Supabase sign their server certificates with their own root
 * CA, which is not in Node.js's trust store. Put that CA certificate (PEM) in DATABASE_SSL_CA and
 * every connection is encrypted *and* fully verified (certificate chain and host name) against it.
 * Without DATABASE_SSL_CA the connection string is used unchanged (local development, tests).
 */
export function pgPoolConfig(connectionString: string | undefined = process.env.DATABASE_URL, ca: string | null | undefined = process.env.DATABASE_SSL_CA): PoolConfig {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const pem = ca?.trim();
  if (!pem) return { connectionString };
  const url = new URL(connectionString);
  for (const param of SSL_URL_PARAMS) url.searchParams.delete(param);
  // Env vars sometimes store a PEM on one line with literal "\n" separators.
  return { connectionString: url.toString(), ssl: { ca: pem.replace(/\\n/g, "\n"), rejectUnauthorized: true } };
}
