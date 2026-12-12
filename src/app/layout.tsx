import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import { Toaster } from "sonner";
import { InlineScript } from "@/components/shared/inline-script";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap", weight: ["400", "500", "600", "700", "800"] });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "ClearView Lenses – Premium Prescription Lenses in Lucknow",
    template: "%s | ClearView Lenses",
  },
  description:
    "Buy premium prescription lenses online in Lucknow – ZEISS, Essilor and ClearView single vision, progressive, blue protection and photochromic lenses, verified by experts and delivered fitted.",
  applicationName: "ClearView Lenses",
  keywords: ["prescription lenses Lucknow", "ZEISS lenses", "Essilor lenses", "progressive lenses", "blue cut lenses", "spectacle lenses online"],
  openGraph: {
    type: "website",
    siteName: "ClearView Lenses",
    locale: "en_IN",
    images: [{ url: "/images/og-default.svg", width: 1200, height: 630, alt: "ClearView Lenses" }],
  },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // The header is black in both themes.
  themeColor: "#101010",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${manrope.variable}`} suppressHydrationWarning>
      <head>
        {/* Applies the saved (or device) light/dark theme before the first paint – no flash. */}
        <InlineScript html={THEME_SCRIPT} />
      </head>
      {/* Browser extensions (e.g. ColorZilla's cz-shortcut-listen) add attributes to <body> before
          React hydrates. This only ignores <body>'s own attributes – mismatches inside it are still reported. */}
      <body className="min-h-dvh" suppressHydrationWarning>
        {children}
        <Toaster position="top-center" theme="system" toastOptions={{ classNames: { toast: "!rounded-[var(--radius-lg)] !border-line !font-sans" } }} />
      </body>
    </html>
  );
}
