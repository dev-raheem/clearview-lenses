/**
 * CSRF defence for cookie-authenticated Route Handlers that accept POST/PUT/DELETE.
 * (Server Actions already get an Origin/Host check from Next.js.)
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    // Browsers always send Origin on cross-site POSTs; a missing Origin is only allowed for same-site fetches that set Sec-Fetch-Site.
    return request.headers.get("sec-fetch-site") === "same-origin";
  }
  try {
    const originHost = new URL(origin).host;
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    return !!host && originHost === host;
  } catch {
    return false;
  }
}
