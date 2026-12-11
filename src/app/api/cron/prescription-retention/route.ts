import { timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { handleSchedule } from "@vercel/schedules";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/security/rate-limit";
import { purgeExpiredPrescriptions } from "@/lib/services/prescriptions";

/**
 * Daily retention job: deletes expired prescription files and clears their values (except those
 * linked to open orders). The purge only touches records that are due, so running it twice, late
 * or early changes nothing that should not change.
 *
 * - On Vercel, the `prescription-retention` schedule in vercel.json calls POST. The function
 *   declares the `schedule/v1beta` trigger, which gives it no public URL: only Vercel's scheduler
 *   can invoke it, so no secret is involved.
 * - On any other host (or to run it by hand there), call GET with `Authorization: Bearer <CRON_SECRET>`.
 */

const noStore = { "Cache-Control": "no-store" };

const runScheduled = handleSchedule(async (metadata) => {
  const { purged } = await purgeExpiredPrescriptions(new Date());
  console.info(`[schedule] ${metadata.name} run ${metadata.executionId}: purged ${purged} prescription(s)`);
});

export async function POST(request: Request) {
  // handleSchedule only reads the scheduler's CloudEvent headers – it does not authenticate. Those
  // requests can only come from the scheduler when this runs on Vercel, so refuse them elsewhere.
  if (process.env.VERCEL !== "1") return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  // Defence in depth in case the function were ever reachable publicly: the job runs once a day.
  const limit = await rateLimit("retention-schedule", "global", { limit: 6, windowSeconds: 3600 });
  if (!limit.allowed) return NextResponse.json({ error: "Too many runs" }, { status: 429, headers: noStore });
  return runScheduled(request);
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function GET() {
  const secret = env().CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 503, headers: noStore });

  const authorization = (await headers()).get("authorization") ?? "";
  if (!safeEqual(authorization, `Bearer ${secret}`)) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: noStore });

  const startedAt = new Date();
  const { purged } = await purgeExpiredPrescriptions(startedAt);
  return NextResponse.json({ ok: true, purged, ranAt: startedAt.toISOString() }, { headers: noStore });
}
