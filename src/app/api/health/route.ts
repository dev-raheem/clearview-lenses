import { connection } from "next/server";
import { db } from "@/lib/db";

/** Liveness/readiness probe: checks the database connection. Reveals no configuration details. */
export async function GET() {
  await connection(); // always evaluate at request time
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "error" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
