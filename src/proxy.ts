import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Optimistic route protection: redirects visitors without a session cookie before rendering.
 * This is only a UX shortcut – every protected page, Server Action and Route Handler performs a
 * full server-side session + role check through the Data Access Layer (src/lib/auth/session.ts).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = Boolean(getSessionCookie(request));

  const isAdminPublic = pathname === "/admin/login" || pathname.startsWith("/admin/invite");
  if (pathname.startsWith("/admin") && !isAdminPublic && !hasSession) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  if ((pathname.startsWith("/account") || pathname === "/checkout") && !hasSession) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/checkout"],
};
