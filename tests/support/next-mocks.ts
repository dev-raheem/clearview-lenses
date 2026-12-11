/**
 * Minimal stand-ins for Next.js request APIs so services can be exercised against the real
 * test database without a running Next server.
 */
import type { CurrentUser } from "@/lib/auth/session";

const jar = new Map<string, string>();
let currentUser: CurrentUser | null = null;
let extraHeaders: Record<string, string> = {};

export function setCurrentUser(user: CurrentUser | null) {
  currentUser = user;
}
export function setRequestHeaders(values: Record<string, string>) {
  extraHeaders = values;
}
export function resetRequestState() {
  jar.clear();
  currentUser = null;
  extraHeaders = {};
}
export function cookieValue(name: string) {
  return jar.get(name);
}

export const nextHeaders = {
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ "x-real-ip": "127.0.0.1", ...extraHeaders }),
};

const noop = () => {};
export const nextCache = { cacheTag: noop, cacheLife: noop, updateTag: noop, revalidateTag: noop, revalidatePath: noop, refresh: noop };

export class AuthorizationError extends Error {
  constructor(message = "You are not allowed to perform this action.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export const session = {
  getCurrentUser: async () => currentUser,
  requireUser: async () => {
    if (!currentUser) throw new Error("redirect:/login");
    return currentUser;
  },
  authorizeUser: async () => {
    if (!currentUser) throw new AuthorizationError("Please sign in to continue.");
    return currentUser;
  },
  AuthorizationError,
};
