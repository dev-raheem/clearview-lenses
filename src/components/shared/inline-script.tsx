"use client";

/**
 * Runs an inline script on the server-rendered page only (see Next.js "Preventing flash before
 * hydration"). On the client the type becomes text/plain, so React does not warn about rendering a
 * <script>, and suppressHydrationWarning accepts the difference.
 */
export function InlineScript({ html }: { html: string }) {
  return <script type={typeof window === "undefined" ? "text/javascript" : "text/plain"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />;
}
