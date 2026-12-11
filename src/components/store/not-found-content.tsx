import Link from "next/link";
import { ArrowRight, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export function NotFoundContent() {
  return (
    <div className="container-page flex flex-col items-center py-24 text-center sm:py-32">
      <span className="flex size-16 items-center justify-center rounded-full border border-gold/50 text-gold-deep">
        <SearchX className="size-7" />
      </span>
      <p className="eyebrow mt-6 text-gold-deep">Error 404</p>
      <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">This page is out of focus</h1>
      <p className="mt-3 max-w-md text-muted">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/lenses">
            Browse lenses <ArrowRight />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Go home</Link>
        </Button>
      </div>
    </div>
  );
}
