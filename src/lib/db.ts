import { PrismaPg } from "@prisma/adapter-pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PrismaClient } from "@/generated/prisma/client";

function createClient(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({
    adapter,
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
    client = createClient(hyperdrive?.connectionString);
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
