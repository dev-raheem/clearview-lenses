import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";
import { signToken } from "@/lib/security/signed-token";

/**
 * Storage abstraction.
 *  - private: prescriptions. Never publicly addressable; accessed only through short-lived signed URLs
 *    issued after a server-side authorization check.
 *  - public: product photos, banners, logos.
 * Drivers: "local" (development / single server) and "supabase" (production, Supabase Storage REST API).
 */

export type SignedUrlOptions = { ttlSeconds: number; downloadName?: string; mimeType?: string };

export interface PrivateStorage {
  put(key: string, data: Uint8Array, contentType: string): Promise<void>;
  signedUrl(key: string, opts: SignedUrlOptions): Promise<string>;
  remove(key: string): Promise<void>;
}

export interface PublicStorage {
  /** Returns the public URL of the stored object. */
  put(key: string, data: Uint8Array, contentType: string): Promise<string>;
  remove(urlOrKey: string): Promise<void>;
}

function assertSafeKey(key: string) {
  if (!/^[a-zA-Z0-9/_.-]+$/.test(key) || key.includes("..") || key.startsWith("/")) throw new Error("Invalid storage key");
}

// ───────────── local driver ─────────────

function localRoot(kind: "private" | "public") {
  // turbopackIgnore: a runtime-only data folder – never trace it (or the project) into the build.
  return path.resolve(/* turbopackIgnore: true */ env().STORAGE_LOCAL_ROOT, kind);
}

export function localPath(kind: "private" | "public", key: string) {
  assertSafeKey(key);
  const root = localRoot(kind);
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return full;
}

const localPrivate: PrivateStorage = {
  async put(key, data) {
    const full = localPath("private", key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data, { mode: 0o600 });
  },
  async signedUrl(key, opts) {
    assertSafeKey(key);
    const token = signToken({ k: key, n: opts.downloadName ?? null, m: opts.mimeType ?? null }, opts.ttlSeconds);
    return `/api/files/signed?token=${encodeURIComponent(token)}`;
  },
  async remove(key) {
    await rm(localPath("private", key), { force: true });
  },
};

const localPublic: PublicStorage = {
  async put(key, data) {
    const full = localPath("public", key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data);
    return `/media/${key}`;
  },
  async remove(urlOrKey) {
    const key = urlOrKey.replace(/^\/media\//, "");
    if (!key || urlOrKey.startsWith("http") || urlOrKey.startsWith("/images/")) return;
    await rm(localPath("public", key), { force: true });
  },
};

export async function readLocalPrivate(key: string): Promise<Buffer> {
  return readFile(localPath("private", key));
}

export async function readLocalPublic(key: string): Promise<Buffer> {
  return readFile(localPath("public", key));
}

// ───────────── supabase driver ─────────────

function supabaseConfig() {
  const e = env();
  if (!e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("STORAGE_DRIVER=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  }
  return {
    url: e.SUPABASE_URL.replace(/\/$/, ""),
    key: e.SUPABASE_SERVICE_ROLE_KEY,
    privateBucket: e.SUPABASE_PRIVATE_BUCKET,
    publicBucket: e.SUPABASE_PUBLIC_BUCKET,
  };
}

async function supabaseUpload(bucket: string, key: string, data: Uint8Array, contentType: string) {
  const c = supabaseConfig();
  const res = await fetch(`${c.url}/storage/v1/object/${bucket}/${key}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.key}`, apikey: c.key, "Content-Type": contentType, "x-upsert": "false", "cache-control": "3600" },
    body: Buffer.from(data),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Storage upload failed (${res.status})`);
}

async function supabaseRemove(bucket: string, key: string) {
  const c = supabaseConfig();
  const res = await fetch(`${c.url}/storage/v1/object/${bucket}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${c.key}`, apikey: c.key, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: [key] }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Storage delete failed (${res.status})`);
}

const supabasePrivate: PrivateStorage = {
  async put(key, data, contentType) {
    assertSafeKey(key);
    await supabaseUpload(supabaseConfig().privateBucket, key, data, contentType);
  },
  async signedUrl(key, opts) {
    assertSafeKey(key);
    const c = supabaseConfig();
    const res = await fetch(`${c.url}/storage/v1/object/sign/${c.privateBucket}/${key}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.key}`, apikey: c.key, "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: opts.ttlSeconds }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Could not sign storage URL (${res.status})`);
    const json = (await res.json()) as { signedURL?: string; signedUrl?: string };
    const signed = json.signedURL ?? json.signedUrl;
    if (!signed) throw new Error("Storage did not return a signed URL");
    const url = new URL(`${c.url}/storage/v1${signed.startsWith("/") ? signed : `/${signed}`}`);
    if (opts.downloadName) url.searchParams.set("download", opts.downloadName);
    return url.toString();
  },
  async remove(key) {
    assertSafeKey(key);
    await supabaseRemove(supabaseConfig().privateBucket, key);
  },
};

const supabasePublic: PublicStorage = {
  async put(key, data, contentType) {
    assertSafeKey(key);
    const c = supabaseConfig();
    await supabaseUpload(c.publicBucket, key, data, contentType);
    return `${c.url}/storage/v1/object/public/${c.publicBucket}/${key}`;
  },
  async remove(urlOrKey) {
    const c = supabaseConfig();
    const prefix = `${c.url}/storage/v1/object/public/${c.publicBucket}/`;
    if (!urlOrKey.startsWith(prefix)) return;
    await supabaseRemove(c.publicBucket, urlOrKey.slice(prefix.length));
  },
};

export function privateStorage(): PrivateStorage {
  return env().STORAGE_DRIVER === "supabase" ? supabasePrivate : localPrivate;
}

export function publicStorage(): PublicStorage {
  return env().STORAGE_DRIVER === "supabase" ? supabasePublic : localPublic;
}
