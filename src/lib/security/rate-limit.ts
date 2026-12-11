import { createHash } from "node:crypto";
import { db } from "@/lib/db";

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

/**
 * Fixed-window rate limiter backed by Postgres, so limits hold across serverless instances.
 * Keys are hashed so IPs/emails are not stored in clear text.
 */
export async function rateLimit(scope: string, identifier: string, opts: { limit: number; windowSeconds: number }): Promise<RateLimitResult> {
  if (process.env.NODE_ENV === "test" && process.env.ENFORCE_RATE_LIMIT !== "true") {
    return { allowed: true, remaining: opts.limit, retryAfterSeconds: 0 };
  }
  const key = `${scope}:${createHash("sha256").update(identifier).digest("hex").slice(0, 32)}`;
  const now = new Date();
  const windowStartCutoff = new Date(now.getTime() - opts.windowSeconds * 1000);

  const rows = await db.$queryRaw<{ count: number; windowStart: Date }[]>`
    INSERT INTO "rate_limit_bucket" ("key", "count", "windowStart")
    VALUES (${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "rate_limit_bucket"."windowStart" < ${windowStartCutoff} THEN 1 ELSE "rate_limit_bucket"."count" + 1 END,
      "windowStart" = CASE WHEN "rate_limit_bucket"."windowStart" < ${windowStartCutoff} THEN ${now} ELSE "rate_limit_bucket"."windowStart" END
    RETURNING "count", "windowStart"`;

  const row = rows[0]!;
  const count = Number(row.count);
  const resetAt = new Date(row.windowStart).getTime() + opts.windowSeconds * 1000;
  return {
    allowed: count <= opts.limit,
    remaining: Math.max(0, opts.limit - count),
    retryAfterSeconds: Math.max(0, Math.ceil((resetAt - now.getTime()) / 1000)),
  };
}

export function clientIp(headers: Headers): string {
  return headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
