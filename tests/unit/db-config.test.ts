import { describe, expect, it } from "vitest";
import { pgPoolConfig } from "@/lib/db-config";

const PEM = "-----BEGIN CERTIFICATE-----\nMIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJ\n-----END CERTIFICATE-----";
const SUPABASE_POOLED = "postgres://postgres.abcd:p%40ss%2Fword@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x";

describe("pgPoolConfig", () => {
  it("uses the connection string unchanged when no CA is configured", () => {
    expect(pgPoolConfig("postgresql://u:p@localhost:5432/dev", undefined)).toEqual({ connectionString: "postgresql://u:p@localhost:5432/dev" });
    expect(pgPoolConfig("postgresql://u:p@localhost:5432/dev", "   ")).toEqual({ connectionString: "postgresql://u:p@localhost:5432/dev" });
  });

  it("verifies against the configured CA and drops URL SSL settings that would override it", () => {
    const config = pgPoolConfig(`${SUPABASE_POOLED}&uselibpqcompat=true&sslrootcert=/tmp/x.crt`, PEM);
    const url = new URL(config.connectionString!);
    expect(url.searchParams.has("sslmode")).toBe(false);
    expect(url.searchParams.has("uselibpqcompat")).toBe(false);
    expect(url.searchParams.has("sslrootcert")).toBe(false);
    expect(url.searchParams.get("supa")).toBe("base-pooler.x");
    // Credentials and host survive the rewrite, still percent-encoded.
    expect(url.username).toBe("postgres.abcd");
    expect(decodeURIComponent(url.password)).toBe("p@ss/word");
    expect(url.host).toBe("aws-0-ap-south-1.pooler.supabase.com:6543");
    expect(config.ssl).toEqual({ ca: PEM, rejectUnauthorized: true });
  });

  it("accepts a PEM stored on one line with escaped newlines", () => {
    const oneLine = PEM.replace(/\n/g, "\\n");
    expect(pgPoolConfig(SUPABASE_POOLED, oneLine).ssl).toEqual({ ca: PEM, rejectUnauthorized: true });
  });

  it("requires a connection string", () => {
    expect(() => pgPoolConfig("", PEM)).toThrow("DATABASE_URL is not set");
  });
});
