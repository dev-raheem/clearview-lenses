import type { Metadata } from "next";
import { Logo } from "@/components/store/logo";
import { NotFoundContent } from "@/components/store/not-found-content";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="bg-ink">
        <div className="container-page flex h-[68px] items-center">
          <Logo />
        </div>
      </header>
      <main className="flex-1">
        <NotFoundContent />
      </main>
    </div>
  );
}
