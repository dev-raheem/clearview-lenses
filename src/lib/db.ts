import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PrismaClient } from "@/generated/prisma/client";
import { pgPoolConfig } from "./db-config";

/** `ca: null` skips DATABASE_SSL_CA (Hyperdrive connections are local to the Worker). */
function createClient(connectionString = process.env.DATABASE_URL, ca?: string | null) {
  const pool = new Pool(pgPoolConfig(connectionString, ca === undefined ? process.env.DATABASE_SSL_CA : ca));
  // On Vercel (Fluid compute), close idle connections before an instance is suspended so the
  // database's connection limit is not used up by sleeping instances.
  if (process.env.VERCEL) attachDatabasePool(pool);
  return new PrismaClient({
    adapter: new PrismaPg(pool),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

type Client = ReturnType<typeof createClient>;

/**
 * Cloudflare Workers may not reuse a database connection across requests, so there each request
 * gets its own client (through Hyperdrive when the HYPERDRIVE binding exists). Everywhere else –
 * Node.js, Vercel, tests, scripts – one client is shared by the process.
 */
const onWorkers = typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
const perRequest = new WeakMap<object, Client>();

function requestClient(): Client {
  const { env, ctx } = getCloudflareContext();
  let client = perRequest.get(ctx);
  if (!client) {
    const hyperdrive = (env as { HYPERDRIVE?: { connectionString: string } }).HYPERDRIVE;
    client = hyperdrive ? createClient(hyperdrive.connectionString, null) : createClient();
    perRequest.set(ctx, client);
  }
  return client;
}

function workersClient(): Client {
  return new Proxy({} as Client, {
    get(_target, prop) {
      const client = requestClient();
      const value = Reflect.get(client, prop, client);
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
}

const globalForPrisma = globalThis as unknown as { __prisma?: Client };

/** Single Prisma client per process (hot-reload safe in development); per request on Workers. */
export const db: Client = onWorkers ? workersClient() : (globalForPrisma.__prisma ?? createClient());

if (!onWorkers && process.env.NODE_ENV !== "production") globalForPrisma.__prisma = db;

export type Db = typeof db;
export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
